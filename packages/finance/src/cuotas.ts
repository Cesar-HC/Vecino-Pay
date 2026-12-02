import { diasEntre, sumarMeses } from './calendario';
import { aDec, Dec, Entrada, red } from './decimal';
import { ErrorFinanciero } from './errores';
import { factorDeDias, Tasa, tasaDeDias } from './tasas';
import {
  validarDias,
  validarEntero,
  validarMontoPositivo,
} from './validaciones';

export type ConvencionCuotas = 'MES_30' | 'REAL_360';

/** 6.3j: P' = Red(P·(1 + TEP)^(g/p)), anualidad diferida con g días de gracia total. */
export function capitalCapitalizado(p: Entrada, tasa: Tasa, g: number): Dec {
  validarDias(g, 'Los días de gracia');
  return red(aDec(p).times(factorDeDias(tasa, g)));
}

/**
 * 6.3j: R = Red(P' / Σ (1 + TEP)^(−T_k/p)). Es el FRC por factores de descuento: si cada período
 * tuviera los mismos días que la TEP, la suma sería [1 − (1+i)^−n]/i y R = P'·i(1+i)^n/[(1+i)^n − 1].
 */
export function cuotaFrancesa(capital: Entrada, tasa: Tasa, dias: number[]) {
  if (dias.length === 0) {
    throw new ErrorFinanciero('CUOTAS_RANGO', 'El número de cuotas debe ser como mínimo 1.');
  }
  const sumaFactores = dias.reduce((s, T) => s.plus(new Dec(1).div(factorDeDias(tasa, T))), new Dec(0));
  return { cuota: red(aDec(capital).div(sumaFactores)), sumaFactores };
}

export interface FilaCronograma {
  k: number;
  vence: string;
  diasPeriodo: number;
  /** Días desde la fecha de pago del ciclo. */
  T: number;
  /** Días desde la compra: g + T. */
  t: number;
  saldoInicial: Dec;
  interes: Dec;
  amortizacion: Dec;
  cuota: Dec;
  saldoFinal: Dec;
}

/**
 * PlanDeCuotas (Figura 37, 6.3j): gracia con días reales, cuota francesa mensual de 30 días y fechas de calendario.
 * Cada cuota nueva usa 30 días financieros. REAL_360 conserva los contratos anteriores. La última cuota cierra el saldo.
 */
export function planDeCuotas(a: {
  p: Entrada;
  tasa: Tasa;
  n: number;
  fechaOperativa: string;
  fechaPago: string;
  diaPago?: number;
  /** Meses financieros de 30 días; REAL_360 reproduce contratos históricos. */
  convencion?: ConvencionCuotas;
}) {
  validarMontoPositivo(a.p, 'El monto de la compra');
  validarEntero(a.n, 'El número de cuotas');
  if (a.n < 1) {
    throw new ErrorFinanciero('CUOTAS_RANGO', 'El número de cuotas debe ser como mínimo 1.');
  }
  const g = diasEntre(a.fechaOperativa, a.fechaPago);
  if (g < 0) {
    throw new ErrorFinanciero(
      'FECHA_ORDEN',
      'La fecha de la compra no puede ser posterior a su fecha de pago.',
    );
  }
  const p = aDec(a.p);
  const capital = capitalCapitalizado(p, a.tasa, g);
  const vencimientos = Array.from({ length: a.n }, (_, i) => sumarMeses(a.fechaPago, i + 1, a.diaPago));
  const convencion = a.convencion ?? 'MES_30';
  const dias = vencimientos.map((f, i) => convencion === 'MES_30' ? 30 * (i + 1) : diasEntre(a.fechaPago, f));
  const { cuota: cuotaFija, sumaFactores } = cuotaFrancesa(capital, a.tasa, dias);

  const filas: FilaCronograma[] = [];
  let saldo = capital;
  let anterior = 0;
  for (let i = 0; i < a.n; i++) {
    const diasPeriodo = dias[i] - anterior;
    const interes = red(saldo.times(tasaDeDias(a.tasa, diasPeriodo)));
    const ultima = i === a.n - 1;
    const amortizacion = ultima ? saldo : cuotaFija.minus(interes);
    const cuota = ultima ? saldo.plus(interes) : cuotaFija;
    const saldoFinal = saldo.minus(amortizacion);
    if (!cuota.gt(0) || interes.isNegative() || amortizacion.isNegative() || saldoFinal.isNegative()) {
      throw new ErrorFinanciero(
        'MONTO',
        `El monto de la compra es demasiado pequeño para dividirlo en ${a.n} cuotas.`,
      );
    }
    filas.push({
      k: i + 1,
      vence: vencimientos[i],
      diasPeriodo,
      T: dias[i],
      t: g + dias[i],
      saldoInicial: saldo,
      interes,
      amortizacion,
      cuota,
      saldoFinal,
    });
    saldo = saldoFinal;
    anterior = dias[i];
  }

  const suma = (f: (x: FilaCronograma) => Dec) => filas.reduce((s, x) => s.plus(f(x)), new Dec(0));
  const totalCuotas = suma((x) => x.cuota);
  return {
    convencion,
    g,
    capitalCapitalizado: capital,
    interesGracia: capital.minus(p),
    cuotaFija,
    ultimaCuota: filas[filas.length - 1].cuota,
    sumaFactores,
    filas,
    totalInteresCuotas: suma((x) => x.interes),
    totalAmortizacion: suma((x) => x.amortizacion),
    totalCuotas,
    interesesTotales: totalCuotas.minus(p),
  };
}
