import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../api/api';
import { ErrorApi } from '../../api/cliente';
import { MONTO_DIGITADO } from '../../lib/entrada';
import { formatearFecha, formatearMonto, formatearTasa } from '../../lib/formato';
import { useSesion } from '../../sesion/Sesion';
import { Boton, Campo, Cargando, Celda, claseEntrada, Dato, Franja, Insignia, mensajeError, PanelError, Tabla, Tarjeta } from '../../ui/base';
import { useEspera } from '../../ui/useEspera';

const MEDIOS = ['Efectivo', 'Yape', 'Plin', 'Transferencia'];
const suma = (xs: string[]) => xs.reduce((s, x) => s + Math.round(Number(x) * 100), 0) / 100;

/**
 * Deuda del cliente a una fecha (como en el banco: "¿cuánto debo hoy?"). El compensatorio corre hasta el día
 * del pago; si paga antes del vencimiento paga menos días, si paga después se suma la mora. Desde aquí se paga
 * por adelantado lo que todavía no tiene listado.
 */
export function D09DeudaCliente() {
  const { id = '' } = useParams();
  const { sesion } = useSesion();
  const consultas = useQueryClient();
  const salud = useQuery({ queryKey: ['salud'], queryFn: api.salud });
  const [fecha, setFecha] = useState('');
  const [hora, setHora] = useState('');
  const inicializado = useRef(false);
  useEffect(() => {
    if (salud.data && !inicializado.current) {
      inicializado.current = true;
      setFecha((f) => f || salud.data.fechaLima);
      setHora((h) => h || salud.data.horaLima.slice(0, 5));
    }
  }, [salud.data]);
  const momento = useEspera({ fecha, hora }, 350);
  const fechaValida = /^\d{4}-\d{2}-\d{2}$/.test(fecha) && Number(fecha.slice(0, 4)) > 0
    && !Number.isNaN(Date.parse(`${fecha}T00:00:00Z`))
    && new Date(`${fecha}T00:00:00Z`).toISOString().slice(0, 10) === fecha;
  const momentoValido = fechaValida && /^([01]\d|2[0-3]):[0-5]\d$/.test(hora);
  const deuda = useQuery({
    queryKey: ['deuda-cliente', sesion?.tienda?.id, id, momento.fecha, momento.hora],
    queryFn: () => api.deudaCliente(id, momento.fecha, momento.hora),
    enabled: momentoValido && momento.fecha === fecha && momento.hora === hora,
    placeholderData: keepPreviousData,
  });
  const actualizando = momento.fecha !== fecha || momento.hora !== hora || deuda.isFetching || deuda.isPlaceholderData;
  const puedePagar = momentoValido && !actualizando && !deuda.isError && !!deuda.data;
  const [compras, setCompras] = useState<string[]>([]);
  const [creditos, setCreditos] = useState<string[]>([]);
  const [medio, setMedio] = useState('Efectivo');
  const [operacion, setOperacion] = useState('');
  const [monto, setMonto] = useState('');
  const [tocado, setTocado] = useState(false);
  const enviando = useRef(false);

  const d = deuda.data;
  const totalAnticipado = useMemo(() => {
    if (!d) return 0;
    return suma([
      ...d.compras.filter((c) => compras.includes(c.id)).map((c) => c.total),
      ...d.creditos.filter((c) => creditos.includes(c.id) && c.cancelacion && c.cancelable).map((c) => c.cancelacion!.total),
    ]);
  }, [d, compras, creditos]);
  useEffect(() => {
    if (!tocado) setMonto(totalAnticipado ? totalAnticipado.toFixed(2) : '');
  }, [totalAnticipado, tocado]);

  const pagar = useMutation({
    mutationFn: () => api.pagoAnticipado(id, {
      fechaPago: fecha, horaPago: hora, compras, creditos, montoPagado: monto, medioPago: medio,
      ...(operacion ? { numeroOperacion: operacion } : {}),
    }),
    onSuccess: () => {
      setCompras([]); setCreditos([]); setTocado(false);
      consultas.invalidateQueries();
    },
    onSettled: () => { enviando.current = false; },
  });

  const camposFecha = <Tarjeta titulo="¿Cuándo pagaría el cliente?">
    <div className="grid gap-3 sm:grid-cols-3">
      <Campo etiqueta="Fecha de pago" ayuda="El compensatorio se calcula hasta este día. Si es antes del vencimiento, paga menos días; si es después, se suma la mora.">
        {cid => <input id={cid} type="date" className={claseEntrada} value={fecha} onChange={e => { setFecha(e.target.value); setTocado(false); pagar.reset(); }} />}
      </Campo>
      <Campo etiqueta="Hora" ayuda="Hora de Lima. Después de las 17:00 el pago cuenta como del día siguiente.">
        {cid => <input id={cid} type="time" step={60} className={claseEntrada} value={hora} onChange={e => { setHora(e.target.value); setTocado(false); pagar.reset(); }} />}
      </Campo>
      <Dato etiqueta="Fecha operativa del cálculo">{d ? formatearFecha(d.fechaOperativa) : '—'}</Dato>
    </div>
    {!momentoValido && inicializado.current && <p role="status" className="mt-2 text-sm text-gray-600">Completa una fecha y hora válidas para calcular la deuda.</p>}
    {momentoValido && actualizando && <p role="status" className="mt-2 text-sm text-gray-600">Actualizando cálculo…</p>}
  </Tarjeta>;
  if (!d) return <>
    {camposFecha}
    {deuda.isLoading && <Cargando />}
    {(deuda.error || salud.error) && <PanelError error={deuda.error ?? salud.error} reintentar={() => { if (momentoValido) deuda.refetch(); else salud.refetch(); }} />}
  </>;
  const m = (x: string) => formatearMonto(x, d.cliente.moneda);
  const tc = d.tasas.compensatoria;
  const tm = d.tasas.moratoria;
  const rechazo = pagar.error instanceof ErrorApi && pagar.error.codigo === 'PAGO_NO_EXACTO' ? pagar.error : null;
  const alternar = (lista: string[], fijar: (x: string[]) => void, x: string) => {
    setTocado(false); pagar.reset();
    fijar(lista.includes(x) ? lista.filter((y) => y !== x) : [...lista, x]);
  };
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (!puedePagar || !MONTO_DIGITADO.test(monto) || (!compras.length && !creditos.length) || enviando.current) return;
    enviando.current = true;
    pagar.mutate();
  };

  return (
    <>
      <Link to={`/dueno/clientes/${id}`} className="text-sm text-vecino-oscuro underline">← Ficha del cliente</Link>
      <h1 className="text-2xl font-bold text-vecino-oscuro">Deuda a una fecha · {d.cliente.nombre}</h1>
      <p className="text-sm text-gray-600">
        DNI {d.cliente.dni} · compensatoria {tc.tipo === 'NOMINAL' ? `nominal ${formatearTasa(tc.valor)} / ${tc.plazo} días, capitalización cada ${tc.capitalizacion ?? 1} días` : `efectiva ${formatearTasa(tc.valor)} / ${tc.plazo} días`}
        {' '}(TEP {formatearTasa(tc.tep)} cada {tc.dias} días) · moratoria {tm.tipo === 'NOMINAL' ? 'nominal' : 'efectiva'} {formatearTasa(tm.valor)} (diaria {formatearTasa(tm.tasaDiaria)}).
      </p>

      {camposFecha}
      {deuda.error && <PanelError error={deuda.error} reintentar={deuda.refetch} />}

      <Tarjeta titulo="Total si paga todo ese día">
        <dl className="grid gap-3 text-sm sm:grid-cols-4">
          <Dato etiqueta="Capital">{m(d.totales.capital)}</Dato>
          <Dato etiqueta="Interés compensatorio">{m(d.totales.interes)}</Dato>
          <Dato etiqueta="Interés moratorio">{m(d.totales.mora)}</Dato>
          <Dato etiqueta="Total a la fecha"><span className="text-lg font-bold text-vecino-oscuro">{m(d.totales.total)}</span></Dato>
        </dl>
      </Tarjeta>

      <Tarjeta titulo="1. Listados emitidos sin pagar">
        {!d.listados.length ? <p className="text-sm text-gray-600">No tiene listados pendientes.</p> : (
          <Tabla columnas={['Listado', 'Vence', 'Estado', 'Capital', 'Comp. al vencimiento', 'Comp. adicional (−) adelanto', 'Mora', 'Total a la fecha', '']}>
            {d.listados.map((l) => {
              const q = l.liquidacion?.lineas;
              return (
                <tr key={l.id}>
                  <Celda><Link className="underline" to={`/dueno/listados/${l.id}`}>{l.numero}</Link></Celda>
                  <Celda>{formatearFecha(l.fechaVencimiento)}</Celda>
                  <Celda><Insignia estado={l.estado} /></Celda>
                  {q ? <>
                    <Celda derecha>{m(q.capital)}</Celda>
                    <Celda derecha>{m(q.interesAlVencimiento)}</Celda>
                    <Celda derecha>{m(q.ajusteInteres)}</Celda>
                    <Celda derecha>{m(q.mora)}{l.liquidacion!.diasMora > 0 && <p className="text-xs text-gray-500">{l.liquidacion!.diasMora} días</p>}</Celda>
                    <Celda derecha><b>{m(q.total)}</b></Celda>
                    <Celda><Link className="font-medium text-vecino-oscuro underline" to={`/dueno/listados/${l.id}/pago`}>Cobrar</Link></Celda>
                  </> : <Celda colSpan={6}>{l.motivo}</Celda>}
                </tr>
              );
            })}
          </Tabla>
        )}
      </Tarjeta>

      <Tarjeta titulo="2. Compras a fin de mes que aún no tienen listado">
        {!d.compras.length ? <p className="text-sm text-gray-600">No tiene compras a fin de mes pendientes de listado.</p> : (
          <>
            <p className="mb-2 text-sm text-gray-600">Interés = capital × [(1 + TEP)<sup>días/{tc.dias}</sup> − 1], con los días desde la compra hasta el pago. Marca las que el cliente quiere pagar hoy.</p>
            <Tabla columnas={['Pagar', 'Ticket', 'Compra', 'Vence', 'Capital', 'Interés al vencer (días)', 'Interés al pagar (días)', 'Mora', 'Total a la fecha']}>
              {d.compras.map((c) => (
                <tr key={c.id}>
                  <Celda><input type="checkbox" aria-label={`Pagar ${c.ticket}`} disabled={c.diasMora > 0} checked={compras.includes(c.id)} onChange={() => alternar(compras, setCompras, c.id)} /></Celda>
                  <Celda>{c.ticket}</Celda>
                  <Celda>{formatearFecha(c.fechaCompra)}</Celda>
                  <Celda>{formatearFecha(c.fechaVencimiento)}</Celda>
                  <Celda derecha>{m(c.capital)}</Celda>
                  <Celda derecha>{m(c.interesAlVencimiento)} ({c.diasAlVencimiento})</Celda>
                  <Celda derecha>{m(c.interes)} ({c.dias})</Celda>
                  <Celda derecha>{m(c.mora)}</Celda>
                  <Celda derecha><b>{m(c.total)}</b></Celda>
                </tr>
              ))}
            </Tabla>
          </>
        )}
      </Tarjeta>

      {d.creditos.some((c) => c.cuotasVencidas.length > 0) && (
        <Tarjeta titulo="3. Cuotas vencidas que aún no tienen listado">
          <p className="mb-2 text-sm text-gray-600">
            Se deben completas: cuota del cronograma + compensatorio de la cuota por los días de atraso + mora sobre la cuota, con días exactos del calendario.
          </p>
          <Tabla columnas={['Ticket', 'Cuota', 'Vence', 'Días de atraso', 'Capital', 'Interés del cronograma', 'Interés por atraso', 'Mora', 'Total a la fecha']}>
            {d.creditos.flatMap((c) => c.cuotasVencidas.map((v) => (
              <tr key={`${c.id}-${v.numero}`}>
                <Celda><Link className="underline" to={`/dueno/cronogramas/${c.id}`}>{c.ticket}</Link></Celda>
                <Celda derecha>{v.numero} de {c.numCuotas}</Celda>
                <Celda>{formatearFecha(v.vence)}</Celda>
                <Celda derecha>{v.diasMora}</Celda>
                <Celda derecha>{m(v.capital)}</Celda>
                <Celda derecha>{m(v.interesAlVencimiento)}</Celda>
                <Celda derecha>{m(v.ajusteInteres)}</Celda>
                <Celda derecha>{m(v.mora)}</Celda>
                <Celda derecha><b>{m(v.total)}</b></Celda>
              </tr>
            )))}
          </Tabla>
        </Tarjeta>
      )}

      <Tarjeta titulo="4. Créditos en cuotas: cancelación anticipada de lo que aún no vence">
        {!d.creditos.length ? <p className="text-sm text-gray-600">No tiene créditos en cuotas pendientes.</p> : (
          <>
            <p className="mb-2 text-sm text-gray-600">Cancelar hoy = saldo de capital al inicio del período × (1 + TEP)<sup>días/{tc.dias}</sup>. Durante la gracia el saldo es el precio a crédito y los días corren desde la compra.</p>
            <Tabla columnas={['Cancelar', 'Ticket', 'Cuotas pendientes', 'Próxima cuota', 'Suma de cuotas', 'Saldo', 'Interés (días)', 'Total para cancelar']}>
              {d.creditos.map((c) => (
                <tr key={c.id}>
                  <Celda><input type="checkbox" aria-label={`Cancelar ${c.ticket}`} disabled={!c.cancelable} checked={creditos.includes(c.id)} onChange={() => alternar(creditos, setCreditos, c.id)} /></Celda>
                  <Celda><Link className="underline" to={`/dueno/cronogramas/${c.id}`}>{c.ticket}</Link></Celda>
                  <Celda>{c.cuotasPendientes} de {c.numCuotas}</Celda>
                  <Celda>{c.proximaCuota ? `${c.proximaCuota.numero} · ${formatearFecha(c.proximaCuota.vence)} · ${m(c.proximaCuota.monto)}` : '—'}</Celda>
                  <Celda derecha>{m(c.sumaCuotasPendientes)}</Celda>
                  {c.cancelacion ? <>
                    <Celda derecha>{m(c.cancelacion.saldo)}{c.cancelacion.enGracia && <p className="text-xs text-gray-500">en gracia</p>}</Celda>
                    <Celda derecha>{m(c.cancelacion.interes)} ({c.cancelacion.dias})</Celda>
                    <Celda derecha><b>{m(c.cancelacion.total)}</b>{c.motivo && <p className="text-xs text-gray-500">{c.motivo}</p>}</Celda>
                  </> : <Celda colSpan={3}>{c.motivo}</Celda>}
                </tr>
              ))}
            </Tabla>
          </>
        )}
      </Tarjeta>

      {pagar.data && (
        <Franja tipo="exito">
          Pago anticipado registrado: {m(pagar.data.pago.monto)} ({pagar.data.listado.numero}) · interés {m(pagar.data.imputacion.interes)} · capital {m(pagar.data.imputacion.capital)} · disponible {m(pagar.data.disponible)}.{' '}
          <Link className="underline" to={`/dueno/listados/${pagar.data.listado.id}`}>Ver el comprobante</Link>
        </Franja>
      )}
      {(compras.length > 0 || creditos.length > 0) && (
        <Tarjeta titulo="Pago anticipado">
          <form onSubmit={enviar} noValidate className="grid gap-3 sm:grid-cols-4">
            <Campo etiqueta="Total a pagar" ayuda="Debe ser el total exacto de lo marcado, a la fecha elegida."
              error={!MONTO_DIGITADO.test(monto) ? 'Escribe el monto con hasta 2 decimales.' : rechazo ? `Monto correcto: ${m(String(rechazo.detalles.totalALaFecha))}` : undefined}>
              {(cid) => <input id={cid} inputMode="decimal" className={claseEntrada} value={monto} onChange={(e) => { setTocado(true); pagar.reset(); setMonto(e.target.value); }} />}
            </Campo>
            <Campo etiqueta="Medio de pago" ayuda="Para cuadrar la caja al final del día.">
              {(cid) => <select id={cid} className={claseEntrada} value={medio} onChange={(e) => setMedio(e.target.value)}>{MEDIOS.map((x) => <option key={x}>{x}</option>)}</select>}
            </Campo>
            <Campo etiqueta="N.° de operación" ayuda="Opcional: el código de Yape, Plin o la transferencia.">
              {(cid) => <input id={cid} className={claseEntrada} maxLength={30} value={operacion} onChange={(e) => setOperacion(e.target.value)} />}
            </Campo>
            <div className="flex items-end"><Boton type="submit" disabled={pagar.isPending || !puedePagar}>Registrar pago de {m(totalAnticipado.toFixed(2))}</Boton></div>
          </form>
          {pagar.error && !rechazo && <Franja tipo="error">{mensajeError(pagar.error)}</Franja>}
        </Tarjeta>
      )}
    </>
  );
}

