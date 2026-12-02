import { diasEntre } from './calendario';
import { aDec, Dec, Entrada, red, soles } from './decimal';
import { ErrorFinanciero } from './errores';
import { Tasa, tasaDeDias } from './tasas';
import { validarTasaEfectiva } from './validaciones';

export type Moneda = 'PEN' | 'USD';

export function simboloMoneda(moneda: Moneda = 'PEN'): string {
  return moneda === 'USD' ? 'US$' : 'S/';
}

/** 6.3i: Im = Red(T·[(1 + TEPm)^(dm/pm) − 1]) si el pago es tardío; Tr = T + Im. */
export function liquidarAFecha(a: {
  total: Entrada;
  /** Si se indica, la mora se aplica a este capital, sin capitalizar intereses. */
  capitalParaMora?: Entrada;
  tasaMora: Tasa;
  fechaPago: string;
  fechaOperativaPago: string;
}) {
  validarTasaEfectiva(a.tasaMora);
  const total = aDec(a.total);
  const diasMora = Math.max(diasEntre(a.fechaPago, a.fechaOperativaPago), 0);
  const baseMora = a.capitalParaMora === undefined ? total : aDec(a.capitalParaMora);
  const mora = diasMora > 0 ? red(baseMora.times(tasaDeDias(a.tasaMora, diasMora))) : new Dec(0);
  return { diasMora, mora, totalALaFecha: total.plus(mora) };
}

/**
 * RegistrarPago (Figura 35). Solo acepta el total exacto a la fecha: rechaza el pago parcial y
 * también el mayor. Imputa en el orden de prelación: mora, interés compensatorio y capital.
 */
export function registrarPago(a: {
  total: Entrada;
  capitalParaMora?: Entrada;
  interes: Entrada;
  capital: Entrada;
  tasaMora: Tasa;
  fechaPago: string;
  fechaOperativaPago: string;
  montoPagado: Entrada;
  moneda?: Moneda;
}) {
  if (!aDec(a.total).eq(aDec(a.interes).plus(aDec(a.capital)))) {
    throw new ErrorFinanciero(
      'MONTO',
      'El total debe ser igual al interés más el capital, para que el pago se impute completo.',
    );
  }
  const { diasMora, mora, totalALaFecha } = liquidarAFecha(a);
  if (!aDec(a.montoPagado).eq(totalALaFecha)) {
    return {
      aceptado: false as const,
      diasMora,
      mora,
      totalALaFecha,
      mensaje: `Pago rechazado: debe pagar el total de ${simboloMoneda(a.moneda)} ${soles(totalALaFecha)}. No se aceptan pagos parciales ni mayores.`,
    };
  }
  return {
    aceptado: true as const,
    diasMora,
    mora,
    totalALaFecha,
    imputacion: { mora, interes: aDec(a.interes), capital: aDec(a.capital) },
  };
}
