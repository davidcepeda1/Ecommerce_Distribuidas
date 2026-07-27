import { Controller, Logger } from '@nestjs/common';
import { EventPattern, Payload } from '@nestjs/microservices';
import { NotificacionesService } from './notificaciones.service';
import * as Sentry from '@sentry/node';

@Controller()
export class NotificacionesController {
  private readonly logger = new Logger(NotificacionesController.name);

  constructor(private readonly notificacionesService: NotificacionesService) {}

  @EventPattern('pedido.creado')
  handlePedidoCreado(
    @Payload() data: { pedidoId: string; productoId: string; cantidad: number; requestId?: string },
  ) {
    try {
      this.notificacionesService.notificarPedidoCreado(data);
    } catch (err) {
      this.logger.error(`Error procesando evento pedido.creado: ${err}`);
      this.capturarEnSentry(err, 'redis', 'pedido.creado', data.requestId);
    }
  }

  @EventPattern('stock.bajo')
  handleStockBajo(@Payload() data: { productoId: string; nombre: string; stock: number }) {
    try {
      this.notificacionesService.alertarStockBajo(data);
    } catch (err) {
      this.logger.error(`Error procesando evento stock.bajo: ${err}`);
      this.capturarEnSentry(err, 'rabbitmq', 'stock.bajo', undefined);
    }
  }

  // Examen final — Actividad D: mismo convenio de tags que los filtros RPC
  // de Pedidos/Productos. requestId llega desde pedidos.service.ts (evento
  // pedido.creado), cerrando la correlación Gateway → Pedidos → Notificaciones.
  private capturarEnSentry(
    exception: unknown,
    transport: 'redis' | 'rabbitmq',
    evento: string,
    requestId: string | undefined,
  ) {
    Sentry.withScope((scope) => {
      scope.setTag('service', 'notificaciones');
      scope.setTag('transport', transport);
      scope.setTag('request_id', requestId ?? 'sin-correlacion');
      scope.setContext('evento', { nombre: evento, requestId: requestId ?? 'sin-correlacion' });
      scope.addBreadcrumb({
        category: 'evento.error',
        message: `Fallo procesando evento ${evento}`,
        level: 'error',
      });
      Sentry.captureException(exception);
    });
  }
}
