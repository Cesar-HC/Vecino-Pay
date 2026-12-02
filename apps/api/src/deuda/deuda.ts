import { Body, Controller, Get, Inject, Injectable, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { cliente, compra, cuota } from '@prisma/client';
import {
  cancelacionAnticipada,
  creditoDisponible,
  Dec,
  diasEntre,
  ErrorFinanciero,
  fechaOperativaLocal,
  liquidarCreditoAFecha,
  Moneda,
  partesLima,
  registrarPago,
  sumarDias,
} from '@vecinopay/finance';
import { IsArray, IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { armarDetalle } from '../auditoria/detalle';
import { Ambito } from '../bd/ambito-tienda';
import { BdService } from '../bd/bd.service';
import { aDecBd, aFechaBd, deFechaBd, dePartesBd } from '../bd/conversiones';
import { comprasParaSu } from '../clientes/clientes';
import { calcularSu } from '../clientes/saldos';
import { tasaCliente, tasaMoraCliente } from '../clientes/tasas-cliente';
import { ErrorNegocio, noExiste } from '../comun/error-negocio';
import { aId, aSoles, aTasa, conSimbolo, ContextoDueno, Ctx, IsFecha, IsIdTexto, IsMonto, Opcional, ParseIdPipe, Roles } from '../comun/utilidades';
import { calcularLiquidacionListado, desgloseLiquidacion } from '../listados/liquidacion-listado';
import { estadoEfectivo } from '../listados/listados';
import { RELOJ, Reloj } from '../reloj/reloj';

export class DeudaFechaDto {
  @Opcional() @IsFecha() fecha?: string;
  @Opcional() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'La hora debe tener formato HH:MM.' }) hora?: string;
}

export class DeudaGeneralDto extends DeudaFechaDto {
  @Opcional() @IsIdTexto() clienteId?: string;
  @Opcional() @IsString() @MaxLength(120) texto?: string;
  @Opcional() @IsFecha() desde?: string;
  @Opcional() @IsFecha() hasta?: string;
  @Opcional() @IsIn(['INICIO', 'VENCIMIENTO', 'PAGO']) tipoFecha?: string;
  @Opcional() @IsIn(['EN_CURSO', 'VENCIDO', 'PAGADO']) estadoSeguimiento?: string;
  /** VENCIDO: solo lo que ya debió pagarse (exigible hoy). TODO: cancelar toda la deuda en esa fecha. */
  @Opcional() @IsIn(['VENCIDO', 'TODO']) alcance?: 'VENCIDO' | 'TODO';
}

/** Una obligación del cliente liquidada a la fecha: una compra o cuota de un listado, una compra sin listado o un crédito. */
export interface Obligacion {
  clienteId: bigint; compraId: bigint; tipo: 'LISTADO' | 'COMPRA' | 'CUOTA' | 'CREDITO'; referencia: string; ticket: string;
  vence: string; vencido: boolean; diasMora: number; capital: Dec; interes: Dec; mora: Dec;
}

/** Reparte un importe en partes proporcionales a los pesos; la última absorbe el redondeo. */
export function repartir(total: Dec, pesos: Dec[]): Dec[] {
  const suma = pesos.reduce((s, x) => s.plus(x), new Dec(0));
  if (suma.isZero()) return pesos.map((_, i) => (i === pesos.length - 1 ? total : new Dec(0)));
  let resto = total;
  return pesos.map((w, i) => {
    if (i === pesos.length - 1) return resto;
    const parte = total.times(w).div(suma).toDecimalPlaces(2, Dec.ROUND_HALF_UP);
    resto = resto.minus(parte);
    return parte;
  });
}

export class PagoAnticipadoDto {
  @Opcional() @IsFecha() fechaPago?: string;
  @Opcional() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'La hora debe tener formato HH:MM.' }) horaPago?: string;
  /** Compras a fin de mes que aún no tienen listado. */
  @IsOptional() @IsArray() @Matches(/^\d{1,18}$/, { each: true, message: 'Cada compra debe ser un id en texto.' }) compras?: string[];
  /** Compras en cuotas que se cancelan por completo. */
  @IsOptional() @IsArray() @Matches(/^\d{1,18}$/, { each: true, message: 'Cada crédito debe ser un id en texto.' }) creditos?: string[];
  @IsMonto() montoPagado: string;
  @IsIn(['Efectivo', 'Yape', 'Plin', 'Transferencia']) medioPago: string;
  @Opcional() @IsString() @MaxLength(30) numeroOperacion?: string;
}

type CompraConCuotas = compra & { cuota: (cuota & { listado_item: { id: bigint }[] })[] };

/** Fecha operativa en que el cliente hizo la compra (después de las 17:00 cuenta como del día siguiente). */
const fechaCompra = (c: compra) => {
  const p = dePartesBd(c.fecha_hora);
  return fechaOperativaLocal(p.fecha, p.hora);
};

function liquidarCompra(cl: cliente, c: compra, fechaPago: string) {
  return liquidarCreditoAFecha({
    partidas: [{ ref: String(c.id), capital: aDecBd(c.monto_lista), fechaInicio: fechaCompra(c) }],
    tasa: tasaCliente(cl), tasaMora: tasaMoraCliente(cl),
    fechaVencimiento: deFechaBd(c.fecha_pago), fechaPago,
  });
}

/**
 * Deuda de un crédito en cuotas a la fecha: las cuotas sin listado que ya vencieron (o vencen ese día) se deben completas
 * con su atraso, y las que vencen después se pueden cancelar por adelantado. Las cuotas que ya están en un listado sin
 * pagar se cobran con ese listado. motivoPago explica por qué no se puede cancelar por adelantado todavía.
 */
function liquidarCredito(cl: cliente, c: CompraConCuotas, fechaPago: string) {
  const listada = c.cuota.find((q) => q.estado === 'PENDIENTE' && q.listado_item.length > 0);
  try {
    const r = cancelacionAnticipada({
      montoLista: aDecBd(c.monto_lista),
      fechaCompra: fechaCompra(c),
      fechaPrimerPago: deFechaBd(c.fecha_pago),
      cuotas: c.cuota.map((q) => ({
        ref: String(q.id), numero: q.numero, fechaVencimiento: deFechaBd(q.fecha_vencimiento),
        saldoInicial: aDecBd(q.saldo_inicial), amortizacion: aDecBd(q.amortizacion), interes: aDecBd(q.interes),
        pagada: q.estado === 'PAGADA', listada: q.listado_item.length > 0,
      })),
      tasa: tasaCliente(cl), tasaMora: tasaMoraCliente(cl), fechaPago,
    });
    const motivoPago = listada ? `La cuota ${listada.numero} ya está en un listado: primero se paga ese listado.`
      : r.vencidas.length ? `La cuota ${r.vencidas[0].numero} ya venció: primero se cobra con su compensatorio y su mora.`
      : !r.items.length ? 'No quedan cuotas por vencer.' : null;
    return { r, motivoPago };
  } catch (e) {
    if (e instanceof ErrorFinanciero) return { r: null, motivoPago: e.message };
    throw e;
  }
}

async function leerDeuda(bd: Ambito, clienteId: bigint) {
  const cl = await bd.cliente.findFirst({ where: { id: clienteId } });
  if (!cl) throw noExiste('El cliente');
  const listados = await bd.listado_pago.findMany({
    where: { cliente_id: clienteId, estado: { not: 'PAGADO' } },
    orderBy: [{ fecha_pago: 'asc' }, { id: 'asc' }],
    include: { listado_item: { orderBy: { orden: 'asc' }, include: { compra: { select: { ticket: true } }, cuota: { select: { compra_id: true, compra: { select: { ticket: true } } } } } } },
  });
  const compras = await bd.compra.findMany({
    where: { cliente_id: clienteId, modalidad: 'FIN_MES', estado: 'PENDIENTE', listado_item: { none: {} } },
    orderBy: [{ fecha_hora: 'asc' }, { id: 'asc' }],
  });
  const creditos = (await bd.compra.findMany({
    where: { cliente_id: clienteId, modalidad: 'CUOTAS', estado: 'PENDIENTE' },
    orderBy: [{ fecha_hora: 'asc' }, { id: 'asc' }],
    include: { cuota: { orderBy: { numero: 'asc' }, include: { listado_item: { select: { id: true } } } } },
  })) as CompraConCuotas[];
  return { cl, listados, compras, creditos };
}

/** Todas las obligaciones pendientes de un cliente, liquidadas a la fecha operativa (sin pagar nada). */
function obligacionesCliente(d: Awaited<ReturnType<typeof leerDeuda>>, operativa: string): Obligacion[] {
  const { cl, listados, compras, creditos } = d;
  const filas: Obligacion[] = [];
  for (const l of listados) {
    if (operativa < deFechaBd(l.fecha_corte)) continue;
    const a = calcularLiquidacionListado({ ...l, cliente: cl }, l.listado_item, operativa);
    const items = l.listado_item.filter((i) => i.tipo !== 'MORA');
    const moras = repartir(a.mora, a.partidas.map((q) => q.baseMora));
    const vence = deFechaBd(l.fecha_pago);
    a.partidas.forEach((q, k) => {
      const it = items.find((i) => String(i.id) === q.ref)!;
      const compraId = it.compra_id ?? it.cuota!.compra_id;
      const ticket = it.compra?.ticket ?? it.cuota?.compra.ticket ?? '';
      filas.push({ clienteId: cl.id, compraId, tipo: 'LISTADO', referencia: `${l.numero}${q.esCuota ? ' · cuota' : ''}`, ticket,
        vence, vencido: vence < operativa, diasMora: a.diasMora, capital: q.capital, interes: q.interes, mora: moras[k] });
    });
  }
  for (const x of compras) {
    if (operativa < fechaCompra(x)) continue;
    const a = liquidarCompra(cl, x, operativa);
    const vence = deFechaBd(x.fecha_pago);
    filas.push({ clienteId: cl.id, compraId: x.id, tipo: 'COMPRA', referencia: 'Sin listado', ticket: x.ticket, vence,
      vencido: vence < operativa, diasMora: a.diasMora, capital: a.capital, interes: a.interes, mora: a.mora });
  }
  for (const x of creditos) {
    if (operativa < fechaCompra(x)) continue;
    const { r } = liquidarCredito(cl, x, operativa);
    if (!r) continue;
    // Las cuotas ya listadas están arriba, con su listado. Aquí: cuotas vencidas sin listado y el resto del crédito.
    for (const v of r.vencidas) {
      filas.push({ clienteId: cl.id, compraId: x.id, tipo: 'CUOTA', referencia: `Cuota ${v.numero} sin listado`, ticket: x.ticket,
        vence: v.fechaVencimiento, vencido: v.fechaVencimiento < operativa, diasMora: v.diasMora,
        capital: v.capital, interes: v.interes, mora: v.mora });
    }
    if (r.items.length) {
      const primera = x.cuota.find((q) => String(q.id) === r.items[0].ref)!;
      filas.push({ clienteId: cl.id, compraId: x.id, tipo: 'CREDITO', referencia: `Cancelación desde la cuota ${primera.numero}`, ticket: x.ticket,
        vence: deFechaBd(primera.fecha_vencimiento), vencido: false, diasMora: 0, capital: r.saldo, interes: r.interes, mora: new Dec(0) });
    }
  }
  return filas;
}

@Injectable()
export class DeudaService {
  constructor(
    private readonly bd: BdService,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  private momento(fecha?: string, hora?: string) {
    const actual = partesLima(this.reloj.ahora());
    const p = { fecha: fecha ?? actual.fecha, hora: hora === undefined ? actual.hora : `${hora}:00` };
    return { ...p, operativa: fechaOperativaLocal(p.fecha, p.hora) };
  }

  /**
   * Reporte de deuda a una fecha: lo que el cliente debe si paga ese día. Reúne los listados emitidos
   * (con compensatorio hasta el pago y mora desde su vencimiento), las compras a fin de mes aún sin listado
   * (compensatorio desde la compra hasta el pago) y la cancelación anticipada de cada crédito en cuotas.
   */
  async deuda(c: ContextoDueno, clienteId: bigint, d: DeudaFechaDto) {
    const m = this.momento(d.fecha, d.hora);
    const { cl, listados, compras, creditos } = await leerDeuda(this.bd.enTienda(c.tiendaId), clienteId);
    const errorFecha = (e: unknown) => {
      if (e instanceof ErrorFinanciero) throw new ErrorNegocio(400, 'FECHA_ORDEN', e.message);
      throw e;
    };
    const filasListados = listados.map((l) => {
      if (m.operativa < deFechaBd(l.fecha_corte)) {
        return { id: aId(l.id), numero: l.numero, fechaCorte: deFechaBd(l.fecha_corte), fechaVencimiento: deFechaBd(l.fecha_pago),
          estado: estadoEfectivo(l, m.operativa), liquidacion: null, motivo: 'La fecha es anterior al corte de este listado.' };
      }
      let a;
      try { a = calcularLiquidacionListado({ ...l, cliente: cl }, l.listado_item, m.operativa); } catch (e) { return errorFecha(e); }
      return {
        id: aId(l.id), numero: l.numero, fechaCorte: deFechaBd(l.fecha_corte), fechaVencimiento: deFechaBd(l.fecha_pago),
        estado: estadoEfectivo(l, m.operativa), liquidacion: desgloseLiquidacion({ ...l, cliente: cl }, a, m), motivo: null,
        _a: a,
      };
    });
    const filasCompras = compras.map((x) => {
      const inicio = fechaCompra(x);
      if (m.operativa < inicio) return null;
      const a = liquidarCompra(cl, x, m.operativa);
      const p = a.partidas[0];
      return {
        id: aId(x.id), ticket: x.ticket, fechaCompra: inicio, fechaVencimiento: deFechaBd(x.fecha_pago),
        capital: aSoles(a.capital), diasAlVencimiento: p.diasAlVencimiento, interesAlVencimiento: aSoles(p.interesAlVencimiento),
        dias: p.dias, interes: aSoles(a.interes), ajusteInteres: aSoles(a.ajusteInteres),
        diasMora: a.diasMora, mora: aSoles(a.mora), total: aSoles(a.totalALaFecha), _a: a,
      };
    }).filter((x): x is NonNullable<typeof x> => x !== null);
    const filasCreditos = creditos.map((x) => {
      const inicio = fechaCompra(x);
      if (m.operativa < inicio) return null;
      const pendientes = x.cuota.filter((q) => q.estado === 'PENDIENTE');
      const { motivoPago, r } = liquidarCredito(cl, x, m.operativa);
      const vencidas = r?.vencidas ?? [];
      return {
        id: aId(x.id), ticket: x.ticket, fechaCompra: inicio, numCuotas: x.num_cuotas, cuotasPendientes: pendientes.length,
        proximaCuota: pendientes[0] ? { numero: pendientes[0].numero, vence: deFechaBd(pendientes[0].fecha_vencimiento), monto: aSoles(pendientes[0].monto) } : null,
        sumaCuotasPendientes: aSoles(pendientes.reduce((s, q) => s.plus(aDecBd(q.monto)), new Dec(0))),
        cuotasVencidas: vencidas.map((v) => ({
          numero: v.numero, vence: v.fechaVencimiento, diasMora: v.diasMora, capital: aSoles(v.capital),
          interesAlVencimiento: aSoles(v.interesAlVencimiento), ajusteInteres: aSoles(v.ajusteInteres), interes: aSoles(v.interes),
          mora: aSoles(v.mora), total: aSoles(v.totalALaFecha),
        })),
        cancelacion: r && r.items.length ? { desde: r.desde, dias: r.dias, enGracia: r.enGracia, saldo: aSoles(r.saldo), interes: aSoles(r.interes), total: aSoles(r.total) } : null,
        cancelable: !motivoPago,
        motivo: motivoPago, _r: r,
      };
    }).filter((x): x is NonNullable<typeof x> => x !== null);

    let capital = new Dec(0), interes = new Dec(0), mora = new Dec(0);
    for (const l of filasListados) if ('_a' in l && l._a) { capital = capital.plus(l._a.capital); interes = interes.plus(l._a.interes); mora = mora.plus(l._a.mora); }
    for (const x of filasCompras) { capital = capital.plus(x._a.capital); interes = interes.plus(x._a.interes); mora = mora.plus(x._a.mora); }
    for (const x of filasCreditos) if (x._r) {
      for (const v of x._r.vencidas) { capital = capital.plus(v.capital); interes = interes.plus(v.interes); mora = mora.plus(v.mora); }
      capital = capital.plus(x._r.saldo); interes = interes.plus(x._r.interes);
    }
    const limpiar = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith('_')));
    return {
      cliente: { id: aId(cl.id), nombre: `${cl.nombres} ${cl.apellidos}`, dni: cl.dni, moneda: cl.moneda },
      fecha: m.fecha, hora: m.hora.slice(0, 5), fechaOperativa: m.operativa,
      tasas: {
        compensatoria: { tipo: cl.tipo_tasa, valor: aTasa(cl.valor_tasa, 9), plazo: cl.plazo_tasa, capitalizacion: cl.capitalizacion,
          tep: aTasa(tasaCliente(cl).tep), dias: tasaCliente(cl).dias },
        moratoria: { tipo: cl.tipo_tasa_mora, valor: aTasa(cl.valor_tasa_mora, 9), tasaDiaria: aTasa(cl.ted_mora) },
      },
      listados: filasListados.map(limpiar),
      compras: filasCompras.map(limpiar),
      creditos: filasCreditos.map(limpiar),
      totales: { capital: aSoles(capital), interes: aSoles(interes), mora: aSoles(mora), total: aSoles(capital.plus(interes).plus(mora)) },
    };
  }

  /**
   * Deuda de toda la tienda a una fecha: por cliente, por producto y en general, con capital, interés
   * compensatorio, interés moratorio y total. VENCIDO deja solo lo que ya debió pagarse (lo exigible hoy);
   * TODO suma además lo que vence después y la cancelación de los créditos en cuotas.
   */
  async deudaGeneral(c: ContextoDueno, d: DeudaGeneralDto) {
    if (d.desde && d.hasta && d.desde > d.hasta) throw new ErrorNegocio(400, 'FECHA_ORDEN', 'La fecha desde no puede ser posterior a hasta.');
    const m = this.momento(d.fecha, d.hora);
    const alcance = d.alcance ?? 'VENCIDO';
    const bd = this.bd.enTienda(c.tiendaId);
    const clientes = await bd.cliente.findMany({
      where: { id: d.clienteId ? BigInt(d.clienteId) : undefined, OR: [{ listado_pago: { some: { estado: { not: 'PAGADO' } } } }, { compra: { some: { estado: 'PENDIENTE' } } }] },
      orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }],
    });
    let obligaciones: Obligacion[] = [];
    for (const cl of clientes) obligaciones.push(...obligacionesCliente(await leerDeuda(bd, cl.id), m.operativa));
    // Exigible a la fecha: lo vencido y lo que vence ese mismo día.
    if (alcance === 'VENCIDO') obligaciones = obligaciones.filter((o) => o.vence <= m.operativa);
    const porId = new Map(clientes.map((x) => [x.id, x]));
    const detalles = await bd.compra_detalle.findMany({
      where: { compra_id: { in: [...new Set(obligaciones.map((o) => o.compraId))] } },
      include: { producto: true, compra: true }, orderBy: { id: 'asc' },
    });
    obligaciones = obligaciones.filter(o => {
      const cl = porId.get(o.clienteId)!;
      if (d.texto && !d.texto.trim().toLocaleLowerCase().split(/\s+/).every(termino =>
        [cl.nombres, cl.apellidos, cl.dni].some(valor => valor.toLocaleLowerCase().includes(termino)))) return false;
      if (d.estadoSeguimiento === 'PAGADO' || d.tipoFecha === 'PAGO') return false;
      if (d.estadoSeguimiento === 'VENCIDO' && !o.vencido) return false;
      const compra = detalles.find(x => x.compra_id === o.compraId)?.compra;
      const fecha = d.tipoFecha === 'INICIO' ? (compra ? fechaCompra(compra) : null) : o.vence;
      return !!fecha && (!d.desde || fecha >= d.desde) && (!d.hasta || fecha <= d.hasta);
    });

    type Suma = { capital: Dec; interes: Dec; mora: Dec; obligaciones: number };
    const nueva = (): Suma => ({ capital: new Dec(0), interes: new Dec(0), mora: new Dec(0), obligaciones: 0 });
    const sumar = (t: Suma, capital: Dec, interes: Dec, mora: Dec, contar = true) => {
      t.capital = t.capital.plus(capital); t.interes = t.interes.plus(interes); t.mora = t.mora.plus(mora);
      if (contar) t.obligaciones++;
    };
    const general = new Map<string, Suma & { clientes: Set<bigint> }>();
    const clientesT = new Map<bigint, Suma & { maxDiasMora: number }>();
    const productos = new Map<string, Suma & { codigo: string; nombre: string; moneda: string; compras: Set<bigint> }>();
    for (const o of obligaciones) {
      const cl = porId.get(o.clienteId)!;
      const g = general.get(cl.moneda) ?? { ...nueva(), clientes: new Set<bigint>() };
      sumar(g, o.capital, o.interes, o.mora); g.clientes.add(o.clienteId); general.set(cl.moneda, g);
      const t = clientesT.get(o.clienteId) ?? { ...nueva(), maxDiasMora: 0 };
      sumar(t, o.capital, o.interes, o.mora); t.maxDiasMora = Math.max(t.maxDiasMora, o.diasMora); clientesT.set(o.clienteId, t);
      // Por producto: la obligación se reparte según el subtotal de cada producto en la compra.
      const lineas = detalles.filter((x) => x.compra_id === o.compraId);
      const pesos = lineas.map((x) => aDecBd(x.subtotal));
      const [cs, is, ms] = [repartir(o.capital, pesos), repartir(o.interes, pesos), repartir(o.mora, pesos)];
      lineas.forEach((x, k) => {
        const clave = `${x.producto_id}-${cl.moneda}`;
        const pr = productos.get(clave) ?? { ...nueva(), codigo: x.producto.codigo, nombre: x.producto.nombre, moneda: cl.moneda, compras: new Set<bigint>() };
        sumar(pr, cs[k], is[k], ms[k], false); pr.compras.add(o.compraId); productos.set(clave, pr);
      });
    }
    const salida = (t: Suma) => ({
      capital: aSoles(t.capital), interes: aSoles(t.interes), mora: aSoles(t.mora),
      total: aSoles(t.capital.plus(t.interes).plus(t.mora)), obligaciones: t.obligaciones,
    });
    const porTotal = <T extends { total: string }>(a: T, b: T) => Number(b.total) - Number(a.total);
    return {
      fecha: m.fecha, hora: m.hora.slice(0, 5), fechaOperativa: m.operativa, alcance,
      general: [...general.entries()].map(([moneda, t]) => ({ moneda, clientes: t.clientes.size, ...salida(t) })),
      porCliente: [...clientesT.entries()].map(([id, t]) => {
        const cl = porId.get(id)!;
        return { clienteId: aId(id), cliente: `${cl.nombres} ${cl.apellidos}`, dni: cl.dni, moneda: cl.moneda, diasMora: t.maxDiasMora, ...salida(t) };
      }).sort(porTotal),
      porProducto: [...productos.values()].map((t) => ({
        codigo: t.codigo, nombre: t.nombre, moneda: t.moneda, compras: t.compras.size, ...salida(t),
      })).sort(porTotal),
      obligaciones: obligaciones.map((o) => {
        const cl = porId.get(o.clienteId)!;
        const lineas = detalles.filter(x => x.compra_id === o.compraId);
        return {
          fechaCompra: lineas.length ? fechaCompra(lineas[0].compra) : null,
          productos: lineas.map(x => x.producto.nombre),
          clienteId: aId(o.clienteId), cliente: `${cl.nombres} ${cl.apellidos}`, moneda: cl.moneda, tipo: o.tipo, referencia: o.referencia,
          ticket: o.ticket, compraId: aId(o.compraId), vence: o.vence, vencido: o.vencido, diasMora: o.diasMora,
          capital: aSoles(o.capital), interes: aSoles(o.interes), mora: aSoles(o.mora), total: aSoles(o.capital.plus(o.interes).plus(o.mora)),
        };
      }).sort((a, b) => (a.vence < b.vence ? -1 : a.vence > b.vence ? 1 : a.cliente.localeCompare(b.cliente))),
    };
  }

  /**
   * Pago anticipado: el cliente paga hoy compras a fin de mes que aún no se listan o cancela créditos en cuotas.
   * Paga solo los días que usó el crédito. Queda como un listado ya pagado (PA-AAAAMM-nnnnn) con su pago.
   */
  pagoAnticipado(c: ContextoDueno, clienteId: bigint, d: PagoAnticipadoDto) {
    const idsCompras = [...new Set(d.compras ?? [])].map(BigInt);
    const idsCreditos = [...new Set(d.creditos ?? [])].map(BigInt);
    if (!idsCompras.length && !idsCreditos.length) {
      throw new ErrorNegocio(400, 'SIN_PARTIDAS', 'Elige al menos una compra o un crédito para pagar por adelantado.');
    }
    return this.bd.transaccionEnTienda(c.tiendaId, async (t) => {
      await t.bloquearCliente(clienteId);
      const actual = t.ahora();
      const p = { fecha: d.fechaPago ?? actual.fecha, hora: d.horaPago === undefined ? actual.hora : `${d.horaPago}:00` };
      const operativa = fechaOperativaLocal(p.fecha, p.hora);
      const { cl, compras, creditos } = await leerDeuda(t.bd, clienteId);
      const elegidasCompras = idsCompras.map((id) => compras.find((x) => x.id === id) ?? null);
      const elegidosCreditos = idsCreditos.map((id) => creditos.find((x) => x.id === id) ?? null);
      if (elegidasCompras.includes(null) || elegidosCreditos.includes(null)) {
        throw new ErrorNegocio(409, 'PARTIDA_NO_DISPONIBLE', 'Alguna compra elegida ya está pagada, ya tiene listado o no es de este cliente.');
      }

      const items: { tipo: 'COMPRA' | 'CUOTA'; compraId: bigint | null; cuotaId: bigint | null; fecha: string; dias: number; capital: Dec; interes: Dec }[] = [];
      const detalle: object[] = [];
      for (const x of elegidasCompras as compra[]) {
        if (diasEntre(fechaCompra(x), operativa) < 0) throw new ErrorNegocio(400, 'FECHA_ORDEN', `El pago no puede ser anterior a la compra ${x.ticket}.`);
        if (operativa > deFechaBd(x.fecha_pago)) {
          throw new ErrorNegocio(409, 'COMPRA_VENCIDA', `La compra ${x.ticket} ya venció: se paga con su listado, con compensatorio y mora.`);
        }
        const a = liquidarCompra(cl, x, operativa);
        const q = a.partidas[0];
        items.push({ tipo: 'COMPRA', compraId: x.id, cuotaId: null, fecha: q.fechaInicio, dias: q.dias, capital: q.capital, interes: q.interes });
        detalle.push({ tipo: 'COMPRA', ticket: x.ticket, esCuota: false, fechaInicio: q.fechaInicio, fechaVencimiento: deFechaBd(x.fecha_pago),
          dias: q.dias, diasAlVencimiento: q.diasAlVencimiento, capital: aSoles(q.capital), interesAlVencimiento: aSoles(q.interesAlVencimiento),
          ajusteInteres: aSoles(q.ajusteInteres), interes: aSoles(q.interes) });
      }
      for (const x of elegidosCreditos as CompraConCuotas[]) {
        const { motivoPago, r } = liquidarCredito(cl, x, operativa);
        if (!r || motivoPago) throw new ErrorNegocio(409, 'CREDITO_NO_CANCELABLE', `${x.ticket}: ${motivoPago}`);
        for (const it of r.items) {
          const q = x.cuota.find((z) => String(z.id) === it.ref)!;
          items.push({ tipo: 'CUOTA', compraId: null, cuotaId: q.id, fecha: deFechaBd(q.fecha_vencimiento),
            dias: it.interes.gt(0) ? r.dias : 0, capital: it.capital, interes: it.interes });
        }
        detalle.push({ tipo: 'CANCELACION', ticket: x.ticket, esCuota: true, fechaInicio: r.desde, dias: r.dias, enGracia: r.enGracia,
          capital: aSoles(r.saldo), interes: aSoles(r.interes) });
      }

      const capital = items.reduce((s, i) => s.plus(i.capital), new Dec(0));
      const interes = items.reduce((s, i) => s.plus(i.interes), new Dec(0));
      const total = capital.plus(interes);
      const rp = registrarPago({
        total, interes, capital, capitalParaMora: capital, tasaMora: tasaMoraCliente(cl),
        fechaPago: operativa, fechaOperativaPago: operativa, montoPagado: d.montoPagado, moneda: cl.moneda as Moneda,
      });
      if (!rp.aceptado) {
        await t.auditar({ usuarioId: c.usuarioId, accion: 'RECHAZO', tabla: 'pago',
          detalle: `Pago anticipado de ${conSimbolo(cl.moneda, d.montoPagado)}. ${rp.mensaje}` });
        throw new ErrorNegocio(422, 'PAGO_NO_EXACTO', rp.mensaje, { totalALaFecha: aSoles(rp.totalALaFecha) });
      }

      const prefijo = `PA-${operativa.slice(0, 4)}${operativa.slice(5, 7)}-`;
      const ultimo = await t.bd.listado_pago.findFirst({ where: { numero: { startsWith: prefijo } }, orderBy: { numero: 'desc' }, select: { numero: true } });
      const numero = `${prefijo}${String(ultimo ? Number(ultimo.numero.slice(prefijo.length)) + 1 : 1).padStart(5, '0')}`;
      // El listado anticipado vence el mismo día del pago; su "corte" es el día anterior (fecha_pago > fecha_corte).
      const listado = await t.bd.listado_pago.create({
        data: {
          tienda_id: t.tiendaId, cliente_id: clienteId, numero,
          fecha_corte: aFechaBd(sumarDias(operativa, -1)), fecha_pago: aFechaBd(operativa),
          total_capital: capital.toFixed(2), total_interes: interes.toFixed(2), total_mora: '0.00', total: total.toFixed(2),
          estado: 'PAGADO', fecha_pago_real: aFechaBd(p.fecha), dias_mora: 0,
        },
      });
      await t.bd.listado_item.createMany({
        data: items.map((i, k) => ({
          listado_id: listado.id, compra_id: i.compraId, cuota_id: i.cuotaId, orden: k + 1, tipo: i.tipo,
          fecha: aFechaBd(i.fecha), dias: i.dias, capital: i.capital.toFixed(2), interes: i.interes.toFixed(2),
          mora: '0.00', total: i.capital.plus(i.interes).toFixed(2),
        })),
      });
      const pago = await t.bd.pago.create({
        data: {
          listado_id: listado.id, fecha: aFechaBd(p.fecha), monto: total.toFixed(2), medio_pago: d.medioPago,
          numero_operacion: d.numeroOperacion ?? null, mora_aplicada: '0.00', interes_aplicado: interes.toFixed(2), capital_aplicado: capital.toFixed(2),
        },
      });
      await t.guardarCalculoPago(pago.id, {
        version: 1, moneda: cl.moneda, anticipado: true,
        desglose: {
          fechaReal: p.fecha, horaReal: p.hora, fechaOperativaPago: operativa, diasMora: 0, mora: '0.00', totalALaFecha: aSoles(total),
          tasasAplicadas: {
            compensatoria: { tipo: cl.tipo_tasa, valor: aTasa(cl.valor_tasa, 9), plazo: cl.plazo_tasa, capitalizacion: cl.capitalizacion,
              tep: aTasa(tasaCliente(cl).tep), dias: tasaCliente(cl).dias },
            moratoria: { tipo: cl.tipo_tasa_mora, valor: aTasa(cl.valor_tasa_mora, 9), tasaDiaria: aTasa(cl.ted_mora) },
          },
          imputacion: { mora: '0.00', interes: aSoles(interes), capital: aSoles(capital) },
          detalleCompensatorio: detalle,
        },
      });

      if (idsCompras.length) await t.bd.compra.updateMany({ where: { id: { in: idsCompras } }, data: { estado: 'PAGADA' } });
      if (idsCreditos.length) {
        await t.bd.cuota.updateMany({ where: { compra_id: { in: idsCreditos }, estado: 'PENDIENTE' }, data: { estado: 'PAGADA' } });
        await t.bd.compra.updateMany({ where: { id: { in: idsCreditos } }, data: { estado: 'PAGADA' } });
      }
      await t.auditar({
        usuarioId: c.usuarioId, accion: 'ALTA', tabla: 'pago', registroId: pago.id,
        detalle: armarDetalle(`Pago anticipado de ${conSimbolo(cl.moneda, total)} (${numero}) por ${d.medioPago}.`, {
          hora: p.hora, fecha: p.fecha, fechaOperativa: operativa,
        }),
      });
      const su = calcularSu(await comprasParaSu(t.bd, clienteId));
      return {
        pago: { id: aId(pago.id), fecha: p.fecha, hora: p.hora, monto: aSoles(total), medioPago: d.medioPago, numeroOperacion: d.numeroOperacion ?? null },
        listado: { id: aId(listado.id), numero },
        imputacion: { mora: '0.00', interes: aSoles(interes), capital: aSoles(capital) },
        disponible: aSoles(creditoDisponible(aDecBd(cl.limite_credito), su)),
      };
    });
  }
}

@ApiTags('deuda')
@ApiBearerAuth()
@Roles('DUENO')
@Controller('clientes')
export class DeudaController {
  constructor(private readonly s: DeudaService) {}

  /** Cuánto debe el cliente si paga en la fecha y hora indicadas (por defecto, ahora). */
  @Get(':id/deuda')
  deuda(@Ctx() c: ContextoDueno, @Param('id', ParseIdPipe) id: bigint, @Query() d: DeudaFechaDto) {
    return this.s.deuda(c, id, d);
  }

  @Post(':id/pago-anticipado')
  pagoAnticipado(@Ctx() c: ContextoDueno, @Param('id', ParseIdPipe) id: bigint, @Body() d: PagoAnticipadoDto) {
    return this.s.pagoAnticipado(c, id, d);
  }
}

@ApiTags('deuda')
@ApiBearerAuth()
@Roles('DUENO')
@Controller('deuda')
export class DeudaTiendaController {
  constructor(private readonly s: DeudaService) {}

  /** Deuda de la tienda a una fecha, por cliente, por producto y en general. */
  @Get()
  general(@Ctx() c: ContextoDueno, @Query() d: DeudaGeneralDto) {
    return this.s.deudaGeneral(c, d);
  }
}
