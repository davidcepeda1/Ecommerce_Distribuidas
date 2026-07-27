import { IsInt, IsOptional, IsPositive, IsString, IsUUID } from 'class-validator';

export class VerificarStockDto {
  @IsUUID()
  productoId: string;

  @IsInt()
  @IsPositive()
  cantidad: number;

  // Examen final (Actividad D): id de correlación reenviado por Pedidos,
  // usado por RpcExceptionFilter para etiquetar el evento en Sentry.
  @IsOptional()
  @IsString()
  requestId?: string;
}
