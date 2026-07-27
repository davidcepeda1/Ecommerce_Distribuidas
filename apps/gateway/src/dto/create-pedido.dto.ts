import { IsInt, IsOptional, IsPositive, IsString, IsUUID } from 'class-validator';

export class CreatePedidoDto {
  @IsUUID()
  productoId: string;

  @IsInt()
  @IsPositive()
  cantidad: number;

  // Examen final (Actividad D): id de correlación para enlazar este pedido
  // con los eventos de Sentry que pueda generar downstream (Pedidos/Productos).
  @IsOptional()
  @IsString()
  requestId?: string;
}
