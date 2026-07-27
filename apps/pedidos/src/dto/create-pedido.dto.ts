import { IsInt, IsOptional, IsPositive, IsString, IsUUID } from 'class-validator';

export class CreatePedidoDto {
  @IsUUID()
  productoId: string;

  @IsInt()
  @IsPositive()
  cantidad: number;

  // Examen final (Actividad D): viaja desde el Gateway y se reenvía a
  // Productos (TCP) y Notificaciones (Redis) para correlacionar errores.
  @IsOptional()
  @IsString()
  requestId?: string;
}
