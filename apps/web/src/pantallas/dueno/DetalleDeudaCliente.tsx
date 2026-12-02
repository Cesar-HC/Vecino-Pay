import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/api';
import { formatearFecha, formatearMonto } from '../../lib/formato';
import { useSesion } from '../../sesion/Sesion';
import { Cargando, Celda, Insignia, PanelError, Tabla, Vacio } from '../../ui/base';

type FiltrosDeuda = { clienteId?: string; texto?: string; desde?: string; hasta?: string; tipoFecha?: string; estadoSeguimiento?: string };

export function DetalleDeudaCliente({ filtros }: { filtros: FiltrosDeuda }) {
  const fecha = filtros.hasta;
  const { sesion } = useSesion();
  const consulta = useQuery({
    queryKey: ['deuda-cliente-productos', sesion?.tienda?.id, filtros],
    queryFn: () => api.deudaGeneral({ ...filtros, alcance: 'TODO', fecha: fecha || undefined, hora: fecha ? '17:00' : undefined }),
    refetchInterval: 60000,
  });
  const d = consulta.data;
  return <div className="mt-4 space-y-3">
    <p className="text-sm text-gray-600">Deuda pendiente según los filtros del encabezado. {fecha ? 'Calculada a la fecha «Hasta», a las 17:00 de Lima.' : 'Calculada a la fecha actual. Elige «Hasta» para calcular a otra fecha.'} Los totales corresponden a las filas filtradas.</p>
    {(filtros.estadoSeguimiento === 'PAGADO' || filtros.tipoFecha === 'PAGO') && <p className="text-sm text-gray-600">Los pagos realizados se consultan en la tabla de pagos. Este desglose muestra únicamente deuda pendiente, que aún no tiene fecha de pago realizado.</p>}
    {consulta.isLoading && <Cargando />}
    {consulta.error && <PanelError error={consulta.error} reintentar={consulta.refetch} />}
    {d && <>
      <p className="text-sm">Cálculo al {formatearFecha(d.fechaOperativa)} · hora de Lima {d.hora}</p>
      {!d.obligaciones.length ? <Vacio texto="No hay deuda pendiente con los filtros seleccionados." /> : <Tabla columnas={['Cliente', 'Fecha', 'Compra', 'Producto / obligación', 'Vence', 'Días mora', 'Capital', 'Interés compensatorio', 'Interés moratorio', 'Total', 'Estado']}>
        {d.obligaciones.map((o, i) => {
          const m = (x: string) => formatearMonto(x, o.moneda);
          return <tr key={`${o.compraId}-${o.referencia}-${i}`}>
            <Celda>{o.cliente}</Celda>
            <Celda>{o.fechaCompra ? formatearFecha(o.fechaCompra) : '—'}</Celda>
            <Celda>{o.ticket}</Celda>
            <Celda>{o.productos?.join(', ') || 'Sin productos'}<p className="text-xs text-gray-500">{o.referencia}</p></Celda>
            <Celda>{formatearFecha(o.vence)}</Celda><Celda derecha>{o.diasMora}</Celda>
            <Celda derecha>{m(o.capital)}</Celda><Celda derecha>{m(o.interes)}</Celda><Celda derecha>{m(o.mora)}</Celda><Celda derecha><b>{m(o.total)}</b></Celda>
            <Celda><Insignia estado={o.vencido ? 'VENCIDO' : 'PENDIENTE'} /></Celda>
          </tr>;
        })}
      </Tabla>}
      {d.general.map(g => <p key={g.moneda} className="font-semibold text-vecino-oscuro">Capital: {formatearMonto(g.capital, g.moneda)} · Interés compensatorio: {formatearMonto(g.interes, g.moneda)} · Interés moratorio: {formatearMonto(g.mora, g.moneda)} · Deuda total: {formatearMonto(g.total, g.moneda)}</p>)}
    </>}
  </div>;
}
