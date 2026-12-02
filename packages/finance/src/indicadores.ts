import { asignarCiclo } from './ciclo';
import { planDeCuotas } from './cuotas';
import { aDec, Dec, Entrada, red } from './decimal';
import { ErrorFinanciero } from './errores';
import { factorDeDias, Tasa, tasaDeUnDia, tea } from './tasas';
import { validarNumeroCuotas, validarPrecios } from './validaciones';

export interface Flujo {
  monto: Entrada;
  t: number;
}

const TOLERANCIA = new Dec('0.000001');
const MAX_ITERACIONES = 200;
const SIN_RAIZ =
  'No se puede calcular la TIR: no hay una tasa diaria entre 0 % y 1 % que iguale las cuotas con el monto.';

function valorActual(flujos: Flujo[], r: Dec): Dec {
  const base = r.plus(1);
  return flujos.reduce((s, f) => s.plus(aDec(f.monto).div(base.pow(f.t))), new Dec(0));
}

/** TirDiaria (Figura 39, 6.3k): bisección en [0, 0.01] hasta que |VA − P| < 0.000001. */
export function tirDiaria(p: Entrada, flujos: Flujo[]): Dec {
  const monto = aDec(p);
  let bajo = new Dec(0);
  let alto = new Dec('0.01');
  if (valorActual(flujos, bajo).lt(monto) || valorActual(flujos, alto).gt(monto)) {
    throw new ErrorFinanciero('TIR_SIN_RAIZ', SIN_RAIZ);
  }
  for (let i = 0; i < MAX_ITERACIONES; i++) {
    const r = bajo.plus(alto).div(2);
    const va = valorActual(flujos, r);
    if (va.minus(monto).abs().lt(TOLERANCIA)) return r;
    if (va.gt(monto)) bajo = r;
    else alto = r;
  }
  throw new ErrorFinanciero('TIR_SIN_RAIZ', SIN_RAIZ);
}

/**
 * IndicadoresVenta (Figura 41, 6.3k). La TIR, la TCEA y el VAN parten del precio contado, que es lo que el
 * cliente recibe en realidad: la TCEA iguala las cuotas con el monto efectivamente recibido (Res. SBS
 * N.° 3274-2017, art. 13.1), así que el sobreprecio de lista cuenta como costo del crédito. `p` (lista) se
 * conserva en la firma para validar que lista >= contado en el simulador.
 * El VAN acumula sin redondear y aplica Red al final; los valores actuales redondeados solo se muestran.
 */
export function indicadoresVenta(a: {
  p: Entrada;
  pContado: Entrada;
  flujos: Flujo[];
  cok: Entrada;
}) {
  const tir = tirDiaria(a.pContado, a.flujos);
  // El COK es una TEA: cada cuota se descuenta con (1 + COK)^(t_k/360).
  const cok: Tasa = { tep: a.cok, dias: 360 };
  const sinRedondear = a.flujos.map((f) => aDec(f.monto).div(factorDeDias(cok, f.t)));
  const suma = sinRedondear.reduce((s, x) => s.plus(x), new Dec(0));
  return {
    tirDiaria: tir,
    tcea: tea(tasaDeUnDia(tir)),
    valoresActuales: sinRedondear.map((x) => red(x)),
    sumaVa: red(suma),
    van: red(suma.minus(aDec(a.pContado))),
  };
}

/** Principal, rama CUOTAS (Figura 23): lo que el simulador de D04 muestra antes de confirmar. */
export function simularVentaEnCuotas(a: {
  p: Entrada;
  pContado: Entrada;
  tasa: Tasa;
  n: number;
  maxMeses: number;
  cok: Entrada;
  fechaOperativa: string;
  diaCorte: number;
  diaPago: number;
  convencion?: import('./cuotas').ConvencionCuotas;
}) {
  validarNumeroCuotas(a.n, a.maxMeses);
  validarPrecios(a.pContado, a.p);
  const ciclo = asignarCiclo(a);
  const plan = planDeCuotas({
    p: a.p,
    tasa: a.tasa,
    n: a.n,
    fechaOperativa: a.fechaOperativa,
    fechaPago: ciclo.fechaPago,
    diaPago: a.diaPago,
    convencion: a.convencion,
  });
  const indicadores = indicadoresVenta({
    p: a.p,
    pContado: a.pContado,
    cok: a.cok,
    flujos: plan.filas.map((f) => ({ monto: f.cuota, t: f.t })),
  });
  return { ciclo, plan, indicadores };
}
