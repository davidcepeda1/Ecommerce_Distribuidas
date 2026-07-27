import { Body, Controller, Get, Inject, OnModuleInit, Param, Post, Req, UsePipes, ValidationPipe } from '@nestjs/common';
import { ClientGrpc, ClientProxy } from '@nestjs/microservices';
import { Request } from 'express';
import { randomUUID } from 'crypto';
import { firstValueFrom, Observable } from 'rxjs';
import { CreatePedidoDto } from './dto/create-pedido.dto';
import { Public } from './auth/decorators/public.decorator';

type RequestConCorrelacion = Request & { requestId?: string };

interface ProductoResponse {
  id: string;
  nombre: string;
  precio: number;
  stock: number;
}

interface ProductosGrpcService {
  ObtenerProducto(data: { id: string }): Observable<ProductoResponse>;
}

@Controller('api')
export class AppController implements OnModuleInit {
  private productosGrpc: ProductosGrpcService;

  constructor(
    @Inject('PEDIDOS_TCP') private readonly pedidosClient: ClientProxy,
    @Inject('PRODUCTOS_TCP') private readonly productosClient: ClientProxy,
    @Inject('PRODUCTOS_GRPC') private readonly productosGrpcClient: ClientGrpc,
  ) {}

  onModuleInit() {
    this.productosGrpc = this.productosGrpcClient.getService<ProductosGrpcService>('ProductosService');
  }

  // Camino A — síncrono: Gateway --TCP--> Pedidos --TCP--> Productos (espera respuesta).
  // Examen final (Actividad D): se genera un request_id aquí y se reenvía
  // dentro del payload TCP para poder correlacionar en Sentry un error de
  // Pedidos/Productos con la petición HTTP que lo originó.
  @Post('pedidos')
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
  crearPedido(@Body() dto: CreatePedidoDto, @Req() req: RequestConCorrelacion) {
    const requestId = randomUUID();
    req.requestId = requestId; // leído por MicroserviceExceptionFilter si esta petición falla
    return firstValueFrom(this.pedidosClient.send('pedidos.crear', { ...dto, requestId }));
  }

  // Camino B — asíncrono: Gateway --TCP--> Pedidos, que solo publica el
  // evento en Redis y responde sin esperar a MS Notificaciones.
  @Post('pedidos/async')
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
  crearPedidoAsync(@Body() dto: CreatePedidoDto, @Req() req: RequestConCorrelacion) {
    const requestId = randomUUID();
    req.requestId = requestId;
    return firstValueFrom(this.pedidosClient.send('pedidos.crearAsync', { ...dto, requestId }));
  }

  @Get('pedidos')
  listarPedidos() {
    return firstValueFrom(this.pedidosClient.send('pedidos.listar', {}));
  }

  @Get('productos')
  listarProductos() {
    return firstValueFrom(this.productosClient.send('productos.listar', {}));
  }

  @Get('productos/:id')
  obtenerProducto(@Param('id') id: string) {
    return firstValueFrom(this.productosClient.send('productos.obtener', { id }));
  }

  // Avance 2 — camino gRPC: Gateway --gRPC--> Productos (ObtenerProducto).
  // Un id inexistente devuelve NOT_FOUND controlado, mapeado a HTTP 404 por el filtro.
  @Get('grpc/productos/:id')
  obtenerProductoGrpc(@Param('id') id: string) {
    return firstValueFrom(this.productosGrpc.ObtenerProducto({ id }));
  }

  @Public()
  @Get('debug-sentry')
  throwError() {
    throw new Error('Mi primer error de prueba en Sentry');
  }

}
