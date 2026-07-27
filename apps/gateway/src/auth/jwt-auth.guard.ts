import { Injectable, ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Reflector } from '@nestjs/core';
import { TokenBlacklistService } from './token-blacklist.service';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(
    private reflector: Reflector,
    private readonly blacklist: TokenBlacklistService,
  ) {
    super();
  }

  async canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>('isPublic', [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    // 1) Validación de firma/expiración que ya hacía el guard (passport-jwt).
    const autenticado = (await super.canActivate(context)) as boolean;
    if (!autenticado) {
      return false;
    }

    // 2) Revocación de sesión: un token con firma válida puede estar cerrado.
    //    El mensaje es distinguible del de "token inválido o expirado".
    const req = context.switchToHttp().getRequest();
    if (await this.blacklist.estaRevocado(req.user?.jti)) {
      throw new UnauthorizedException('Sesión cerrada: el token fue revocado');
    }

    return true;
  }
}
