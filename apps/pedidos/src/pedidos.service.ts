import { Inject, Injectable, Logger } from '@nestjs/common';
import { ClientProxy, RpcException } from '@nestjs/microservices';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { catchError, firstValueFrom, timeout, retryWhen, timer, take, mergeMap } from 'rxjs';
import { Pedido, EstadoPedido } from './pedido.entity';
import { CreatePedidoDto } from './dto/create-pedido.dto';

@Injectable()
export class PedidosService {
  private readonly logger = new Logger(PedidosService.name);

  constructor(
    @InjectRepository(Pedido)
    private readonly pedidoRepo: Repository<Pedido>,
    @Inject('PRODUCTOS_TCP') private readonly productosClient: ClientProxy,
    @Inject('EVENTOS_REDIS') private readonly eventosClient: ClientProxy,
  ) {}

  async listar(): Promise<Pedido[]> {
    return this.pedidoRepo.find();
  }

  /**
   * Camino síncrono (TCP): espera la respuesta de MS Productos antes de
   * continuar. Si Productos está caído o tarda, la petición completa falla
   * (acoplamiento temporal) y la latencia de este salto se SUMA a la total.
   */
  async crear(dto: CreatePedidoDto): Promise<Pedido> {
    const resultado = await firstValueFrom(
      this.productosClient.send('productos.verificarYReservarStock', dto).pipe(
        timeout(500),
        retryWhen(errors =>
          errors.pipe(
            mergeMap((err, i) => {
              if (i >= 2) {
                throw err;
              }
              const delay = i === 0 ? 100 : 300;
              this.logger.warn(`Reintento ${i + 1} tras ${delay}ms: ${err.message ?? err}`);
              return timer(delay);
            }),
          ),
        ),
        catchError((err) => {
          this.logger.error(`Fallo definitivo tras 2 reintentos: ${err.message ?? err}`);
          throw new RpcException({
            status: 503,
            message: 'MS Productos no disponible: no se pudo verificar stock tras reintentos (acoplamiento temporal)',
          });
        }),
      ),
    );

    if (!resultado.ok) {
      throw new RpcException({ status: 409, message: resultado.motivo ?? 'No se pudo crear el pedido' });
    }

    const pedido = this.pedidoRepo.create({
      productoId: dto.productoId,
      cantidad: dto.cantidad,
      estado: EstadoPedido.CONFIRMADO,
    });
    const guardado = await this.pedidoRepo.save(pedido);

    // Camino asíncrono (Redis): se publica el evento y NO se espera a que
    // MS Notificaciones lo procese. Si Notificaciones está caído, este
    // pedido igual se crea con éxito.
    this.eventosClient.emit('pedido.creado', {
      pedidoId: guardado.id,
      productoId: guardado.productoId,
      cantidad: guardado.cantidad,
    });

    return guardado;
  }

  /**
   * Camino asíncrono "puro" (Redis): persiste el pedido en estado PENDIENTE
   * y publica el evento, SIN esperar ningún salto TCP síncrono. Hace el mismo
   * trabajo local que crear() (validación + escritura en BD): la única
   * diferencia frente al camino síncrono es NO esperar al downstream, así el
   * benchmark compara asincronía y no cantidad de trabajo.
   */
  async crearAsync(dto: CreatePedidoDto): Promise<Pedido> {
    const pedido = this.pedidoRepo.create({
      productoId: dto.productoId,
      cantidad: dto.cantidad,
      estado: EstadoPedido.PENDIENTE,
    });
    const guardado = await this.pedidoRepo.save(pedido);

    this.eventosClient.emit('pedido.creado', {
      pedidoId: guardado.id,
      productoId: guardado.productoId,
      cantidad: guardado.cantidad,
    });
    return guardado;
  }
}
