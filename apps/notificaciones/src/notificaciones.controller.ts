import { Controller, Logger } from '@nestjs/common';
import { EventPattern, Payload } from '@nestjs/microservices';
import { NotificacionesService } from './notificaciones.service';
import * as Sentry from '@sentry/node';

@Controller()
export class NotificacionesController {
  private readonly logger = new Logger(NotificacionesController.name);

  constructor(private readonly notificacionesService: NotificacionesService) {}

  @EventPattern('pedido.creado')
  handlePedidoCreado(@Payload() data: { pedidoId: string; productoId: string; cantidad: number }) {
    try {
      this.notificacionesService.notificarPedidoCreado(data);
    } catch (err) {
      this.logger.error(`Error procesando evento pedido.creado: ${err}`);
      Sentry.withScope((scope) => {
        scope.setTag('service', 'svc-notificaciones');
        scope.setTag('transport', 'Redis');
        Sentry.captureException(err);
      });
    }
  }

  @EventPattern('stock.bajo')
  handleStockBajo(@Payload() data: { productoId: string; nombre: string; stock: number }) {
    try {
      this.notificacionesService.alertarStockBajo(data);
    } catch (err) {
      this.logger.error(`Error procesando evento stock.bajo: ${err}`);
      Sentry.withScope((scope) => {
        scope.setTag('service', 'svc-notificaciones');
        scope.setTag('transport', 'RabbitMQ');
        Sentry.captureException(err);
      });
    }
  }
}
