import { NestFactory } from '@nestjs/core';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { join } from 'path';
import { AppModule } from './app.module';
import * as Sentry from '@sentry/node';

async function bootstrap() {
  // Inicializar Sentry si SENTRY_DSN está configurado
  if (process.env.SENTRY_DSN) {
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      environment: process.env.NODE_ENV || 'production',
      tracesSampleRate: 1.0,
      // Examen final (Actividad D): nunca deben viajar datos sensibles a Sentry.
      beforeSend(event) {
        if (event.request?.headers) {
          delete (event.request.headers as Record<string, unknown>)['authorization'];
          delete (event.request.headers as Record<string, unknown>)['cookie'];
        }
        return event;
      },
    });
  }

  // App híbrida: HTTP mínimo (no expuesto) + dos transportes de microservicio.
  const app = await NestFactory.create(AppModule);

  // Transporte 1 — TCP: camino síncrono del Avance 1 (se conserva).
  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.TCP,
    options: { host: '0.0.0.0', port: Number(process.env.PORT ?? 3001) },
  });

  // Transporte 2 — gRPC (Avance 2): contrato productos.proto, canal de lectura.
  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.GRPC,
    options: {
      package: 'productos',
      protoPath: join(process.cwd(), '..', '..', 'proto', 'productos.proto'),
      url: `0.0.0.0:${Number(process.env.GRPC_PORT ?? 5000)}`,
    },
  });

  await app.startAllMicroservices();
  await app.listen(Number(process.env.HTTP_PORT ?? 3002), '0.0.0.0');
  // eslint-disable-next-line no-console
  console.log(
    `🟢 MS Productos — TCP:${process.env.PORT ?? 3001} · gRPC:${process.env.GRPC_PORT ?? 5000}`,
  );
}
bootstrap();
