import { UnauthorizedException } from '@nestjs/common';
import { JwtAuthGuard } from './jwt-auth.guard';

/**
 * Verifica el comportamiento NUEVO del guard: rechazar un token cuyo jti está
 * en la lista de revocados y aceptar uno que no lo está.
 *
 * Sin el cambio de esta actividad (la consulta a TokenBlacklistService en
 * jwt-auth.guard.ts) el primer caso devolvería true y la prueba falla.
 */
describe('JwtAuthGuard — revocación de sesión', () => {
  // canActivate del AuthGuard('jwt') de passport: se da por válido para aislar
  // exactamente la lógica de revocación que agrega esta actividad.
  const authGuardPrototype = Object.getPrototypeOf(JwtAuthGuard.prototype);

  beforeEach(() => {
    jest.spyOn(authGuardPrototype, 'canActivate').mockResolvedValue(true as never);
  });

  afterEach(() => jest.restoreAllMocks());

  // Contexto mínimo de Nest con el usuario que arma JwtStrategy.validate().
  const contextoCon = (user: any) =>
    ({
      getHandler: () => undefined,
      getClass: () => undefined,
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
    }) as any;

  const reflectorNoPublico = { getAllAndOverride: () => false } as any;

  it('rechaza con 401 un token cuyo jti está revocado', async () => {
    const guard = new JwtAuthGuard(reflectorNoPublico, {
      estaRevocado: jest.fn().mockResolvedValue(true),
    } as any);

    await expect(guard.canActivate(contextoCon({ jti: 'jti-revocado' }))).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('deja pasar un token cuyo jti NO está revocado', async () => {
    const guard = new JwtAuthGuard(reflectorNoPublico, {
      estaRevocado: jest.fn().mockResolvedValue(false),
    } as any);

    await expect(guard.canActivate(contextoCon({ jti: 'jti-vigente' }))).resolves.toBe(true);
  });

  it('no consulta la lista en rutas públicas (@Public)', async () => {
    const estaRevocado = jest.fn();
    const guard = new JwtAuthGuard({ getAllAndOverride: () => true } as any, {
      estaRevocado,
    } as any);

    await expect(guard.canActivate(contextoCon(undefined))).resolves.toBe(true);
    expect(estaRevocado).not.toHaveBeenCalled();
  });
});
