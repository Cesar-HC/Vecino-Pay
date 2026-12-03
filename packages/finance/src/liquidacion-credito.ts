import { diasEntre } from './calendario';
import { aDec, Dec, Entrada, red } from './decimal';
import { ErrorFinanciero } from './errores';
import { interesCompra } from './listado';
import { liquidarAFecha } from './pago';
import { factorDeDias, Tasa, tasaDeDias } from './tasas';

export interface PartidaCredito {
  ref: string;
  /** Compra: el precio a crédito. Cuota: su amortización. */
  capital: Entrada;
  /** Compra: su fecha operativa. Cuota: su fecha de vencimiento. */
  fechaInicio: string;
  /** Solo cuotas: el interés del cronograma. */
  interesPactado?: Entrada;
}

/**
 * Una partida del listado pagada en la fecha del pago (6.3h, 6.3i, Tabla 31).
 *
 * Compra a fin de mes: el compensatorio corre desde la compra hasta el pago efectivo,
 * I = Red(C·[(1 + TEP)^(d/p) − 1]) con d = pago − compra. Si paga antes del vencimiento son menos días;
 * si paga después, son más. La base de la mora es el capital C.
 *
 * Cuota: la obligación vencida es la cuota completa R = A + I_cronograma. Si paga después del vencimiento,
 * R sigue ganando compensatorio por los días de atraso, Red(R·[(1 + TEP)^(d/p) − 1]), y la mora se calcula
 * sobre R. Si paga antes, se le descuenta el interés de los días que adelanta: R − R/(1 + TEP)^(d/p).
 */
export function liquidarPartida(p: PartidaCredito, tasa: Tasa, fechaVencimiento: string, fechaPago: string) {
  const capital = aDec(p.capital);
  if (p.interesPactado === undefined) {
    const dias = diasEntre(p.fechaInicio, fechaPago);
    if (dias < 0) throw new ErrorFinanciero('FECHA_ORDEN', 'El pago no puede ser anterior al inicio de la compra.');
    const diasAlVencimiento = Math.max(diasEntre(p.fechaInicio, fechaVencimiento), 0);
    const interesAlVencimiento = interesCompra(capital, tasa, diasAlVencimiento);
    const interes = interesCompra(capital, tasa, dias);
    return {
      ref: p.ref, esCuota: false as const, fechaInicio: p.fechaInicio, capital,
      interesPactado: undefined, dias, diasAlVencimiento, diasAjuste: dias - diasAlVencimiento,
      interesAlVencimiento, ajusteInteres: interes.minus(interesAlVencimiento), interes,
      baseMora: capital, total: capital.plus(interes),
    };
  }
  const pactado = aDec(p.interesPactado);
  const cuota = capital.plus(pactado);
  const d = diasEntre(fechaVencimiento, fechaPago);
  let ajuste: Dec;
  if (d >= 0) ajuste = red(cuota.times(tasaDeDias(tasa, d)));
  else {
    // Pago adelantado: valor actual de la cuota; nunca descuenta más que su propio interés.
    const descuento = red(cuota.minus(cuota.div(factorDeDias(tasa, -d))));
    ajuste = Dec.min(descuento, pactado).negated();
  }
  const interes = pactado.plus(ajuste);
  return {
    ref: p.ref, esCuota: true as const, fechaInicio: p.fechaInicio, capital,
    interesPactado: pactado, dias: Math.max(d, 0), diasAlVencimiento: 0, diasAjuste: d,
    interesAlVencimiento: pactado, ajusteInteres: ajuste, interes,
    baseMora: cuota, total: capital.plus(interes),
  };
}

/**
 * Lo que cuesta pagar hoy un listado: capital, compensatorio al vencimiento, ajuste del compensatorio por
 * pagar antes o después y mora por los días posteriores al vencimiento. La mora se redondea una sola vez
 * sobre la suma de las bases (capital de las compras y cuotas completas).
 */
export function liquidarCreditoAFecha(a: {
  partidas: PartidaCredito[];
  tasa: Tasa;
  tasaMora: Tasa;
  fechaVencimiento: string;
  fechaPago: string;
}) {
  const partidas = a.partidas.map((p) => liquidarPartida(p, a.tasa, a.fechaVencimiento, a.fechaPago));
  const suma = (f: (p: (typeof partidas)[number]) => Dec) => partidas.reduce((s, p) => s.plus(f(p)), new Dec(0));
  const capital = suma((p) => p.capital);
  const interes = suma((p) => p.interes);
  const interesAlVencimiento = suma((p) => p.interesAlVencimiento);
  const baseMora = suma((p) => p.baseMora);
  const total = capital.plus(interes);
  return {
    partidas, capital, interes, interesAlVencimiento, ajusteInteres: interes.minus(interesAlVencimiento),
    baseMora, total,
    ...liquidarAFecha({
      total, capitalParaMora: baseMora, tasaMora: a.tasaMora,
      fechaPago: a.fechaVencimiento, fechaOperativaPago: a.fechaPago,
    }),
  };
}

/**
 * Deuda de un crédito en cuotas a una fecha F, para las cuotas que aún no están en un listado.
 * - Cuotas con vencimiento < F: se deben completas. Cada una es R = A + I del cronograma, más el compensatorio de
 *   R por los días de atraso y la mora sobre R (misma regla que en el listado), con días exactos del calendario.
 * - Cuotas con vencimiento ≥ F (cancelación hasta el vencimiento inclusive): se paga el saldo de capital al inicio del período en curso
 *   más el compensatorio de los días transcurridos, T = Red(S·(1 + TEP)^(e/p)). Durante la gracia, el saldo es el
 *   precio a crédito P y e corre desde la compra. Así quien adelanta paga solo los días que usó el crédito.
 */
export function cancelacionAnticipada(a: {
  montoLista: Entrada;
  fechaCompra: string;
  fechaPrimerPago: string;
  cuotas: {
    ref: string; numero: number; fechaVencimiento: string; saldoInicial: Entrada; amortizacion: Entrada;
    pagada: boolean; interes?: Entrada; listada?: boolean;
  }[];
  tasa: Tasa;
  tasaMora?: Tasa;
  fechaPago: string;
}) {
  if (diasEntre(a.fechaCompra, a.fechaPago) < 0) throw new ErrorFinanciero('FECHA_ORDEN', 'El pago no puede ser anterior a la compra.');
  const pendientes = [...a.cuotas].filter((q) => !q.pagada && !q.listada).sort((x, y) => x.numero - y.numero);
  // El día de vencimiento todavía admite la cancelación sin atraso.
  const exigibles = pendientes.filter((q) => diasEntre(q.fechaVencimiento, a.fechaPago) > 0);
  const futuras = pendientes.filter((q) => diasEntre(q.fechaVencimiento, a.fechaPago) <= 0);
  const vencidas = exigibles.map((q) => {
    const r = liquidarCreditoAFecha({
      partidas: [{ ref: q.ref, capital: q.amortizacion, fechaInicio: q.fechaVencimiento, interesPactado: q.interes ?? '0' }],
      tasa: a.tasa, tasaMora: a.tasaMora ?? { tep: '0', dias: 1 }, fechaVencimiento: q.fechaVencimiento, fechaPago: a.fechaPago,
    });
    return { ref: q.ref, numero: q.numero, fechaVencimiento: q.fechaVencimiento, ...r };
  });
  if (!futuras.length) {
    return { vencidas, desde: a.fechaPago, dias: 0, saldo: new Dec(0), interes: new Dec(0), total: new Dec(0), enGracia: false, items: [] };
  }
  const k = futuras[0];
  const anterior = a.cuotas.find((q) => q.numero === k.numero - 1);
  const inicioPeriodo = anterior ? anterior.fechaVencimiento : a.fechaPrimerPago;
  const enGracia = diasEntre(inicioPeriodo, a.fechaPago) < 0;
  const desde = enGracia ? a.fechaCompra : inicioPeriodo;
  const saldo = aDec(enGracia ? a.montoLista : k.saldoInicial);
  const dias = diasEntre(desde, a.fechaPago);
  const interes = interesCompra(saldo, a.tasa, dias);
  // El saldo se reparte entre las cuotas futuras según su amortización; el interés va en la primera.
  const totalAmort = futuras.reduce((s, q) => s.plus(aDec(q.amortizacion)), new Dec(0));
  let restante = saldo;
  const items = futuras.map((q, i) => {
    const ultima = i === futuras.length - 1;
    const parte = ultima ? restante : red(saldo.times(aDec(q.amortizacion)).div(totalAmort));
    restante = restante.minus(parte);
    return { ref: q.ref, numero: q.numero, capital: parte, interes: i === 0 ? interes : new Dec(0) };
  });
  return { vencidas, desde, dias, saldo, interes, total: saldo.plus(interes), enGracia, items };
}
