import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

/**
 * Lista de tokens revocados (logout real), respaldada en el Redis que ya
 * levanta el docker-compose del grupo (docker-compose.yml:27).
 *
 * Cada entrada se guarda como `jwt:revocado:<jti>` con TTL igual al tiempo
 * de vida que le quedaba al token: cuando el token expira por sí solo, la
 * entrada desaparece y la lista no crece de forma indefinida.
 */
@Injectable()
export class TokenBlacklistService implements OnModuleDestroy {
  private readonly logger = new Logger(TokenBlacklistService.name);
  private readonly redis: Redis;

  constructor() {
    this.redis = new Redis({
      host: process.env.REDIS_HOST ?? 'localhost',
      port: Number(process.env.REDIS_PORT ?? 6379),
      lazyConnect: false,
      maxRetriesPerRequest: 1,
    });
    this.redis.on('error', (err) => this.logger.error(`Redis no disponible: ${err.message}`));
  }

  private clave(jti: string): string {
    return `jwt:revocado:${jti}`;
  }

  /**
   * Revoca un token. `exp` es el claim del JWT (segundos epoch): el TTL se
   * calcula como los segundos que le faltaban para expirar.
   * Idempotente: revocar dos veces el mismo jti no falla ni duplica nada.
   */
  async revocar(jti: string, exp: number): Promise<{ revocado: boolean; ttlSegundos: number }> {
    const ttl = Math.max(0, exp - Math.floor(Date.now() / 1000));
    if (ttl === 0) {
      // El token ya expiró por su cuenta: no hay nada que revocar.
      return { revocado: false, ttlSegundos: 0 };
    }
    await this.redis.set(this.clave(jti), '1', 'EX', ttl);
    this.logger.log(`Token revocado jti=${jti} (TTL ${ttl}s)`);
    return { revocado: true, ttlSegundos: ttl };
  }

  /**
   * ¿Está revocado este jti?
   *
   * Falla CERRADO: si Redis no responde, se asume revocado y la petición se
   * rechaza. Preferimos negar el acceso a arriesgarnos a aceptar un token que
   * ya fue cerrado (decisión documentada en la bitácora).
   */
  async estaRevocado(jti?: string): Promise<boolean> {
    if (!jti) return false; // token antiguo sin jti: lo resuelve el guard
    try {
      return (await this.redis.exists(this.clave(jti))) === 1;
    } catch (err) {
      this.logger.error(`Fallo consultando la lista de revocados, se rechaza por seguridad: ${err}`);
      return true;
    }
  }

  async onModuleDestroy() {
    await this.redis.quit().catch(() => undefined);
  }
}
