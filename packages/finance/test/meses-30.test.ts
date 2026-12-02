import { planDeCuotas } from '../src';

const datos = { p: '105.50', tasa: { tep: '0.30', dias: 360 }, n: 2, fechaOperativa: '2026-09-13', fechaPago: '2026-09-28' };

it('conserva el día 30 en marzo después del ajuste de febrero', () => {
  const p = planDeCuotas({ ...datos, n: 3, fechaOperativa: '2027-02-10', fechaPago: '2027-02-28', diaPago: 30 });
  expect(p.filas.map(f => f.vence)).toEqual(['2027-03-30', '2027-04-30', '2027-05-30']);
  expect(p.filas.map(f => f.diasPeriodo)).toEqual([30, 30, 30]);
});

it('usa meses de 30 días con gracia real: cuota 55.10 y cierre del último céntimo', () => {
  const p = planDeCuotas(datos);
  expect(p.convencion).toBe('MES_30');
  expect(p.g).toBe(15);
  expect(p.capitalCapitalizado.toFixed(2)).toBe('106.66');
  expect(p.cuotaFija.toFixed(2)).toBe('55.10');
  expect(p.filas.map(f => f.diasPeriodo)).toEqual([30, 30]);
  expect(p.filas.map(f => f.T)).toEqual([30, 60]);
  expect(p.filas.map(f => f.t)).toEqual([45, 75]);
  expect(p.filas.map(f => f.vence)).toEqual(['2026-10-28', '2026-11-28']);
  expect(p.ultimaCuota.toFixed(2)).toBe('55.11');
  expect(p.filas[1].saldoFinal.toFixed(2)).toBe('0.00');
  expect(p.totalAmortizacion.toFixed(2)).toBe('106.66');
  expect(p.filas.map(f => f.cuota.toFixed(2))).toEqual(['55.10', '55.11']);
  expect(p.filas[1].interes.toFixed(2)).toBe('1.19');
  expect(p.totalCuotas.toFixed(2)).toBe('110.21');
});

it('conserva la convención anterior cuando se solicita para un contrato histórico', () => {
  const p = planDeCuotas({ ...datos, convencion: 'REAL_360' });
  expect(p.cuotaFija.toFixed(2)).toBe('55.12');
  expect(p.filas.map(f => f.diasPeriodo)).toEqual([30, 31]);
  expect(p.ultimaCuota.toFixed(2)).toBe('55.13');
});

it('un año de cuotas contiene 360 días financieros aunque las fechas crucen febrero bisiesto', () => {
  const p = planDeCuotas({ ...datos, n: 12, fechaOperativa: '2027-12-01', fechaPago: '2027-12-28' });
  expect(p.filas.every(f => f.diasPeriodo === 30)).toBe(true);
  expect(p.filas[11].T).toBe(360);
  expect(p.filas[1].vence).toBe('2028-02-28');
  expect(p.filas[11].saldoFinal.toFixed(2)).toBe('0.00');
});
