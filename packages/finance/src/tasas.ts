import { aDec, Dec, Entrada } from './decimal';
import { TasaPactada, validarDias, validarTasa, validarTasaEfectiva } from './validaciones';

/**
 * Tasa efectiva de un período y el número de días de ese período, como se trabaja en el curso:
 * toda operación se resuelve con S = C · (1 + TEP)^(N.° días a trasladar / N.° días de la TEP).
 */
export interface Tasa {
  tep: Entrada;
  dias: number;
}

/**
 * 6.3c-d. Lleva la tasa pactada a su tasa efectiva de período, sin pasar por una tasa diaria.
 * Efectiva: la TEP de p días tal como se pactó.
 * Nominal: i' = TN / m, que es la tasa efectiva del período de capitalización (c días), con m = p / c.
 * Así (1 + i')^n con n = días / c es exactamente TEP = (1 + TN/m)^n − 1.
 */
export function tasaDelPeriodo(t: TasaPactada): { tep: Dec; dias: number } {
  validarTasa(t);
  const valor = aDec(t.valor);
  if (t.tipo === 'EFECTIVA') return { tep: valor, dias: t.plazo };
  const c = t.capitalizacion ?? 1;
  const m = new Dec(t.plazo).div(c);
  return { tep: valor.div(m), dias: c };
}

/** Factor (1 + TEP)^(N.° días a trasladar / N.° días de la TEP). */
export function factorDeDias(t: Tasa, n: number): Dec {
  validarDias(n, 'El número de días');
  validarTasaEfectiva(t);
  return aDec(t.tep).plus(1).pow(new Dec(n).div(t.dias));
}

/** 6.3d. Tasa efectiva equivalente de n días: TEP₂ = (1 + TEP₁)^(n₂/n₁) − 1. También es i_k de la Tabla 9. */
export function tasaDeDias(t: Tasa, n: number): Dec {
  return factorDeDias(t, n).minus(1);
}

/** TEM de referencia: 30 días. */
export function tem(t: Tasa): Dec {
  return tasaDeDias(t, 30);
}

/** TEA de referencia: 360 días. */
export function tea(t: Tasa): Dec {
  return tasaDeDias(t, 360);
}

/** Tasa del cliente expresada como TEA, para mostrar y para guardar. */
export function teaDePactada(t: TasaPactada): Dec {
  return tea(tasaDelPeriodo(t));
}

/**
 * Equivalente de un día (TEP₂ con n₂ = 1). La API ya no calcula con ella: solo se guarda en la columna
 * `ted` de la BD, que el modelo de 11 tablas conserva, y sirve para la mora, cuyo plazo no se guarda.
 */
export function tasaEfectivaDiaria(t: TasaPactada): Dec {
  return tasaDeDias(tasaDelPeriodo(t), 1);
}

/** Una tasa guardada como su equivalente de un día. */
export function tasaDeUnDia(tep: Entrada): Tasa {
  return { tep, dias: 1 };
}

/** Cuantiza una tasa para guardarla: DECIMAL(18,15) por defecto; la TCEA usa 10 decimales (Tabla 27). */
export function cuantizarTasa(x: Entrada, decimales = 15): Dec {
  return aDec(x).toDecimalPlaces(decimales, Dec.ROUND_HALF_UP);
}
