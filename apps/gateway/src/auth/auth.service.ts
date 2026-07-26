import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

export class LoginDto {
  username: string;
  password: string;
}

@Injectable()
export class AuthService {
  constructor(private readonly jwtService: JwtService) {}

  async login(loginDto: LoginDto) {
    // Validación simple de credenciales (para demo)
    // En producción, esto debería validar contra una base de datos
    if (loginDto.username === 'admin' && loginDto.password === 'admin') {
      const payload = { username: loginDto.username, sub: '1', role: 'admin' };
      return {
        access_token: this.jwtService.sign(payload),
      };
    }
    
    if (loginDto.username === 'user' && loginDto.password === 'user') {
      const payload = { username: loginDto.username, sub: '2', role: 'user' };
      return {
        access_token: this.jwtService.sign(payload),
      };
    }

    throw new UnauthorizedException('Credenciales inválidas');
  }
}
