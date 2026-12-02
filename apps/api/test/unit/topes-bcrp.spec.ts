import { Dec } from '@vecinopay/finance';
import { Prisma } from '@prisma/client';
import { validarTopeBcrp, validarTopeAnual } from '../../src/clientes/topes-bcrp';
import { ClientesService, ClientesController } from '../../src/clientes/clientes';
import { BdService } from '../../src/bd/bd.service';
import { RelojDePrueba } from '../apoyo/reloj-de-prueba';
import { LUIS } from '../apoyo/app';

describe('topes BCRP', () => {
  it('la nota recalcula el límite por moneda, plazo y tipo de interés', () => {
    const controlador = new ClientesController({} as ClientesService, new RelojDePrueba('2026-12-01T12:00:00-05:00'));
    const tasa = { tipo: 'EFECTIVA' as const, valor: '1.10', plazo: 360 };
    expect(controlador.calcular({ tasa, moneda: 'PEN' })).toMatchObject({ bcrp: { excede: false } });
    expect(controlador.calcular({ tasa, moneda: 'USD' })).toMatchObject({ bcrp: { excede: true } });
    expect(controlador.calcular({ tasa: { ...tasa, valor: '0.10' }, moneda: 'PEN', mora: true })).toMatchObject({ bcrp: { excede: false } });
    expect(controlador.calcular({ tasa: { ...tasa, valor: '0.10', plazo: 30 }, moneda: 'PEN', mora: true })).toMatchObject({ bcrp: { excede: true } });
  });
  it.each([['PEN', '1.1468'], ['USD', '1.0314']])('acepta el límite exacto y rechaza el exceso en %s', (moneda, limite) => {
    expect(() => validarTopeAnual(new Dec(limite), moneda, '2026-12-01')).not.toThrow();
    expect(() => validarTopeAnual(new Dec(limite).plus('0.000000001'), moneda, '2026-12-01')).toThrow(/supera el tope/);
    expect(() => validarTopeAnual(new Dec(limite).times('0.15'), moneda, '2026-12-01', true)).not.toThrow();
    expect(() => validarTopeAnual(new Dec(limite).times('0.15').plus('0.000000001'), moneda, '2026-12-01', true)).toThrow(/moratoria/);
  });
  it('convierte tasas mensuales y nominales a TEA antes de comparar', () => {
    expect(() => validarTopeBcrp({ tipo: 'EFECTIVA', valor: '0.07', plazo: 30 }, 'PEN', '2026-12-01')).toThrow(/supera el tope/);
    expect(() => validarTopeBcrp({ tipo: 'NOMINAL', valor: '1', plazo: 360, capitalizacion: 30 }, 'USD', '2026-12-01')).toThrow(/supera el tope/);
    expect(() => validarTopeBcrp({ tipo: 'EFECTIVA', valor: '0.05', plazo: 30 }, 'USD', '2026-12-01')).not.toThrow();
  });
  it('usa la vigencia correspondiente y no reutiliza topes vencidos', () => {
    expect(() => validarTopeAnual(new Dec('1.145'), 'PEN', '2026-10-31')).toThrow(/supera el tope/);
    expect(() => validarTopeAnual(new Dec('1.145'), 'PEN', '2026-11-01')).not.toThrow();
    expect(() => validarTopeAnual(new Dec('0.1'), 'PEN', '2027-01-31')).not.toThrow();
    expect(() => validarTopeAnual(new Dec('0.1'), 'PEN', '2027-02-01')).toThrow(/actualizar/);
  });
  it.each(['PEN', 'USD'] as const)('no crea la ficha ni la cuenta cuando se supera el tope en %s', async moneda => {
    const transaccionEnTienda = jest.fn();
    const servicio = new ClientesService({ transaccionEnTienda } as unknown as BdService, new RelojDePrueba('2026-12-01T12:00:00-05:00'));
    await expect(servicio.crear({ perfil: 'DUENO', usuarioId: 2n, tiendaId: 1n }, {
      ...LUIS('12345678'), moneda, tasa: { tipo: 'EFECTIVA', valor: '1.15', plazo: 360 },
    })).rejects.toThrow(/supera el tope/);
    expect(transaccionEnTienda).not.toHaveBeenCalled();
  });
  it.each([
    { moneda: 'USD' as const },
    { tasa: { tipo: 'EFECTIVA' as const, valor: '1.15', plazo: 360 } },
    { tasaMora: { tipo: 'EFECTIVA' as const, valor: '0.18', plazo: 360 } },
  ])('rechaza editar tasas o cambiar de moneda sin guardar cambios: %j', async cambios => {
    const update = jest.fn();
    const trabajo = {
      bloquearCliente: jest.fn(),
      bd: {
        cliente: { findFirst: jest.fn().mockResolvedValue({
          id: 1n, dia_corte: 20, dia_pago: 26, moneda: 'PEN', tipo_tasa: 'EFECTIVA', valor_tasa: new Prisma.Decimal('1.10'),
          plazo_tasa: 360, capitalizacion: null, ted_mora: new Prisma.Decimal('0.0001'),
        }), update },
        compra: { findMany: jest.fn().mockResolvedValue([]) },
      },
    };
    const bd = { transaccionEnTienda: jest.fn().mockImplementation((_id, fn) => fn(trabajo)) };
    const servicio = new ClientesService(bd as unknown as BdService, new RelojDePrueba('2026-12-01T12:00:00-05:00'));
    await expect(servicio.editar({ perfil: 'DUENO', usuarioId: 2n, tiendaId: 1n }, 1n, cambios)).rejects.toThrow(/supera el tope/);
    expect(update).not.toHaveBeenCalled();
  });
});
