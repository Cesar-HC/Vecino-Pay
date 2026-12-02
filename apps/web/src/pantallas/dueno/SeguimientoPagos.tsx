import { SelectorCliente } from './SelectorCliente';
import { DetalleDeudaCliente } from './DetalleDeudaCliente';
import { ComprasSinListado } from './ComprasSinListado';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/api';
import type { SeguimientoPago } from '../../api/tipos';
import { formatearMonto } from '../../lib/formato';
import { useSesion } from '../../sesion/Sesion';
import { Boton, Campo, Cargando, claseEntrada, Modal, PanelError, Tarjeta, Vacio } from '../../ui/base';
import { useEspera } from '../../ui/useEspera';
import { ProcedimientoPago } from './ProcedimientoPago';

const TAMANO = 20;

export function SeguimientoPagos() {
  const { sesion } = useSesion();
  const [texto, setTexto] = useState('');
  const [clienteId, setClienteId] = useState('');
  const [mostrarDeuda, setMostrarDeuda] = useState(false);
  const [listadoId, setListadoId] = useState('');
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
  const cambiar = (accion: () => void) => { accion(); setPagina(1); setListadoId(''); };
  const datos = consulta.data;
  const listado = datos?.items.find(r => r.id === listadoId) ?? datos?.items[0];
  return <>
    <div><h1 className="text-2xl font-bold text-vecino-oscuro">Seguimiento de pagos</h1>
      <p className="mt-1 text-sm text-gray-600">Listados por cobrar y pagos finalizados. Los pendientes se calculan a la fecha «Hasta», a las 17:00 de Lima; si está vacía, a la fecha actual. Los finalizados conservan los importes pagados.</p>
    </div>
    <Tarjeta titulo="Filtrar pagos">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <SelectorCliente value={clienteId} onChange={id => cambiar(() => { setClienteId(id);  })} />
        <Campo etiqueta="Cliente o DNI" ayuda="Busca por nombres, apellidos o documento.">{id => <input id={id} className={claseEntrada} value={texto} placeholder="Nombre, apellido o DNI" onChange={e => cambiar(() => { setTexto(e.target.value);  })} />}</Campo>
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
        <p className="text-sm text-gray-600">Consulta la deuda por productos y selecciona un listado para registrar su pago o ver el procedimiento.</p>
        {datos && datos.items.length > 0 && <div className="flex flex-wrap items-end gap-3">
          <Campo etiqueta="Listado para pago o procedimiento" ayuda="Elige el listado al que se aplican los botones.">{id => <select id={id} className={claseEntrada} value={listado?.id ?? ''} onChange={e => setListadoId(e.target.value)}>
            {datos.items.map(r => <option key={r.id} value={r.id}>{r.cliente} · {r.numero} · {r.estado === 'PAGADO' ? 'Finalizado' : 'Por cobrar'} · {formatearMonto(r.total, r.moneda)}</option>)}
          </select>}</Campo>
          {listado && <div className="flex flex-wrap gap-2">
            {listado.estado !== 'PAGADO' && <Link className="rounded-lg bg-vecino px-3 py-2 text-center font-semibold text-white hover:opacity-90" to={'/dueno/listados/' + listado.id + '/pago'}>Registrar pago</Link>}
            <Boton variante="secundario" onClick={() => setSeleccion(listado)}>Ver procedimiento</Boton>
          </div>}
        </div>}
        {<Boton variante="secundario" aria-expanded={mostrarDeuda} onClick={() => setMostrarDeuda(v => !v)}>{mostrarDeuda ? 'Ocultar deuda por productos' : 'Desplegar deuda total y productos'}</Boton>}
        {mostrarDeuda && <DetalleDeudaCliente filtros={{ clienteId: filtros.clienteId, texto: filtros.texto || undefined, desde: filtros.desde, hasta: filtros.hasta, tipoFecha: filtros.tipoFecha, estadoSeguimiento: filtros.estadoSeguimiento }} />}
      </div>
      {consulta.isFetching && <p role="status" className="mb-2 text-sm text-gray-500">Actualizando pagos…</p>}
      {consulta.isLoading && <Cargando />}
      {consulta.error && <PanelError error={consulta.error} reintentar={consulta.refetch} />}
      {datos && !datos.items.length && <Vacio texto="No hay pagos con los filtros seleccionados." />}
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

