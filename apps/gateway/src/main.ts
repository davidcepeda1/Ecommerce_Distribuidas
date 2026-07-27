import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import * as Sentry from '@sentry/node';

async function bootstrap() {
  // Inicializar Sentry si SENTRY_DSN está configurado
  if (process.env.SENTRY_DSN) {
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      environment: process.env.NODE_ENV || 'production',
      tracesSampleRate: 1.0,
      // Examen final (Actividad D): nunca deben viajar datos sensibles a Sentry
      // (el Gateway es quien recibe el header Authorization con el JWT).
      beforeSend(event) {
        if (event.request?.headers) {
          delete (event.request.headers as Record<string, unknown>)['authorization'];
          delete (event.request.headers as Record<string, unknown>)['cookie'];
        }
        return event;
      },
    });
  }

  const app = await NestFactory.create(AppModule);
  await app.listen(process.env.PORT ?? 3000, '0.0.0.0');
  // eslint-disable-next-line no-console
  console.log(`🟢 API Gateway HTTP escuchando en puerto ${process.env.PORT ?? 3000}`);
}
bootstrap();
