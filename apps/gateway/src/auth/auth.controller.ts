import { Body, Controller, Post, Req } from '@nestjs/common';
import { AuthService } from './auth.service';
import { Public } from './decorators/public.decorator';

export class LoginDto {
  username: string;
  password: string;
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  async login(@Body() loginDto: LoginDto) {
    return this.authService.login(loginDto);
  }

  /**
   * Logout real. NO lleva @Public: el JwtAuthGuard global (app.module.ts) exige
   * un token válido, así que un anónimo recibe 401 y no puede revocar nada.
   */
  @Post('logout')
  async logout(@Req() req: any) {
    return this.authService.logout(req.user.jti, req.user.exp);
  }
}
