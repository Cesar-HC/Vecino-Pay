import { diasEntre, validarFecha } from './calendario';
import { aDec, Dec, Entrada, red } from './decimal';
import { ErrorFinanciero } from './errores';
import { Tasa, tasaDeDias } from './tasas';

/** 6.3h: I = Red(P·[(1 + TEP)^(d/p) − 1]), con d los días hasta la fecha de pago y p los días de la TEP. */
export function interesCompra(p: Entrada, tasa: Tasa, dias: number): Dec {
  return red(aDec(p).times(tasaDeDias(tasa, dias)));
}

export interface ItemListado {
  orden: number;
  tipo: 'COMPRA' | 'CUOTA';
  ref: string;
  fecha: string;
  dias: number;
  capital: Dec;
  interes: Dec;
  total: Dec;
}

/**
 * ListadoDePago (Figura 33, 6.3h). Ordena las compras por fecha operativa de forma estable,
 * redondea el interés compra por compra y agrega las cuotas que vencen en la fecha de pago,
 * ordenadas por ref para que el listado siempre se muestre igual (Tabla 31). Sus días son los
 * del período de la cuota.
 */
export function listadoDePago(a: {
  compras: { ref: string; fechaOperativa: string; capital: Entrada }[];
  cuotas?: { ref: string; capital: Entrada; interes: Entrada; dias: number }[];
  fechaPago: string;
  tasa: Tasa;
}) {
  validarFecha(a.fechaPago);
  const ordenadas = a.compras
    .map((c, i) => ({ c, i }))
    .sort((x, y) => diasEntre(y.c.fechaOperativa, x.c.fechaOperativa) || x.i - y.i)
    .map(({ c }) => c);

  const items: ItemListado[] = [];
  const agregar = (
    tipo: ItemListado['tipo'],
    ref: string,
    fecha: string,
    dias: number,
    capital: Dec,
    interes: Dec,
  ) =>
    items.push({
      orden: items.length + 1,
      tipo,
      ref,
      fecha,
      dias,
      capital,
      interes,
      total: capital.plus(interes),
    });

  for (const c of ordenadas) {
    const dias = diasEntre(c.fechaOperativa, a.fechaPago);
    if (dias < 0) {
      throw new ErrorFinanciero(
        'FECHA_ORDEN',
        'La fecha de la compra no puede ser posterior a su fecha de pago.',
      );
    }
    const capital = aDec(c.capital);
    agregar('COMPRA', c.ref, c.fechaOperativa, dias, capital, interesCompra(capital, a.tasa, dias));
  }
  const cuotas = [...(a.cuotas ?? [])].sort((x, y) => (x.ref < y.ref ? -1 : x.ref > y.ref ? 1 : 0));
  for (const q of cuotas) {
    agregar('CUOTA', q.ref, a.fechaPago, q.dias, aDec(q.capital), aDec(q.interes));
  }

  const totalCapital = items.reduce((s, i) => s.plus(i.capital), new Dec(0));
  const totalInteres = items.reduce((s, i) => s.plus(i.interes), new Dec(0));
  return { items, totalCapital, totalInteres, total: totalCapital.plus(totalInteres) };
}

export interface ItemMoraListado {
  orden: number;
  tipo: 'MORA';
  fecha: string;
  dias: number;
  capital: Dec;
  interes: Dec;
  mora: Dec;
  total: Dec;
}

/**
 * Ítem de mora (6.3i, T31): se agrega al final del listado cuando el cliente paga tarde.
 * Capital e interés en cero; el total es la mora. El corte no la conoce (Fig. 33): nace con el pago.
 */
export function itemMora(a: {
  ultimoOrden: number;
  fechaOperativaPago: string;
  diasMora: number;
  mora: Entrada;
}): ItemMoraListado {
  validarFecha(a.fechaOperativaPago);
  if (a.diasMora <= 0) {
    throw new ErrorFinanciero('ENTRADA_INVALIDA', 'Solo hay ítem de mora si el pago es posterior a la fecha de pago.');
  }
  const mora = red(a.mora);
  return {
    orden: a.ultimoOrden + 1,
    tipo: 'MORA',
    fecha: a.fechaOperativaPago,
    dias: a.diasMora,
    capital: new Dec(0),
    interes: new Dec(0),
    mora,
    total: mora,
  };
}
