import { aSoles, aTasa } from '../comun/utilidades';
import { cliente, listado_item, listado_pago } from '@prisma/client';
import { liquidarCreditoAFecha } from '@vecinopay/finance';
import { Ambito } from '../bd/ambito-tienda';
import { aDecBd, deFechaBd } from '../bd/conversiones';
import { tasaCliente, tasaMoraCliente } from '../clientes/tasas-cliente';

export function calcularLiquidacionListado(l: listado_pago & { cliente: cliente }, items: listado_item[], fechaPago: string) {
  return liquidarCreditoAFecha({
    partidas: items.filter(i => i.tipo !== 'MORA').map(i => ({
      ref: String(i.id), capital: aDecBd(i.capital),
      fechaInicio: i.tipo === 'COMPRA' ? deFechaBd(i.fecha) : deFechaBd(l.fecha_pago),
      ...(i.tipo === 'CUOTA' ? { interesPactado: aDecBd(i.interes) } : {}),
    })),
    tasa: tasaCliente(l.cliente), tasaMora: tasaMoraCliente(l.cliente),
    fechaVencimiento: deFechaBd(l.fecha_pago), fechaPago,
  });
}

export async function liquidarListado(bd: Ambito, l: listado_pago & { cliente: cliente }, fechaPago: string) {
  const items = await bd.listado_item.findMany({ where: { listado_id: l.id }, orderBy: { orden: 'asc' } });
  return calcularLiquidacionListado(l, items, fechaPago);
}

export function desgloseLiquidacion(l: listado_pago & { cliente: cliente }, a: ReturnType<typeof calcularLiquidacionListado>, p: { fecha: string; hora: string; operativa: string }) {
  return {
      fechaReal: p.fecha,
      horaReal: p.hora,
      fechaOperativaPago: p.operativa,
      diasMora: a.diasMora,
      mora: aSoles(a.mora),
      totalALaFecha: aSoles(a.totalALaFecha),
      tasasAplicadas: {
        compensatoria: {
          tipo: l.cliente.tipo_tasa, valor: aTasa(l.cliente.valor_tasa, 9),
          plazo: l.cliente.plazo_tasa, capitalizacion: l.cliente.capitalizacion,
          tep: aTasa(tasaCliente(l.cliente).tep), dias: tasaCliente(l.cliente).dias,
        },
        moratoria: {
          tipo: l.cliente.tipo_tasa_mora, valor: aTasa(l.cliente.valor_tasa_mora, 9),
          tasaDiaria: aTasa(l.cliente.ted_mora),
        },
      },
      imputacion: { mora: aSoles(a.mora), interes: aSoles(a.interes), capital: aSoles(a.capital) },
      // Las cuatro líneas de la deuda: capital, compensatorio al vencimiento, compensatorio por pagar antes o después, mora.
      lineas: {
        fechaVencimiento: deFechaBd(l.fecha_pago),
        capital: aSoles(a.capital),
        interesAlVencimiento: aSoles(a.interesAlVencimiento),
        ajusteInteres: aSoles(a.ajusteInteres),
        baseMora: aSoles(a.baseMora),
        mora: aSoles(a.mora),
        total: aSoles(a.totalALaFecha),
      },
      detalleCompensatorio: a.partidas.map(i => ({
        esCuota: i.esCuota, interesCronograma: i.interesPactado === undefined ? undefined : aSoles(i.interesPactado),
        fechaInicio: i.fechaInicio, dias: i.dias, diasAlVencimiento: i.diasAlVencimiento, diasAjuste: i.diasAjuste,
        capital: aSoles(i.capital), baseMora: aSoles(i.baseMora), interesAlVencimiento: aSoles(i.interesAlVencimiento),
        ajusteInteres: aSoles(i.ajusteInteres), interes: aSoles(i.interes),
      })),
  };
}

export type DesgloseLiquidacion = ReturnType<typeof desgloseLiquidacion>;
