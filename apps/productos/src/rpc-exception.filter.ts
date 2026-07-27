import { ArgumentsHost, Catch, ExceptionFilter, Logger } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { throwError } from 'rxjs';
import * as Sentry from '@sentry/node';

/**
 * Traduce cualquier excepción no controlada dentro de la capa de servicios
 * en una respuesta RPC consistente en lugar de tumbar el microservicio.
 */
@Catch()
export class RpcExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(RpcExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    if (exception instanceof RpcException) {
      return throwError(() => exception.getError());
    }
    this.logger.error(exception instanceof Error ? exception.stack : exception);
    this.capturarEnSentry(exception, host);
    return throwError(() => ({ status: 500, message: 'Error interno del microservicio' }));
  }

  /**
   * Examen final — Actividad D: el `main.ts` inicializa Sentry (línea 10),
   * pero este filtro nunca lo invocaba, así que ningún error de Productos
   * llegaba al panel pese a lo que documentaba el README. `request_id` viaja
   * dentro del payload TCP (ver `pedidos.service.ts`) para poder correlacionar
   * este error con la petición que lo originó en el Gateway.
   */
  private capturarEnSentry(exception: unknown, host: ArgumentsHost) {
    const data = host.switchToRpc().getData() as Record<string, unknown> | undefined;
    const requestId = typeof data?.requestId === 'string' ? data.requestId : undefined;

    Sentry.withScope((scope) => {
      scope.setTag('service', 'productos');
      scope.setTag('transport', 'tcp');
      scope.setTag('request_id', requestId ?? 'sin-correlacion');
      // Solo se registran las claves del payload, nunca sus valores: evita
      // que datos de negocio (o accidentalmente sensibles) viajen a Sentry.
      scope.setContext('rpc', {
        requestId: requestId ?? 'sin-correlacion',
        payloadKeys: data ? Object.keys(data) : [],
      });
      scope.addBreadcrumb({
        category: 'rpc.error',
        message: 'Excepción no controlada en handler TCP de Productos',
        level: 'error',
      });
      Sentry.captureException(exception);
    });
  }
}
