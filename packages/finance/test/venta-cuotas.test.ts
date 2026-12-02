import { simularVentaEnCuotas } from '../src';

describe('simulación de cuotas', () => {
  it('calcula el cronograma aunque el precio de lista sea muy superior al contado', () => {
    const venta = simularVentaEnCuotas({
      p: '1000', pContado: '1', tasa: { tep: '0.03', dias: 30 },
      n: 3, maxMeses: 12, fechaOperativa: '2026-09-15', diaCorte: 20, diaPago: 26,
    });
    expect(Object.keys(venta).sort()).toEqual(['ciclo', 'plan']);
    expect(venta.plan.filas).toHaveLength(3);
    expect(venta.plan.filas[2].saldoFinal.toFixed(2)).toBe('0.00');
    expect(venta.plan.filas.reduce((s, f) => s.plus(f.amortizacion), venta.plan.capitalCapitalizado.negated()).toFixed(2)).toBe('0.00');
  });
});
