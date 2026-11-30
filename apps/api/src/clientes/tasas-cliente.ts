import { Prisma } from '@prisma/client';
import { Tasa, tasaDelPeriodo, tasaDeUnDia } from '@vecinopay/finance';
import { aDecBd } from '../bd/conversiones';

interface ConTasaPactada {
  tipo_tasa: string;
  valor_tasa: Prisma.Decimal;
  plazo_tasa: number;
  capitalizacion: number | null;
}

/**
 * Tasa compensatoria del cliente como en el curso: la TEP pactada con sus días, o i' = TN/m con los días
 * de capitalización. Todo interés se calcula con (1 + TEP)^(días / días de la TEP).
 */
export function tasaCliente(c: ConTasaPactada): Tasa {
  return tasaDelPeriodo({
    tipo: c.tipo_tasa as 'EFECTIVA' | 'NOMINAL',
    valor: aDecBd(c.valor_tasa),
    plazo: c.plazo_tasa,
    capitalizacion: c.capitalizacion,
  });
}

/** La mora no guarda su plazo (decisión de Adrián): se usa su equivalente de un día, con n₁ = 1. */
export function tasaMoraCliente(c: { ted_mora: Prisma.Decimal }): Tasa {
  return tasaDeUnDia(aDecBd(c.ted_mora));
}
