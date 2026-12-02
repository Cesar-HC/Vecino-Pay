import { SelectorCliente } from './SelectorCliente';
import { DetalleDeudaCliente } from './DetalleDeudaCliente';
import { ComprasSinListado } from './ComprasSinListado';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/api';
import type { SeguimientoPago } from '../../api/tipos';
import { formatearFecha, formatearMonto, formatearTasa, formatearTasaResumida } from '../../lib/formato';
import { useSesion } from '../../sesion/Sesion';
import { Boton, Campo, Cargando, Celda, claseEntrada, Insignia, Modal, PanelError, Tabla, Tarjeta, Vacio } from '../../ui/base';
import { useEspera } from '../../ui/useEspera';
import { ProcedimientoPago } from './ProcedimientoPago';

const TAMANO = 20;

export function SeguimientoPagos() {
  const { sesion } = useSesion();
  const [texto, setTexto] = useState('');
  const [clienteId, setClienteId] = useState('');
  const [mostrarDeuda, setMostrarDeuda] = useState(false);
  const [estado, setEstado] = useState('');
  const [tipoFecha, setTipoFecha] = useState('VENCIMIENTO');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [pagina, setPagina] = useState(1);
  const [seleccion, setSeleccion] = useState<SeguimientoPago | null>(null);
  const filtros = useEspera({ texto, clienteId: clienteId || undefined, estadoSeguimiento: estado || undefined, tipoFecha, desde: desde || undefined, hasta: hasta || undefined, pagina, tamano: TAMANO }, 250);
  const consulta = useQuery({
    queryKey: ['seguimiento-pagos', sesion?.tienda?.id, filtros],
    queryFn: () => api.seguimientoPagos(filtros),
    refetchInterval: 60000,
  });
  const cambiar = (accion: () => void) => { accion(); setPagina(1); };
  const datos = consulta.data;
  return <>
    <div><h1 className="text-2xl font-bold text-vecino-oscuro">Seguimiento de pagos</h1>
      <p className="mt-1 text-sm text-gray-600">Listados por cobrar y pagos finalizados. Los pendientes se calculan a la fecha «Hasta», a las 17:00 de Lima; si está vacía, a la fecha actual. Los finalizados conservan los importes pagados.</p>
    </div>
    <Tarjeta titulo="Filtrar pagos">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <SelectorCliente value={clienteId} onChange={id => cambiar(() => { setClienteId(id); setTexto('');  })} />
        <Campo etiqueta="Cliente o DNI" ayuda="Busca por nombres, apellidos o documento.">{id => <input id={id} className={claseEntrada} value={texto} placeholder="Nombre, apellido o DNI" onChange={e => cambiar(() => { setTexto(e.target.value); setClienteId('');  })} />}</Campo>
        <Campo etiqueta="Estado" ayuda="Incluye listados por cobrar y pagos finalizados.">{id => <select id={id} className={claseEntrada} value={estado} onChange={e => cambiar(() => setEstado(e.target.value))}>
          <option value="">Todos</option><option value="EN_CURSO">En curso / sin pagar</option><option value="VENCIDO">Vencidos</option><option value="PAGADO">Finalizados</option>
        </select>}</Campo>
        <Campo etiqueta="Filtrar fechas de" ayuda="Elige si el rango corresponde al inicio, vencimiento o pago realizado.">{id => <select id={id} className={claseEntrada} value={tipoFecha} onChange={e => cambiar(() => setTipoFecha(e.target.value))}>
          <option value="INICIO">Inicio de compra</option><option value="VENCIMIENTO">Vencimiento</option><option value="PAGO">Pago realizado</option>
        </select>}</Campo>
        <Campo etiqueta="Desde" ayuda="Primer día incluido en el rango.">{id => <input id={id} type="date" className={claseEntrada} value={desde} onChange={e => cambiar(() => setDesde(e.target.value))} />}</Campo>
        <Campo etiqueta="Hasta" ayuda="Último día incluido en el rango. También actualiza el cálculo de la deuda desplegada a esa fecha, a las 17:00 de Lima. Vacío: fecha actual.">{id => <input id={id} type="date" className={claseEntrada} value={hasta} onChange={e => cambiar(() => setHasta(e.target.value))} />}</Campo>
      </div>
      <div className="mt-3"><Boton variante="secundario" onClick={() => { setClienteId('');  setTexto(''); setEstado(''); setTipoFecha('VENCIMIENTO'); setDesde(''); setHasta(''); setPagina(1); }}>Limpiar filtros</Boton></div>
    </Tarjeta>
    {(!estado || estado === 'EN_CURSO') && tipoFecha !== 'PAGO' && <ComprasSinListado
      key={JSON.stringify([filtros.clienteId, filtros.texto, filtros.desde, filtros.hasta, filtros.tipoFecha])}
      clienteId={filtros.clienteId} texto={filtros.texto} desde={filtros.desde} hasta={filtros.hasta} tipoFecha={filtros.tipoFecha}
    />}
    <Tarjeta titulo="Deudas y pagos">
      <div className="mb-4 space-y-3">
        <p className="text-sm text-gray-600">Selecciona un cliente en los filtros para ver sus deudas y pagos.</p>
        {<Boton variante="secundario" aria-expanded={mostrarDeuda} onClick={() => setMostrarDeuda(v => !v)}>{mostrarDeuda ? 'Ocultar deuda por productos' : 'Desplegar deuda total y productos'}</Boton>}
        {mostrarDeuda && <DetalleDeudaCliente filtros={{ clienteId: filtros.clienteId, texto: filtros.texto || undefined, desde: filtros.desde, hasta: filtros.hasta, tipoFecha: filtros.tipoFecha, estadoSeguimiento: filtros.estadoSeguimiento }} />}
      </div>
      {consulta.isFetching && <p role="status" className="mb-2 text-sm text-gray-500">Actualizando pagos…</p>}
      {consulta.isLoading && <Cargando />}
      {consulta.error && <PanelError error={consulta.error} reintentar={consulta.refetch} />}
      {datos && !datos.items.length && <Vacio texto="No hay pagos con los filtros seleccionados." />}
      {datos && datos.items.length > 0 && <>
        <Tabla columnas={['Listado / cliente', 'Estado', 'Capital', 'Tasa compensatoria', 'Tasa moratoria', 'Inicio', 'Vencimiento', 'Pago', 'Cálculo al', 'Días comp.', 'Días mora', 'Interés comp.', 'Mora', 'Deuda total / pagado', 'Acciones']}>
          {datos.items.map(r => {
            const tc = r.desglose?.tasasAplicadas?.compensatoria;
            const tm = r.desglose?.tasasAplicadas?.moratoria;
            const m = (x: string) => formatearMonto(x, r.moneda);
            return <tr key={r.id}>
              <Celda><span className="font-semibold">{r.cliente}</span><p className="text-xs text-gray-500">DNI {r.dni} · {r.numero}</p></Celda>
              <Celda>
                {r.estado === 'PAGADO' ? <span className="rounded-full bg-green-100 px-2 py-1 text-xs font-medium text-green-800">Finalizado</span> : <Insignia estado={r.estado} />}
                {r.diasMora > 0 && <p className={`mt-1 text-xs font-medium ${r.estado === 'PAGADO' ? 'text-gray-600' : 'text-red-700'}`}>
                  {r.estado === 'PAGADO' ? 'Pagado con ' : ''}{r.diasMora} {r.diasMora === 1 ? 'día' : 'días'} de atraso
                </p>}
              </Celda>
              <Celda derecha>{m(r.capital)}</Celda>
              <Celda>{tc ? <>{tc.tipo === 'NOMINAL' ? 'Nominal' : 'Efectiva'} {formatearTasaResumida(tc.valor)}<p className="text-xs text-gray-500">Cada {tc.plazo} días</p></> : 'No registrada'}</Celda>
              <Celda>{tm ? <>{tm.tipo === 'NOMINAL' ? 'Nominal' : 'Efectiva'} {formatearTasaResumida(tm.valor)}<p className="text-xs text-gray-500">Diaria equivalente {formatearTasa(tm.tasaDiaria)}</p></> : 'No registrada'}</Celda>
              <Celda>{formatearFecha(r.fechaInicio)}</Celda><Celda>{formatearFecha(r.fechaVencimiento)}</Celda>
              <Celda>{r.fechaPago ? formatearFecha(r.fechaPago) : 'Pendiente'}</Celda>
              <Celda>{r.fechaCalculo ? formatearFecha(r.fechaCalculo) : '—'}</Celda>
              <Celda derecha>{r.diasCompensatorios.join(', ')}</Celda><Celda derecha>{r.diasMora}</Celda>
              <Celda derecha>{m(r.interes)}</Celda><Celda derecha>{m(r.mora)}</Celda>
              <Celda derecha><strong>{m(r.total)}</strong></Celda>
              <Celda><div className="flex min-w-36 flex-col items-stretch gap-2">
                {r.estado !== 'PAGADO' && <Link className="rounded-lg bg-vecino px-3 py-2 text-center font-semibold text-white hover:opacity-90" to={`/dueno/listados/${r.id}/pago`}>Registrar pago</Link>}
                <Boton variante="secundario" onClick={() => setSeleccion(r)}>Ver procedimiento</Boton>
              </div></Celda>
            </tr>;
          })}
        </Tabla>
        <p className="mt-2 text-xs text-gray-500">Si un listado agrupa varias compras, los días compensatorios se muestran por compra; consulta el procedimiento para ver cada período. Los importes mantienen la moneda del cliente.</p>
      </>}
      {datos && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
        <span>{datos.total} resultados · página {pagina}</span><div className="flex gap-2">
          <Boton variante="secundario" disabled={pagina === 1 || consulta.isFetching} onClick={() => setPagina(p => p - 1)}>Anterior</Boton>
          <Boton variante="secundario" disabled={pagina * TAMANO >= datos.total || consulta.isFetching} onClick={() => setPagina(p => p + 1)}>Siguiente</Boton>
        </div>
      </div>}
    </Tarjeta>
    {seleccion && <Modal amplio titulo={`Procedimiento de cálculo · ${seleccion.numero}`} alCerrar={() => setSeleccion(null)}><ProcedimientoPago pago={seleccion} /></Modal>}
  </>;
}

