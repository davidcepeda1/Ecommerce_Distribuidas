import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { join } from 'path';
import { AppController } from './app.controller';
import { MicroserviceExceptionFilter } from './microservice-exception.filter';
import { AuthModule } from './auth/auth.module';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { RolesGuard } from './auth/roles.guard';

@Module({
  imports: [
    AuthModule,
    ClientsModule.register([
      {
        name: 'PEDIDOS_TCP',
        transport: Transport.TCP,
        options: {
          host: process.env.SVC_PEDIDOS_HOST ?? 'localhost',
          port: Number(process.env.SVC_PEDIDOS_PORT ?? 3005),
        },
      },
      {
        name: 'PRODUCTOS_TCP',
        transport: Transport.TCP,
        options: {
          host: process.env.SVC_PRODUCTOS_HOST ?? 'localhost',
          port: Number(process.env.SVC_PRODUCTOS_PORT ?? 3001),
        },
      },
      {
        // Cliente gRPC hacia MS Productos (Avance 2). Contrato productos.proto.
        name: 'PRODUCTOS_GRPC',
        transport: Transport.GRPC,
        options: {
          package: 'productos',
          protoPath: join(process.cwd(), '..', '..', 'proto', 'productos.proto'),
          url: process.env.GRPC_PRODUCTOS_URL ?? 'localhost:5000',
        },
      },
    ]),
  ],
  controllers: [AppController],
  providers: [
    { provide: APP_FILTER, useClass: MicroserviceExceptionFilter },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
