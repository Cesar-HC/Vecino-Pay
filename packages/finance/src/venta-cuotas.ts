import { asignarCiclo } from './ciclo';
import { planDeCuotas } from './cuotas';
import { Entrada } from './decimal';
import { Tasa } from './tasas';
import { validarNumeroCuotas, validarPrecios } from './validaciones';

/** Principal, rama CUOTAS (Figura 23): lo que el simulador de D04 muestra antes de confirmar. */
export function simularVentaEnCuotas(a: {
  p: Entrada;
  pContado: Entrada;
  tasa: Tasa;
  n: number;
  maxMeses: number;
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
  return { ciclo, plan };
}
