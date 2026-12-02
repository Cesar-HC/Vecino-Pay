import { liquidarCreditoAFecha, registrarPago, tasaDelPeriodo } from '../src';

const ejercicio = (fechaPago = '2026-12-01') => liquidarCreditoAFecha({
  partidas: [{ ref: '1', capital: '136.00', fechaInicio: '2026-11-13' }],
  tasa: { tep: '0.30', dias: 360 },
  tasaMora: tasaDelPeriodo({ tipo: 'NOMINAL', valor: '0.36', plazo: 360, capitalizacion: 1 }),
  fechaVencimiento: '2026-11-26', fechaPago,
});

it('reproduce el ejercicio: 18 días compensatorios, 5 de mora, total 138.48', () => {
  const r = ejercicio();
  expect(r.partidas[0].dias).toBe(18);
  expect(r.diasMora).toBe(5);
  expect(r.interes.toFixed(2)).toBe('1.80');
  expect(r.mora.toFixed(2)).toBe('0.68');
  expect(r.totalALaFecha.toFixed(2)).toBe('138.48');
  const pago = registrarPago({
    total: r.total, capital: r.capital, interes: r.interes, capitalParaMora: r.capital,
    tasaMora: { tep: '0.001', dias: 1 }, fechaPago: '2026-11-26',
    fechaOperativaPago: '2026-12-01', montoPagado: '138.48',
  });
  expect(pago.aceptado).toBe(true);
});

it('el compensatorio termina en la fecha del pago, antes o después del vencimiento', () => {
  const alVencer = ejercicio('2026-11-26');
  expect(alVencer.partidas[0].dias).toBe(13);
  expect(alVencer.diasMora).toBe(0);
  expect(alVencer.interes.toFixed(2)).toBe('1.29');
  const temprano = ejercicio('2026-11-23');
  expect(temprano.partidas[0].dias).toBe(10);
  expect(temprano.mora.toFixed(2)).toBe('0.00');
  expect(temprano.interes.lt(alVencer.interes)).toBe(true);
});

it('rechaza un pago anterior a la compra y redondea cada compra por separado', () => {
  expect(() => ejercicio('2026-11-12')).toThrow(/anterior/);
  const r = liquidarCreditoAFecha({
    partidas: [
      { ref: '1', capital: '136', fechaInicio: '2026-11-13' },
      { ref: '2', capital: '136', fechaInicio: '2026-11-23' },
    ], tasa: { tep: '0.30', dias: 360 }, tasaMora: { tep: '0.001', dias: 1 },
    fechaVencimiento: '2026-11-26', fechaPago: '2026-12-01',
  });
  expect(r.partidas.map(p => p.dias)).toEqual([18, 8]);
  expect(r.capital.toFixed(2)).toBe('272.00');
  expect(r.mora.toFixed(2)).toBe('1.36');
});

it('en cuotas mantiene el interés pactado y la cuota completa gana compensatorio y mora por el atraso', () => {
  const r = liquidarCreditoAFecha({
    partidas: [{ ref: '1', capital: '100', fechaInicio: '2026-11-26', interesPactado: '3' }],
    tasa: { tep: '0.30', dias: 360 }, tasaMora: { tep: '0.001', dias: 1 },
    fechaVencimiento: '2026-11-26', fechaPago: '2026-11-28',
  });
  // 103 × [(1.30)^(2/360) − 1] = 0.15; 103 × [(1.001)^2 − 1] = 0.21
  expect(r.interes.toFixed(2)).toBe('3.15');
  expect(r.baseMora.toFixed(2)).toBe('103.00');
  expect(r.mora.toFixed(2)).toBe('0.21');
  expect(r.totalALaFecha.toFixed(2)).toBe('103.36');
});
