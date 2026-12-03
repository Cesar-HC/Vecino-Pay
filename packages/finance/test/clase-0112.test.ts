import {
  cancelacionAnticipada, liquidarCreditoAFecha, planDeCuotas, tasaDelPeriodo, valorHoy,
} from '../src';

/**
 * Casos que el profesor validó en la exposición del 01/12/2026 (cifras calculadas por él en clase).
 * Compensatorio hasta el pago efectivo, mora solo desde el vencimiento, días exactos, año de 360.
 */
const tn36Diaria = tasaDelPeriodo({ tipo: 'NOMINAL', valor: '0.36', plazo: 360, capitalizacion: 1 });
const tea30 = { tep: '0.30', dias: 360 };
const tea12 = { tep: '0.12', dias: 360 };
const tea15 = { tep: '0.15', dias: 360 };

describe('Compra a fin de mes pagada tarde', () => {
  it('S/ 150 al 36 % nominal con capitalización diaria del 20/11 al 01/12: 11 días, S = 151.66', () => {
    const r = liquidarCreditoAFecha({
      partidas: [{ ref: '1', capital: '150', fechaInicio: '2026-11-20' }],
      tasa: tn36Diaria, tasaMora: tea12, fechaVencimiento: '2026-12-26', fechaPago: '2026-12-01',
    });
    expect(r.partidas[0].dias).toBe(11);
    expect(r.total.toFixed(2)).toBe('151.66');
  });

  it('S/ 150 del 05/11, vence el 26/11 y paga el 01/12: 3.18 + 0.77 = 3.95 de compensatorio y 0.24 de mora', () => {
    const r = liquidarCreditoAFecha({
      partidas: [{ ref: '1', capital: '150', fechaInicio: '2026-11-05' }],
      tasa: tn36Diaria, tasaMora: tea12, fechaVencimiento: '2026-11-26', fechaPago: '2026-12-01',
    });
    expect(r.partidas[0].diasAlVencimiento).toBe(21);
    expect(r.interesAlVencimiento.toFixed(2)).toBe('3.18');
    expect(r.ajusteInteres.toFixed(2)).toBe('0.77');
    expect(r.interes.toFixed(2)).toBe('3.95');
    expect(r.diasMora).toBe(5);
    expect(r.mora.toFixed(2)).toBe('0.24');
    expect(r.totalALaFecha.toFixed(2)).toBe('154.19');
  });

  it('S/ 136 del 13/11, vence el 26/11 y paga el 01/12: 1.29 al vencimiento, 1.80 al pago, mora 0.68 o 0.28', () => {
    const caso = (tasaMora: ReturnType<typeof tasaDelPeriodo>) => liquidarCreditoAFecha({
      partidas: [{ ref: '1', capital: '136', fechaInicio: '2026-11-13' }],
      tasa: tea30, tasaMora, fechaVencimiento: '2026-11-26', fechaPago: '2026-12-01',
    });
    const r = caso(tn36Diaria);
    expect(r.interesAlVencimiento.toFixed(2)).toBe('1.29');
    expect(r.interes.toFixed(2)).toBe('1.80');
    expect(r.mora.toFixed(2)).toBe('0.68');
    const r15 = caso(tasaDelPeriodo({ tipo: 'NOMINAL', valor: '0.15', plazo: 360, capitalizacion: 1 }));
    expect(r15.mora.toFixed(2)).toBe('0.28');
    expect(r15.totalALaFecha.toFixed(2)).toBe('138.08');
  });

  it('S/ 120 al 30 % efectivo del 10/09 al 30/09 (1.76) y 6 días tarde al 15 % (0.28): 122.04', () => {
    const r = liquidarCreditoAFecha({
      partidas: [{ ref: '1', capital: '120', fechaInicio: '2026-09-10' }],
      tasa: tea30, tasaMora: tea15, fechaVencimiento: '2026-09-30', fechaPago: '2026-10-06',
    });
    expect(r.interesAlVencimiento.toFixed(2)).toBe('1.76');
    expect(r.mora.toFixed(2)).toBe('0.28');
  });
});

describe('Pago adelantado', () => {
  it('compra de hoy pagada hoy: no hay intereses', () => {
    const r = liquidarCreditoAFecha({
      partidas: [{ ref: '1', capital: '43', fechaInicio: '2026-12-01' }],
      tasa: tea30, tasaMora: tea15, fechaVencimiento: '2026-12-26', fechaPago: '2026-12-01',
    });
    expect(r.interes.toFixed(2)).toBe('0.00');
    expect(r.ajusteInteres.toFixed(2)).toBe('-0.79');
    expect(r.totalALaFecha.toFixed(2)).toBe('43.00');
  });

  it('una cuota pagada antes de vencer descuenta su valor actual', () => {
    const r = liquidarCreditoAFecha({
      partidas: [{ ref: '1', capital: '52.74', fechaInicio: '2026-10-30', interesPactado: '2.36' }],
      tasa: tea30, tasaMora: tea15, fechaVencimiento: '2026-10-30', fechaPago: '2026-10-26',
    });
    const vp = valorHoy({ vn: '55.10', tasa: tea30, td: 4 });
    expect(r.total.toFixed(2)).toBe(vp.neto.toFixed(2));
    expect(r.mora.toFixed(2)).toBe('0.00');
  });
});

describe('Compras en cuotas (meses de 30 días, como en clase)', () => {
  it('canasta S/ 120 al 36 % nominal diario, compra 01/12 y primer pago 26/12: P\' = 123.04 y R = 43.54', () => {
    const r = planDeCuotas({ p: '120', tasa: tn36Diaria, n: 3, fechaOperativa: '2026-12-01', fechaPago: '2026-12-26' });
    expect(r.g).toBe(25);
    expect(r.capitalCapitalizado.toFixed(2)).toBe('123.04');
    expect(r.filas[0].cuota.toFixed(2)).toBe('43.54');
  });

  it('caja S/ 105.50 al 30 %, compra 15/09 y primer pago 30/09: P\' = 106.66 y dos cuotas de 55.10', () => {
    const r = planDeCuotas({ p: '105.50', tasa: tea30, n: 2, fechaOperativa: '2026-09-15', fechaPago: '2026-09-30' });
    expect(r.capitalCapitalizado.toFixed(2)).toBe('106.66');
    expect(r.filas[0].cuota.toFixed(2)).toBe('55.10');
    expect(r.filas[0].interes.toFixed(2)).toBe('2.36');
    expect(r.filas[0].amortizacion.toFixed(2)).toBe('52.74');
  });

  it('batería S/ 530 al 30 %, compra 01/12 y primer pago 26/12: P\' = 539.74 y R = 187.93', () => {
    const r = planDeCuotas({ p: '530', tasa: tea30, n: 3, fechaOperativa: '2026-12-01', fechaPago: '2026-12-26' });
    expect(r.capitalCapitalizado.toFixed(2)).toBe('539.74');
    expect(r.filas[0].cuota.toFixed(2)).toBe('187.93');
  });

  it('cuota de 55.10 vencida el 30/10 y pagada el 01/12: 32 días, compensatorio 2.36 + 1.30 = 3.66 y mora 0.69', () => {
    const r = liquidarCreditoAFecha({
      partidas: [{ ref: '1', capital: '52.74', fechaInicio: '2026-10-30', interesPactado: '2.36' }],
      tasa: tea30, tasaMora: tea15, fechaVencimiento: '2026-10-30', fechaPago: '2026-12-01',
    });
    expect(r.diasMora).toBe(32);
    expect(r.ajusteInteres.toFixed(2)).toBe('1.30');
    expect(r.interes.toFixed(2)).toBe('3.66');
    expect(r.mora.toFixed(2)).toBe('0.69');
    expect(r.totalALaFecha.toFixed(2)).toBe('57.09');
  });
});

describe('Cancelación anticipada de un crédito en cuotas', () => {
  const plan = planDeCuotas({ p: '105.50', tasa: tea30, n: 2, fechaOperativa: '2026-09-15', fechaPago: '2026-09-30' });
  const cuotas = plan.filas.map((f, i) => ({
    ref: String(i + 1), numero: f.k, fechaVencimiento: f.vence, saldoInicial: f.saldoInicial,
    amortizacion: f.amortizacion, interes: f.interes, pagada: false,
  }));
  const base = { montoLista: '105.50', fechaCompra: '2026-09-15', fechaPrimerPago: '2026-09-30', cuotas, tasa: tea30 };

  it('el mismo día de la compra se paga solo el precio', () => {
    const r = cancelacionAnticipada({ ...base, fechaPago: '2026-09-15' });
    expect(r.enGracia).toBe(true);
    expect(r.total.toFixed(2)).toBe('105.50');
  });

  it('en el primer período paga el saldo más los días transcurridos, no las dos cuotas', () => {
    const r = cancelacionAnticipada({ ...base, fechaPago: '2026-10-15' });
    expect(r.desde).toBe('2026-09-30');
    expect(r.dias).toBe(15);
    expect(r.saldo.toFixed(2)).toBe('106.66');
    expect(r.total.lt(110.2)).toBe(true);
    expect(r.items.reduce((s, i) => s + Number(i.capital), 0).toFixed(2)).toBe('106.66');
  });

  it('la cuota vencida sin listado se cobra completa con su atraso y el resto se cancela por adelantado', () => {
    // Caso de Rosa (clase del 01/12): la cuota de 55.10 vence el 30/10; al 01/12 van 32 días (octubre tiene 31).
    const r = cancelacionAnticipada({ ...base, tasaMora: tea15, fechaPago: '2026-11-15' });
    expect(r.vencidas).toHaveLength(1);
    expect(r.vencidas[0].diasMora).toBe(16);
    expect(r.desde).toBe('2026-10-30');
    expect(r.saldo.toFixed(2)).toBe('53.92');
    const alVencer = cancelacionAnticipada({ ...base, tasaMora: tea15, fechaPago: '2026-10-30' });
    expect(alVencer.vencidas).toHaveLength(0);
    expect(alVencer.items).toHaveLength(2);
    expect(alVencer.saldo.toFixed(2)).toBe('106.66');
    expect(alVencer.interes.toFixed(2)).toBe('2.36');
    const tarde = cancelacionAnticipada({ ...base, tasaMora: tea15, fechaPago: '2026-12-01' });
    expect(tarde.vencidas.map((v) => [v.diasMora, v.interes.toFixed(2), v.mora.toFixed(2), v.totalALaFecha.toFixed(2)]))
      .toEqual([[32, '3.66', '0.69', '57.09'], [1, '1.23', '0.02', '55.17']]);
    expect(tarde.total.toFixed(2)).toBe('0.00');
  });
});
