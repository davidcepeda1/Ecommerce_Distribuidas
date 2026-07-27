import { NestFactory } from '@nestjs/core';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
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

  const app = await NestFactory.createMicroservice<MicroserviceOptions>(AppModule, {
    transport: Transport.TCP,
    options: {
      host: '0.0.0.0',
      // Default 3005 ≠ 3000 del Gateway: en local sin Docker no chocan puertos.
      port: Number(process.env.PORT ?? 3005),
    },
  });
  await app.listen();
  // eslint-disable-next-line no-console
  console.log(`🟢 MS Pedidos escuchando TCP en puerto ${process.env.PORT ?? 3005}`);
}
bootstrap();
