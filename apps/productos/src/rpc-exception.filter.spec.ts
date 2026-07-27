import { ArgumentsHost } from '@nestjs/common';
import { RpcExceptionFilter } from './rpc-exception.filter';
import * as Sentry from '@sentry/node';

/**
 * Examen final — Actividad D.
 * Antes del fix, este filtro solo hacía `logger.error(...)`: nunca llamaba a
 * Sentry.captureException, así que un error real de Productos no llegaba al
 * panel pese a que main.ts ya inicializa Sentry (línea 10). Esta prueba
 * falla contra esa versión y pasa con el fix de rpc-exception.filter.ts.
 */
jest.mock('@sentry/node', () => ({
  withScope: jest.fn((callback: (scope: any) => void) => {
    const scope = { setTag: jest.fn(), setContext: jest.fn(), addBreadcrumb: jest.fn() };
    callback(scope);
  }),
  captureException: jest.fn(),
}));

function buildHost(data: Record<string, unknown>): ArgumentsHost {
  return {
    switchToRpc: () => ({ getData: () => data }),
  } as unknown as ArgumentsHost;
}

describe('RpcExceptionFilter (Productos)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('captura en Sentry una excepción no controlada, con service=productos y el request_id del payload', () => {
    const filter = new RpcExceptionFilter();
    const host = buildHost({ productoId: 'abc-123', cantidad: 1, requestId: 'req-e2e-001' });

    filter.catch(new Error('fallo simulado de base de datos'), host);

    expect(Sentry.withScope).toHaveBeenCalledTimes(1);
    expect(Sentry.captureException).toHaveBeenCalledTimes(1);

    const scopeArg = (Sentry.withScope as jest.Mock).mock.calls[0][0];
    const scope = { setTag: jest.fn(), setContext: jest.fn(), addBreadcrumb: jest.fn() };
    scopeArg(scope);

    expect(scope.setTag).toHaveBeenCalledWith('service', 'productos');
    expect(scope.setTag).toHaveBeenCalledWith('transport', 'tcp');
    expect(scope.setTag).toHaveBeenCalledWith('request_id', 'req-e2e-001');
  });

  it('etiqueta request_id como "sin-correlacion" cuando el payload no lo trae', () => {
    const filter = new RpcExceptionFilter();
    const host = buildHost({ productoId: 'abc-123', cantidad: 1 });

    filter.catch(new Error('otro fallo'), host);

    const scopeArg = (Sentry.withScope as jest.Mock).mock.calls[0][0];
    const scope = { setTag: jest.fn(), setContext: jest.fn(), addBreadcrumb: jest.fn() };
    scopeArg(scope);

    expect(scope.setTag).toHaveBeenCalledWith('request_id', 'sin-correlacion');
  });
});
