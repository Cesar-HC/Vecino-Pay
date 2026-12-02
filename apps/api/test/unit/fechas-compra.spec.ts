import { resolverFechaCompra } from '../../src/compras/compras';
import { fechaOperativaLocal } from '@vecinopay/finance';

describe('fecha y hora de compra', () => {
  const actual = { fecha: '2026-12-01', hora: '12:30:45' };
  it('usa la fecha y los minutos ingresados en lugar del reloj', () => {
    expect(resolverFechaCompra({ fechaInicio: '2026-11-25', horaCompra: '16:42' }, actual))
      .toEqual({ fecha: '2026-11-25', hora: '16:42:00' });
  });
  it('mantiene el cálculo del corte con la hora elegida', () => {
    const antes = resolverFechaCompra({ horaCompra: '17:00' }, actual);
    const despues = resolverFechaCompra({ horaCompra: '17:01' }, actual);
    expect(fechaOperativaLocal(antes.fecha, antes.hora)).toBe('2026-12-01');
    expect(fechaOperativaLocal(despues.fecha, despues.hora)).toBe('2026-12-02');
  });
  it('rechaza fechas inexistentes y horas inválidas', () => {
    expect(() => resolverFechaCompra({ fechaInicio: '2026-02-30' }, actual)).toThrow();
    expect(() => resolverFechaCompra({ horaCompra: '24:00' }, actual)).toThrow();
  });
});
