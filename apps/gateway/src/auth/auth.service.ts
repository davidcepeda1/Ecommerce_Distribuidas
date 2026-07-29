import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'crypto';
import { TokenBlacklistService } from './token-blacklist.service';

export class LoginDto {
  username: string;
  password: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly blacklist: TokenBlacklistService,
  ) {}

  async login(loginDto: LoginDto) {
    // Validación simple de credenciales (para demo)
    // En producción, esto debería validar contra una base de datos
    if (loginDto.username === 'admin' && loginDto.password === 'admin') {
      const payload = { username: loginDto.username, sub: '1', role: 'admin', jti: randomUUID() };
      return {
        access_token: this.jwtService.sign(payload),
      };
    }

    if (loginDto.username === 'user' && loginDto.password === 'user') {
      const payload = { username: loginDto.username, sub: '2', role: 'user', jti: randomUUID() };
      return {
        access_token: this.jwtService.sign(payload),
      };
    }

    throw new UnauthorizedException('Credenciales inválidas');
  }

  /**
   * Logout real: registra el jti del token presentado en la lista de
   * revocados. A partir de aquí el guard lo rechaza aunque no haya expirado.
   */
  async logout(jti: string, exp: number) {
    const { revocado, ttlSegundos } = await this.blacklist.revocar(jti, exp);
    return {
      mensaje: revocado
        ? 'Sesión cerrada: el token quedó revocado'
        : 'El token ya estaba expirado; no hubo nada que revocar',
      expiraEnSegundos: ttlSegundos,
    };
  }
}
