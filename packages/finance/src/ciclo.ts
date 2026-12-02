import { sumarMeses, validarFecha } from './calendario';
import { validarDiasCiclo } from './validaciones';

export interface Ciclo {
  fechaCorte: string;
  fechaPago: string;
}

/**
 * AsignarCiclo (Figura 31, Tabla 13). Trabaja con la fecha operativa, que ya aplica la hora de corte.
 * Día operativo <= corte: corte del mismo mes; si no, del mes siguiente.
 * Pago > corte: día de pago del mes del corte; si no, del mes siguiente.
 */
export function asignarCiclo(a: {
  fechaOperativa: string;
  diaCorte: number;
  diaPago: number;
}): Ciclo {
  validarDiasCiclo(a.diaCorte, a.diaPago);
  validarFecha(a.fechaOperativa);
  const mes = a.fechaOperativa.slice(0, 7);
  const base = `${mes}-01`;
  const corteDelMes = sumarMeses(base, 0, a.diaCorte);
  const fechaCorte = a.fechaOperativa <= corteDelMes ? corteDelMes : sumarMeses(base, 1, a.diaCorte);
  const baseCorte = `${fechaCorte.slice(0, 7)}-01`;
  const pagoDelMesDeCorte = sumarMeses(baseCorte, 0, a.diaPago);
  const fechaPago = pagoDelMesDeCorte > fechaCorte ? pagoDelMesDeCorte : sumarMeses(baseCorte, 1, a.diaPago);
  return { fechaCorte, fechaPago };
}
