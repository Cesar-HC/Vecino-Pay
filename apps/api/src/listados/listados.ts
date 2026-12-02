import { calcularLiquidacionListado, liquidarListado, desgloseLiquidacion, DesgloseLiquidacion } from './liquidacion-listado';
import { Body, Controller, Get, Inject, Injectable, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { cliente, listado_pago, Prisma } from '@prisma/client';
import {
  creditoDisponible,
  diasEntre,
  fechaOperativaLocal,
  HORA_CORTE,
  itemMora,
  Moneda,
  partesLima,
  registrarPago,
  sumarDias,
  valorHoy,
} from '@vecinopay/finance';
import { tasaCliente, tasaMoraCliente } from '../clientes/tasas-cliente';
import { IsIn, IsString, MaxLength, Matches } from 'class-validator';
import { armarDetalle } from '../auditoria/detalle';
import { Ambito } from '../bd/ambito-tienda';
import { BdService } from '../bd/bd.service';
import { aDecBd, aFechaBd, deFechaBd, dePartesBd } from '../bd/conversiones';
import { restriccionUnica } from '../bd/errores-bd';
import { comprasParaSu } from '../clientes/clientes';
import { calcularSu, CompraParaSu } from '../clientes/saldos';
import { ErrorNegocio, noExiste } from '../comun/error-negocio';
import { aId, aSoles, aTasa, conSimbolo, ContextoDueno, Ctx, IsFecha, IsIdTexto, IsMonto, Opcional, PaginaDto, paginar, ParseIdPipe, Roles } from '../comun/utilidades';
import { RELOJ, Reloj } from '../reloj/reloj';

export class FechaPagoDto {
  @Opcional() @IsFecha() fechaPago?: string;
  @Opcional() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'La hora debe tener formato HH:MM.' }) horaPago?: string;
}

export function resolverFechaPago(d: FechaPagoDto, actual: { fecha: string; hora: string }, fechaCorte: string) {
  const p = { fecha: d.fechaPago ?? actual.fecha, hora: d.horaPago === undefined ? actual.hora : d.horaPago + ':00' };
  const operativa = fechaOperativaLocal(p.fecha, p.hora);
  if (p.fecha < fechaCorte || (p.fecha === fechaCorte && p.hora <= HORA_CORTE)) {
    throw new ErrorNegocio(400, 'FECHA_PAGO_ORDEN', 'El pago no puede ser anterior a la emisi?n del listado en su fecha de corte.');
  }
  return { ...p, operativa };
}

export class PagoDto extends FechaPagoDto {
  @IsMonto() montoPagado: string;
  @IsIn(['Efectivo', 'Yape', 'Plin', 'Transferencia']) medioPago: string;
  @Opcional() @IsString() @MaxLength(30) numeroOperacion?: string;
}

export class FiltroListadosDto extends PaginaDto {
  @Opcional() @IsIn(['SI']) seguimiento?: 'SI';
  @Opcional() @IsString() @MaxLength(120) texto?: string;
  @Opcional() @IsIn(['EN_CURSO', 'VENCIDO', 'PAGADO']) estadoSeguimiento?: string;
  @Opcional() @IsIn(['INICIO', 'VENCIMIENTO', 'PAGO']) tipoFecha?: string;
  @Opcional() @IsFecha() desde?: string;
  @Opcional() @IsFecha() hasta?: string;
  @Opcional() @IsIdTexto() clienteId?: string;
  @Opcional() @IsIn(['EMITIDO', 'PAGADO', 'VENCIDO']) estado?: string;
  @Opcional() @IsFecha() fechaCorte?: string;
}

export class ValorHoyDto {
  @Opcional() @IsFecha() fecha?: string;
}

/** Vencido si no está pagado y su fecha de pago ya pasó. Se calcula al leer, sin esperar al trabajo diario. */
export function estadoEfectivo(l: listado_pago, fechaOperativa: string): string {
  if (l.estado === 'PAGADO') return 'PAGADO';
  return deFechaBd(l.fecha_pago) < fechaOperativa ? 'VENCIDO' : l.estado;
}

export function listadoResumenDto(l: listado_pago, fechaOperativa: string) {
  return {
    id: aId(l.id),
    numero: l.numero,
    clienteId: aId(l.cliente_id),
    fechaCorte: deFechaBd(l.fecha_corte),
    horaCorte: HORA_CORTE,
    fechaPago: deFechaBd(l.fecha_pago),
    totalCapital: aSoles(l.total_capital),
    totalInteres: aSoles(l.total_interes),
    totalMora: aSoles(l.total_mora),
    total: aSoles(l.total),
    estado: l.estado,
    estadoEfectivo: estadoEfectivo(l, fechaOperativa),
    fechaPagoReal: l.fecha_pago_real ? deFechaBd(l.fecha_pago_real) : null,
    diasMora: l.dias_mora,
  };
}

/** D06 y C05. Sirve a ambas pantallas: el filtro de cliente lo pone quien llama. */
export async function detalleListado(bd: Ambito, id: bigint, clienteId: bigint | undefined, fechaOperativaHoy: string) {
  const l = await bd.listado_pago.findFirst({
    where: { id, cliente_id: clienteId },
    include: {
      cliente: true,
      listado_item: {
        include: {
          compra: { include: { compra_detalle: { include: { producto: true } } } },
          cuota: { include: { compra: { include: { compra_detalle: { include: { producto: true } } } } } },
        },
        orderBy: { orden: 'asc' },
      },
    },
  });
  if (!l) throw noExiste('El listado');
  const moneda = l.cliente.moneda;
  const posteriores = await bd.compra.findMany({
    where: {
      cliente_id: l.cliente_id,
      estado: { not: 'ANULADA' },
      fecha_hora: { gte: aFechaBd(deFechaBd(l.fecha_corte)), lt: aFechaBd(sumarDias(deFechaBd(l.fecha_corte), 1)) },
    },
    orderBy: [{ fecha_hora: 'asc' }, { id: 'asc' }],
  });
  const pagado = l.estado === 'PAGADO';
  const liquidacion = pagado
    ? null
    : calcularLiquidacionListado(l, l.listado_item, fechaOperativaHoy);
  return {
    ...listadoResumenDto(l, fechaOperativaHoy),
    moneda,
    cliente: `${l.cliente.nombres} ${l.cliente.apellidos}`,
    tasa: { tep: aTasa(tasaCliente(l.cliente).tep, 10), dias: tasaCliente(l.cliente).dias },
    tasaMora: { tep: aTasa(l.cliente.ted_mora), dias: 1 },
    items: l.listado_item.map((i) => {
      const compra = i.compra ?? i.cuota?.compra ?? null;
      const registro = i.compra ? dePartesBd(i.compra.fecha_hora) : null;
      return {
        orden: i.orden,
        tipo: i.tipo,
        ticket: compra?.ticket ?? null,
        compraId: clienteId === undefined ? aId(compra?.id) : undefined,
        // D06: lo que se llevó el cliente. Sin precio contado: esta respuesta también la ve el cliente.
        detalle: (compra?.compra_detalle ?? []).map((d) => ({
          codigo: d.producto.codigo,
          nombre: d.producto.nombre,
          unidad: d.producto.unidad,
          cantidad: d.cantidad.toFixed(3),
          precioLista: aSoles(d.precio_lista),
          subtotal: aSoles(d.subtotal),
        })),
        cuotaNumero: i.cuota?.numero ?? null,
        fechaHoraRegistro: registro ? `${registro.fecha}T${registro.hora}` : null,
        fecha: deFechaBd(i.fecha),
        posteriorAlCorte: registro ? registro.hora > HORA_CORTE : false,
        dias: i.dias,
        capital: aSoles(i.capital),
        interes: aSoles(i.interes),
        mora: aSoles(i.mora),
        total: aSoles(i.total),
      };
    }),
    comprasPosteriores: posteriores
      .map((c) => ({ c, p: dePartesBd(c.fecha_hora) }))
      .filter(({ p }) => p.hora > HORA_CORTE)
      .map(({ c, p }) => ({
        ticket: c.ticket,
        fechaHora: `${p.fecha}T${p.hora}`,
        fechaOperativa: fechaOperativaLocal(p.fecha, p.hora),
        monto: aSoles(c.monto_lista),
        fechaPago: deFechaBd(c.fecha_pago),
      })),
    moraALaFecha: liquidacion
      ? {
          diasMora: liquidacion.diasMora,
          mora: aSoles(liquidacion.mora),
          totalALaFecha: aSoles(liquidacion.totalALaFecha),
        }
      : undefined,
  };
}

/** SU después de pagar este listado: marca como pagado lo que el listado incluye. */
async function suTrasPago(bd: Ambito, l: listado_pago) {
  const compras = await bd.compra.findMany({
    where: { cliente_id: l.cliente_id, estado: 'PENDIENTE' },
    orderBy: { id: 'asc' },
    include: { cuota: true },
  });
  const items = await bd.listado_item.findMany({ where: { listado_id: l.id }, orderBy: { orden: 'asc' } });
  const comprasPagadas = new Set(items.map((i) => i.compra_id).filter(Boolean));
  const cuotasPagadas = new Set(items.map((i) => i.cuota_id).filter(Boolean));
  const simuladas: CompraParaSu[] = compras
    .filter((c) => !comprasPagadas.has(c.id))
    .map((c) => ({
      modalidad: c.modalidad,
      estado: c.estado,
      montoLista: aDecBd(c.monto_lista),
      cuotas: c.cuota.map((q) => ({
        numero: q.numero,
        estado: cuotasPagadas.has(q.id) ? 'PAGADA' : q.estado,
        saldoFinal: aDecBd(q.saldo_final),
      })),
    }));
  return calcularSu(simuladas);
}

@Injectable()
export class ListadosService {
  constructor(
    private readonly bd: BdService,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  private hoyOperativo() {
    const p = partesLima(this.reloj.ahora());
    return fechaOperativaLocal(p.fecha, p.hora);
  }

  async listar(c: ContextoDueno, f: FiltroListadosDto) {
    if (f.seguimiento) return this.seguimiento(c, f);
    const hoy = this.hoyOperativo();
    const bd = this.bd.enTienda(c.tiendaId);
    const where = {
      cliente_id: f.clienteId ? BigInt(f.clienteId) : undefined,
      estado: f.estado,
      fecha_corte: f.fechaCorte ? aFechaBd(f.fechaCorte) : undefined,
    };
    const filas = await bd.listado_pago.findMany({ where, orderBy: [{ fecha_corte: 'desc' }, { id: 'desc' }], ...paginar(f) });
    return { items: filas.map((l) => listadoResumenDto(l, hoy)), total: await bd.listado_pago.count({ where }) };
  }

  private async seguimiento(c: ContextoDueno, f: FiltroListadosDto) {
    if (f.desde && f.hasta && f.desde > f.hasta) throw new ErrorNegocio(400, 'FECHA_ORDEN', 'La fecha desde no puede ser posterior a hasta.');
    const p = f.hasta ? { fecha: f.hasta, hora: HORA_CORTE } : partesLima(this.reloj.ahora());
    const operativa = fechaOperativaLocal(p.fecha, p.hora);
    const bd = this.bd.enTienda(c.tiendaId);
    const where: Prisma.listado_pagoWhereInput = {
      cliente_id: f.clienteId ? BigInt(f.clienteId) : undefined,
      ...(f.texto ? { cliente: { AND: f.texto.trim().split(/\s+/).map(termino => ({ OR: [
        { nombres: { contains: termino, mode: 'insensitive' as const } },
        { apellidos: { contains: termino, mode: 'insensitive' as const } },
        { dni: { contains: termino } },
      ] })) } } : {}),
      ...(f.estadoSeguimiento === 'PAGADO' ? { estado: 'PAGADO' } :
        f.estadoSeguimiento === 'EN_CURSO' ? { estado: { not: 'PAGADO' } } :
        f.estadoSeguimiento === 'VENCIDO' ? { estado: { not: 'PAGADO' }, fecha_pago: { lt: aFechaBd(operativa) } } : {}),
    };
    if (f.tipoFecha === 'PAGO') where.fecha_pago_real = { not: null };
    if (f.desde || f.hasta) {
      const rango = { ...(f.desde ? { gte: aFechaBd(f.desde) } : {}), ...(f.hasta ? { lte: aFechaBd(f.hasta) } : {}) };
      const filtroFecha: Prisma.listado_pagoWhereInput = f.tipoFecha === 'PAGO' ? { fecha_pago_real: rango } :
        f.tipoFecha === 'INICIO' ? { listado_item: { some: { OR: [
          { compra: { fecha_hora: { ...(f.desde ? { gte: aFechaBd(f.desde) } : {}), ...(f.hasta ? { lt: aFechaBd(sumarDias(f.hasta, 1)) } : {}) } } },
          { cuota: { compra: { fecha_hora: { ...(f.desde ? { gte: aFechaBd(f.desde) } : {}), ...(f.hasta ? { lt: aFechaBd(sumarDias(f.hasta, 1)) } : {}) } } } },
        ] } } } : { fecha_pago: rango };
      where.AND = [filtroFecha];
    }
    const filas = await bd.listado_pago.findMany({ where, orderBy: [{ fecha_corte: 'desc' }, { id: 'desc' }], ...paginar(f),
      include: { cliente: true, pago: true, listado_item: { orderBy: { orden: 'asc' }, include: { compra: true, cuota: { include: { compra: true } } } } },
    });
    const historicos = await this.bd.calculosPagos(c.tiendaId, filas.flatMap(l => l.pago ? [l.pago.id] : []));
    const items = filas.map(l => {
      const guardado = l.pago ? historicos.get(l.pago.id) as { version?: number; moneda?: string; desglose?: DesgloseLiquidacion } | null : null;
      const desglose = l.estado === 'PAGADO' ? (guardado?.version === 1 ? guardado.desglose ?? null : null) :
        desgloseLiquidacion(l, calcularLiquidacionListado(l, l.listado_item, operativa), { ...p, operativa });
      const fechas = l.listado_item.filter(i => i.tipo !== 'MORA').map(i => {
        const compra = i.compra ?? i.cuota?.compra;
        return compra ? dePartesBd(compra.fecha_hora).fecha : deFechaBd(i.fecha);
      }).sort();
      return {
        id: aId(l.id), numero: l.numero, clienteId: aId(l.cliente_id), cliente: l.cliente.nombres + ' ' + l.cliente.apellidos,
        dni: l.cliente.dni, moneda: guardado?.version === 1 ? guardado.moneda ?? l.cliente.moneda : l.cliente.moneda, estado: estadoEfectivo(l, operativa),
        fechaInicio: fechas[0] ?? deFechaBd(l.fecha_corte), fechaVencimiento: deFechaBd(l.fecha_pago),
        fechaPago: l.fecha_pago_real ? deFechaBd(l.fecha_pago_real) : null,
        fechaCalculo: desglose?.fechaOperativaPago ?? null,
        diasCompensatorios: desglose?.detalleCompensatorio.map(i => i.dias) ?? l.listado_item.filter(i => i.tipo !== 'MORA').map(i => i.dias),
        diasMora: desglose?.diasMora ?? l.dias_mora ?? 0,
        capital: desglose?.imputacion.capital ?? aSoles(l.total_capital),
        interes: desglose?.imputacion.interes ?? aSoles(l.total_interes),
        mora: desglose?.mora ?? aSoles(l.total_mora), total: desglose?.totalALaFecha ?? aSoles(l.total),
        desglose, historicoDisponible: l.estado !== 'PAGADO' || !!desglose,
      };
    });
    return { items, total: await bd.listado_pago.count({ where }) };
  }

  obtener(c: ContextoDueno, id: bigint) {
    return detalleListado(this.bd.enTienda(c.tiendaId), id, undefined, this.hoyOperativo());
  }

  private async conCliente(bd: Ambito, id: bigint): Promise<listado_pago & { cliente: cliente }> {
    const l = await bd.listado_pago.findFirst({ where: { id }, include: { cliente: true } });
    if (!l) throw noExiste('El listado');
    return l;
  }

  /** 6.3l, T17: cuánto valdría pagar antes de la fecha de pago. */
  async valorHoy(c: ContextoDueno, id: bigint, f: ValorHoyDto) {
    const l = await this.conCliente(this.bd.enTienda(c.tiendaId), id);
    const fecha = f.fecha ?? this.hoyOperativo();
    const fechaPago = deFechaBd(l.fecha_pago);
    const td = diasEntre(fecha, fechaPago);
    if (td < 0) throw new ErrorNegocio(400, 'FECHA_ORDEN', 'La fecha no puede ser posterior a la fecha de pago.');
    const r = valorHoy({ vn: aDecBd(l.total), tasa: tasaCliente(l.cliente), td });
    return {
      td,
      te: aTasa(r.te, 10),
      d: aTasa(r.d, 10),
      descuento: aSoles(r.descuento),
      neto: aSoles(r.neto),
    };
  }

  async liquidacion(c: ContextoDueno, id: bigint, d: FechaPagoDto = {}) {
    const bd = this.bd.enTienda(c.tiendaId);
    const l = await this.conCliente(bd, id);
    if (l.estado === 'PAGADO') throw new ErrorNegocio(409, 'LISTADO_YA_PAGADO', 'Este listado ya está pagado.');
    const real = resolverFechaPago(d, partesLima(this.reloj.ahora()), deFechaBd(l.fecha_corte));
    const fechaOperativaPago = real.operativa;
    const a = await liquidarListado(bd, l, fechaOperativaPago);
    return {
      ...desgloseLiquidacion(l, a, real),
      disponibleDespues: aSoles(creditoDisponible(aDecBd(l.cliente.limite_credito), await suTrasPago(bd, l))),
    };
  }

  async pagar(c: ContextoDueno, id: bigint, d: PagoDto) {
    const resultado = await this.registrarPago(c, id, d).catch((e) => {
      // Último recurso: uq_pago_listado, si dos pagos pasaran el bloqueo.
      if (restriccionUnica(e)) throw new ErrorNegocio(409, 'LISTADO_YA_PAGADO', 'Este listado ya está pagado.');
      throw e;
    });
    if (resultado instanceof ErrorNegocio) throw resultado;
    return resultado;
  }

  private registrarPago(c: ContextoDueno, id: bigint, d: PagoDto) {
    return this.bd.transaccionEnTienda(c.tiendaId, async (t) => {
      const previo = await t.bd.listado_pago.findFirst({ where: { id }, select: { cliente_id: true } });
      if (!previo) throw noExiste('El listado');
      await t.bloquearCliente(previo.cliente_id);
      await t.bloquearListado(id);
      const l = await this.conCliente(t.bd, id);
      if (l.estado === 'PAGADO') throw new ErrorNegocio(409, 'LISTADO_YA_PAGADO', 'Este listado ya está pagado.');

      // Recalcula dentro del bloqueo usando la fecha y hora declaradas del pago.
      const p = resolverFechaPago(d, t.ahora(), deFechaBd(l.fecha_corte));
      const fechaOperativaPago = p.operativa;
      const calculada = await liquidarListado(t.bd, l, fechaOperativaPago);
      const r = registrarPago({
        total: calculada.total,
        interes: calculada.interes,
        capital: calculada.capital,
        capitalParaMora: calculada.baseMora,
        tasaMora: tasaMoraCliente(l.cliente),
        fechaPago: deFechaBd(l.fecha_pago),
        fechaOperativaPago,
        montoPagado: d.montoPagado,
        moneda: l.cliente.moneda as Moneda,
      });
      if (!r.aceptado) {
        await t.auditar({
          usuarioId: c.usuarioId,
          accion: 'RECHAZO',
          tabla: 'pago',
          detalle: `Pago de ${conSimbolo(l.cliente.moneda, d.montoPagado)} del listado ${l.numero}. ${r.mensaje}`,
        });
        return new ErrorNegocio(422, 'PAGO_NO_EXACTO', r.mensaje, { totalALaFecha: aSoles(r.totalALaFecha) });
      }

      const items = await t.bd.listado_item.findMany({ where: { listado_id: l.id }, orderBy: { orden: 'asc' } });
      for (const partida of calculada.partidas) {
        const item = items.find(i => String(i.id) === partida.ref);
        if (item?.tipo === 'COMPRA') await t.bd.listado_item.update({
          where: { id: item.id }, data: { dias: partida.dias, interes: partida.interes.toFixed(2), total: partida.total.toFixed(2) },
        });
        if (item?.tipo === 'CUOTA') await t.bd.listado_item.update({
          where: { id: item.id }, data: { dias: partida.dias, interes: partida.interes.toFixed(2), total: partida.total.toFixed(2) },
        });
      }
      const pago = await t.bd.pago.create({
        data: {
          listado_id: l.id,
          fecha: aFechaBd(p.fecha), // Fecha del pago; la hora declarada queda en auditoría.
          monto: r.totalALaFecha.toFixed(2),
          medio_pago: d.medioPago,
          numero_operacion: d.numeroOperacion ?? null,
          mora_aplicada: r.imputacion.mora.toFixed(2),
          interes_aplicado: r.imputacion.interes.toFixed(2),
          capital_aplicado: r.imputacion.capital.toFixed(2),
        },
      });
      await t.guardarCalculoPago(pago.id, { version: 1, moneda: l.cliente.moneda, desglose: desgloseLiquidacion(l, calculada, p) });
      if (r.diasMora > 0) {
        const i = itemMora({
          ultimoOrden: items[items.length - 1]?.orden ?? 0,
          fechaOperativaPago,
          diasMora: r.diasMora,
          mora: r.mora,
        });
        await t.bd.listado_item.createMany({
          data: [
            {
              listado_id: l.id,
              compra_id: null,
              cuota_id: null,
              orden: i.orden,
              tipo: i.tipo,
              fecha: aFechaBd(i.fecha),
              dias: i.dias,
              capital: '0.00',
              interes: '0.00',
              mora: i.mora.toFixed(2),
              total: i.total.toFixed(2),
            },
          ],
        });
      }
      await t.bd.listado_pago.update({
        where: { id: l.id },
        data: {
          total_interes: calculada.interes.toFixed(2),
          total_mora: r.mora.toFixed(2),
          total: r.totalALaFecha.toFixed(2),
          estado: 'PAGADO',
          fecha_pago_real: aFechaBd(p.fecha),
          dias_mora: r.diasMora,
        },
      });

      const idsCompra = items.flatMap((i) => (i.compra_id ? [i.compra_id] : []));
      const idsCuota = items.flatMap((i) => (i.cuota_id ? [i.cuota_id] : []));
      if (idsCompra.length) await t.bd.compra.updateMany({ where: { id: { in: idsCompra } }, data: { estado: 'PAGADA' } });
      if (idsCuota.length) {
        await t.bd.cuota.updateMany({ where: { id: { in: idsCuota } }, data: { estado: 'PAGADA' } });
        const afectadas = await t.bd.cuota.findMany({ where: { id: { in: idsCuota } }, select: { compra_id: true } });
        for (const compraId of new Set(afectadas.map((q) => q.compra_id))) {
          const pendientes = await t.bd.cuota.count({ where: { compra_id: compraId, estado: 'PENDIENTE' } });
          if (pendientes === 0) await t.bd.compra.updateMany({ where: { id: compraId }, data: { estado: 'PAGADA' } });
        }
      }

      await t.auditar({
        usuarioId: c.usuarioId,
        accion: 'ALTA',
        tabla: 'pago',
        registroId: pago.id,
        detalle: armarDetalle(`Pago de ${conSimbolo(l.cliente.moneda, r.totalALaFecha)} del listado ${l.numero} por ${d.medioPago}.`, {
          hora: p.hora,
          fecha: p.fecha,
          fechaOperativa: fechaOperativaPago,
        }),
      });

      const su = calcularSu(await comprasParaSu(t.bd, l.cliente_id));
      return {
        pago: {
          id: aId(pago.id),
          fecha: p.fecha,
          hora: p.hora,
          monto: aSoles(pago.monto),
          medioPago: pago.medio_pago,
          numeroOperacion: pago.numero_operacion,
          diasMora: r.diasMora,
        },
        imputacion: {
          mora: aSoles(r.imputacion.mora),
          interes: aSoles(r.imputacion.interes),
          capital: aSoles(r.imputacion.capital),
        },
        listado: { id: aId(l.id), numero: l.numero, estado: 'PAGADO', total: aSoles(r.totalALaFecha) },
        disponible: aSoles(creditoDisponible(aDecBd(l.cliente.limite_credito), su)),
      };
    });
  }
}

@ApiTags('listados')
@ApiBearerAuth()
@Roles('DUENO')
@Controller('listados')
export class ListadosController {
  constructor(private readonly s: ListadosService) {}

  @Get()
  listar(@Ctx() c: ContextoDueno, @Query() f: FiltroListadosDto) {
    return this.s.listar(c, f);
  }

  @Get(':id')
  obtener(@Ctx() c: ContextoDueno, @Param('id', ParseIdPipe) id: bigint) {
    return this.s.obtener(c, id);
  }

  @Get(':id/valor-hoy')
  valorHoy(@Ctx() c: ContextoDueno, @Param('id', ParseIdPipe) id: bigint, @Query() f: ValorHoyDto) {
    return this.s.valorHoy(c, id, f);
  }

  @Get(':id/liquidacion')
  liquidacion(@Ctx() c: ContextoDueno, @Param('id', ParseIdPipe) id: bigint, @Query() d: FechaPagoDto) {
    return this.s.liquidacion(c, id, d);
  }

  @Post(':id/pago')
  pagar(@Ctx() c: ContextoDueno, @Param('id', ParseIdPipe) id: bigint, @Body() d: PagoDto) {
    return this.s.pagar(c, id, d);
  }
}
