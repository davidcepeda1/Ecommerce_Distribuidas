import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { Request, Response } from 'express';
import * as Sentry from '@sentry/node';

/**
 * Los microservicios (Pedidos/Productos) rechazan sus llamadas TCP con
 * objetos { status, message } vía RpcException. Este filtro los traduce
 * a respuestas HTTP normales para el cliente del Gateway.
 */
@Catch()
export class MicroserviceExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(MicroserviceExceptionFilter.name);

  catch(exception: any, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request & { requestId?: string }>();
    const requestId = req?.requestId;

    if (exception instanceof HttpException) {
      return res.status(exception.getStatus()).json(exception.getResponse());
    }

    if (typeof exception?.code === 'number' && exception?.status === undefined) {
      const grpcToHttp: Record<number, number> = { 3: 400, 5: 404, 7: 403, 16: 401 };
      const grpcStatus = grpcToHttp[exception.code] ?? 500;
      const grpcMsg = exception.details ?? exception.message ?? 'Error en llamada gRPC';
      if (grpcStatus >= 500) {
        this.logger.error(`gRPC ${exception.code} - ${grpcMsg}`);
        this.capturarEnSentry(exception, 'grpc', requestId, req?.originalUrl);
      }
      return res.status(grpcStatus).json({ statusCode: grpcStatus, message: grpcMsg });
    }

    const status = typeof exception?.status === 'number' ? exception.status : 500;
    const message = exception?.message ?? 'Error inesperado en el sistema';

    if (status >= 500) {
      this.logger.error(`${status} - ${message}`, exception?.stack);
      this.capturarEnSentry(exception, 'tcp', requestId, req?.originalUrl);
    }

    res.status(status).json({ statusCode: status, message });
  }

  // Examen final — Actividad D: mismo convenio de tags (service/transport/
  // request_id) que los filtros RPC de Pedidos y Productos, para poder
  // seguir un mismo request_id a través de los 4 servicios en Sentry.
  private capturarEnSentry(
    exception: unknown,
    transport: 'grpc' | 'tcp',
    requestId: string | undefined,
    route: string | undefined,
  ) {
    Sentry.withScope((scope) => {
      scope.setTag('service', 'gateway');
      scope.setTag('transport', transport);
      scope.setTag('request_id', requestId ?? 'sin-correlacion');
      scope.setContext('http', { route: route ?? 'desconocida', requestId: requestId ?? 'sin-correlacion' });
      scope.addBreadcrumb({
        category: 'gateway.error',
        message: `Error propagado desde downstream (${transport})`,
        level: 'error',
      });
      Sentry.captureException(exception);
    });
  }
}
