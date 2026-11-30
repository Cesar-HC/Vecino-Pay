import { cuantizarTasa, Dec, Tasa, tasaDelPeriodo, tasaDeDias, tasaDeUnDia } from '../src';

const delCurso = {
  tasaLuis: tasaDelPeriodo({ tipo: 'EFECTIVA', valor: '0.45', plazo: 360 }) as Tasa,
  moraLuis: tasaDelPeriodo({ tipo: 'EFECTIVA', valor: '0.10', plazo: 360 }) as Tasa,
  tasaMaria: tasaDelPeriodo({ tipo: 'NOMINAL', valor: '0.42', plazo: 360, capitalizacion: 30 }) as Tasa,
  moraMaria: tasaDelPeriodo({ tipo: 'EFECTIVA', valor: '0.12', plazo: 360 }) as Tasa,
};

const deUnDia = (t: Tasa) => tasaDeUnDia(cuantizarTasa(tasaDeDias(t, 1)));

/**
 * Toda cifra se prueba con la tasa del período, como en el curso (TEP y sus días, o i' = TN/m y c días),
 * y con su equivalente de un día de 15 decimales, que es como la BD guarda la mora (DECIMAL(18,15)).
 */
export const VARIANTES_TASA: [string, typeof delCurso][] = [
  ['la tasa del período (curso)', delCurso],
  [
    'el equivalente de un día guardado en la BD',
    {
      tasaLuis: deUnDia(delCurso.tasaLuis),
      moraLuis: deUnDia(delCurso.moraLuis),
      tasaMaria: deUnDia(delCurso.tasaMaria),
      moraMaria: deUnDia(delCurso.moraMaria),
    },
  ],
];

/**
 * Importe a 2 decimales para comparar con el informe, sin tolerancia.
 * Falla si el valor no viene redondeado, para detectar que falte Red en un hito.
 */
export const f2 = (x: Dec) => {
  if (x.decimalPlaces() > 2) throw new Error(`Importe sin redondear: ${x.toString()}`);
  return x.toFixed(2);
};

/** Tasa o valor intermedio con los decimales que imprime el informe; aquí sí se redondea. */
export const fN = (x: Dec, decimales: number) => x.toFixed(decimales);
