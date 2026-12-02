import { diasEntre } from './calendario';
import { aDec, Dec, Entrada } from './decimal';
import { ErrorFinanciero } from './errores';
import { interesCompra } from './listado';
import { liquidarAFecha } from './pago';
import { Tasa } from './tasas';

/** Compensatorio hasta el pago efectivo; mora sobre capital desde el vencimiento. */
export function liquidarCreditoAFecha(a: {
  partidas: { ref: string; capital: Entrada; fechaInicio: string; interesPactado?: Entrada }[];
  tasa: Tasa;
  tasaMora: Tasa;
  fechaVencimiento: string;
  fechaPago: string;
}) {
  const partidas = a.partidas.map(p => {
    const dias = diasEntre(p.fechaInicio, a.fechaPago);
    if (dias < 0 && p.interesPactado === undefined) {
      throw new ErrorFinanciero('FECHA_ORDEN', 'El pago no puede ser anterior al inicio de la compra.');
    }
    const capital = aDec(p.capital);
    // Cuotas: conserva el interés del cronograma y agrega el compensatorio del atraso.
    const interes = (p.interesPactado === undefined ? new Dec(0) : aDec(p.interesPactado))
      .plus(interesCompra(capital, a.tasa, Math.max(dias, 0)));
    return { ref: p.ref, interesPactado: p.interesPactado, esCuota: p.interesPactado !== undefined, fechaInicio: p.fechaInicio, dias: Math.max(dias, 0), capital, interes, total: capital.plus(interes) };
  });
  const capital = partidas.reduce((s, p) => s.plus(p.capital), new Dec(0));
  const interes = partidas.reduce((s, p) => s.plus(p.interes), new Dec(0));
  const total = capital.plus(interes);
  return { partidas, capital, interes, total, ...liquidarAFecha({
    total, capitalParaMora: capital, tasaMora: a.tasaMora,
    fechaPago: a.fechaVencimiento, fechaOperativaPago: a.fechaPago,
  }) };
}
