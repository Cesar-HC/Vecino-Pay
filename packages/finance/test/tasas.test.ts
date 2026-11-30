import {
  cuantizarTasa,
  cuotaFrancesa,
  Dec,
  factorDeDias,
  tasaDelPeriodo,
  tasaDeDias,
  tasaDeUnDia,
  tasaEfectivaDiaria,
  tea,
  teaDePactada,
  tem,
} from '../src';
import { fN } from './apoyo';

describe('Conversión de tasas con las fórmulas del curso (6.3c, 6.3d, 6.3f)', () => {
  const nominal = { tipo: 'NOMINAL', valor: '0.42', plazo: 360, capitalizacion: 30 } as const;

  it("TNA 42 % c.m.: i' = TN/m = 0.42/12 = 3.5 % por período de 30 días", () => {
    const t = tasaDelPeriodo(nominal);
    expect(fN(t.tep, 7)).toBe('0.0350000');
    expect(t.dias).toBe(30);
  });
  it('TNA 42 % c.m.: TEA = (1 + TN/m)^n − 1 con m = 12 y n = 12, 51.1068657 %', () => {
    expect(fN(teaDePactada(nominal).times(100), 7)).toBe('51.1068657');
  });
  it('TNA 42 % c.m.: TEM 3.5000000 %', () => {
    expect(fN(tem(tasaDelPeriodo(nominal)).times(100), 7)).toBe('3.5000000');
  });
  it('TNA 42 % con capitalización diaria: m = n = 360, TEA 52.1589010 % y tasa del período 0.0011667', () => {
    const t = tasaDelPeriodo({ tipo: 'NOMINAL', valor: '0.42', plazo: 360, capitalizacion: 1 });
    expect(fN(tea(t).times(100), 7)).toBe('52.1589010');
    expect(fN(t.tep, 7)).toBe('0.0011667');
  });
  it('nominal sin capitalización asume diaria (6.3c)', () => {
    const sinC = tasaDelPeriodo({ tipo: 'NOMINAL', valor: '0.42', plazo: 360 });
    expect(sinC.dias).toBe(1);
    expect(fN(sinC.tep, 15)).toBe(fN(tasaDelPeriodo({ ...nominal, capitalizacion: 1 }).tep, 15));
  });
  it('efectiva a efectiva: TEP₂ = (1 + TEP₁)^(n₂/n₁) − 1, TEA 35 % a 45 días = 3.8225571 %', () => {
    expect(fN(tasaDeDias({ tep: '0.35', dias: 360 }, 45).times(100), 7)).toBe('3.8225571');
  });
  it('valor futuro: S = C (1 + TEP)^(días/días TEP), 5 000 al 6 % TEA por 180 días = 5 147.82', () => {
    expect(fN(factorDeDias({ tep: '0.06', dias: 360 }, 180).times(5000), 2)).toBe('5147.82');
  });
  it('tasa de cada período con días reales (Tabla 18): 3.5000000 %, 3.6187530 % y 3.5000000 %', () => {
    const t = tasaDelPeriodo(nominal);
    expect([30, 31, 30].map((d) => fN(tasaDeDias(t, d).times(100), 7))).toEqual([
      '3.5000000',
      '3.6187530',
      '3.5000000',
    ]);
  });
  it('el equivalente de un día de 15 decimales (columna ted) da las mismas tasas', () => {
    const unDia = tasaDeUnDia(cuantizarTasa(tasaEfectivaDiaria(nominal)));
    expect(fN(tem(unDia).times(100), 7)).toBe('3.5000000');
    expect(fN(tasaEfectivaDiaria({ tipo: 'EFECTIVA', valor: '0.10', plazo: 360 }), 10)).toBe(
      '0.0002647855',
    );
  });
  it('con períodos iguales a los de la TEP, la cuota es el FRC del curso: R = C·i(1+i)^n / [(1+i)^n − 1]', () => {
    const i = new Dec('0.035');
    const frc = i.times(i.plus(1).pow(3)).div(i.plus(1).pow(3).minus(1)).times('261.07');
    const r = cuotaFrancesa('261.07', { tep: '0.035', dias: 30 }, [30, 60, 90]);
    expect(fN(frc, 2)).toBe('93.18');
    expect(r.cuota.toFixed(2)).toBe('93.18');
  });
});
