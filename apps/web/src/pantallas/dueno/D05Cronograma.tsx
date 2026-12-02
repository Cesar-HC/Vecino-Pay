import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../api/api';
import type { Cronograma, Moneda } from '../../api/tipos';
import {
  formatearFecha,
  formatearFechaHora,
  formatearMonto,
  formatearPorcentajeApi,
  formatearTasa,
} from '../../lib/formato';
import { useSesion } from '../../sesion/Sesion';
import {
  Ayuda,
  Boton,
  Campo,
  Cargando,
  claseEntrada,
  Celda,
  Dato,
  Franja,
  Insignia,
  PanelError,
  Tabla,
  Tarjeta,
  Vacio,
} from '../../ui/base';

/** El total sale de la API, que suma los valores actuales antes de redondear. */
export function FlujoCaja({ flujo, moneda }: { flujo: Cronograma['flujoCaja']; moneda: Moneda }) {
  const m = (x: string) => formatearMonto(x, moneda);
  return (
    <>
      <p className="mb-2 text-sm text-gray-600">
        Valor actual al COK de la tienda: {formatearTasa(flujo.cokTea, 2)} TEA.
        <Ayuda texto="Cada cuota traída al día de la compra con el COK: cuota / (1 + COK)^(t/360). Ejemplo: 93.18 en el día 41 vale 91.27." />
      </p>
      <Tabla
        columnas={['Momento', 'Día', 'Flujo', 'Valor actual']}
        pie={
          <>
            <tr>
              <Celda colSpan={3}>Suma de los valores actuales de las cuotas</Celda>
              <Celda derecha>{m(flujo.sumaValorActual)}</Celda>
            </tr>
            <tr>
              <Celda colSpan={3}>VAN</Celda>
              <Celda derecha>{m(flujo.van)}</Celda>
            </tr>
          </>
        }
      >
        {flujo.filas.map((f) => (
          <tr key={f.momento}>
            <Celda>{f.momento === 0 ? 'Entrega al contado' : `Cuota ${f.momento}`}</Celda>
            <Celda derecha>{f.t}</Celda>
            <Celda derecha>{m(f.flujo)}</Celda>
            <Celda derecha>{m(f.valorActual)}</Celda>
          </tr>
        ))}
      </Tabla>
      <p className="mt-2 text-xs text-gray-500">
        La suma se acumula sin redondear y se redondea al final; por eso puede diferir en un céntimo
        de sumar las filas.
      </p>
    </>
  );
}

export function D05Lista() {
  const { sesion } = useSesion();
  const tienda = sesion?.tienda?.id;
  const [clienteId, setClienteId] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [estado, setEstado] = useState('');
  const [proxima, setProxima] = useState(true);
  const [pagina, setPagina] = useState(1);
  const filtros = { clienteId: clienteId || undefined, desde: desde || undefined, hasta: hasta || undefined,
    estado: estado || undefined, proxima: proxima ? 'SI' : undefined, pagina };
  const cuotas = useQuery({
    queryKey: ['cuotas', tienda, filtros],
    queryFn: () => api.cuotas(filtros),
  });
  const clientes = useQuery({ queryKey: ['clientes', tienda, ''], queryFn: () => api.clientes() });
  const cambiar = (f: () => void) => { f(); setPagina(1); };
  const d = cuotas.data;
  const moneda = d?.items[0]?.moneda ?? 'PEN';
  const m = (x: string, mon: Moneda = moneda) => formatearMonto(x, mon);
  return (
    <>
      <h1 className="text-2xl font-bold text-vecino-oscuro">Cronogramas</h1>
      <p className="text-sm text-gray-600">
        Cuotas de las compras en cuotas, ordenadas por fecha de vencimiento. Las compras con pago único se consultan en Listados y Pagos.
      </p>
      <Tarjeta titulo="Filtros">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Campo etiqueta="Cliente" ayuda="Muestra solo las cuotas de este cliente.">
            {(cid) => (
              <select id={cid} className={claseEntrada} value={clienteId} onChange={(e) => cambiar(() => setClienteId(e.target.value))}>
                <option value="">Todos</option>
                {clientes.data?.items.map((c) => <option key={c.id} value={c.id}>{c.nombres} {c.apellidos} · DNI {c.dni}</option>)}
              </select>
            )}
          </Campo>
          <Campo etiqueta="Vence desde" ayuda="Fecha de vencimiento (próxima fecha de pago) desde este día.">
            {(cid) => <input id={cid} type="date" className={claseEntrada} value={desde} onChange={(e) => cambiar(() => setDesde(e.target.value))} />}
          </Campo>
          <Campo etiqueta="Vence hasta" ayuda="Fecha de vencimiento hasta este día. Para un solo día, usa la misma fecha en ambos.">
            {(cid) => <input id={cid} type="date" className={claseEntrada} value={hasta} onChange={(e) => cambiar(() => setHasta(e.target.value))} />}
          </Campo>
          <Campo etiqueta="Estado" ayuda="Vencida: pendiente y con la fecha de vencimiento ya pasada.">
            {(cid) => (
              <select id={cid} className={claseEntrada} value={estado} onChange={(e) => cambiar(() => setEstado(e.target.value))}>
                <option value="">Todos</option>
                <option value="PENDIENTE">Pendiente</option>
                <option value="VENCIDA">Vencida</option>
                <option value="PAGADA">Pagada</option>
              </select>
            )}
          </Campo>
          <label className="flex items-end gap-2 pb-2 text-sm">
            <input type="checkbox" checked={proxima} onChange={(e) => cambiar(() => setProxima(e.target.checked))} />
            Solo la próxima cuota por pagar de cada crédito
          </label>
        </div>
      </Tarjeta>
      <Tarjeta>
        {cuotas.isLoading && <Cargando />}
        {cuotas.error && <PanelError error={cuotas.error} reintentar={cuotas.refetch} />}
        {d && !d.items.length && <Vacio texto="No hay cuotas con estos filtros." />}
        {d && !!d.items.length && (
          <>
            <Tabla
              columnas={['Ticket', 'Cliente', 'Cuota', 'Fecha de vencimiento', 'Saldo inicial', 'Interés compensatorio', 'Amortización', 'Cuota', 'Saldo final', 'Estado']}
              pie={
                <tr>
                  <Celda colSpan={5}>Totales de las {d.total} cuotas filtradas</Celda>
                  <Celda derecha>{m(d.totales.interes)}</Celda>
                  <Celda derecha>{m(d.totales.amortizacion)}</Celda>
                  <Celda derecha>{m(d.totales.monto)}</Celda>
                  <Celda colSpan={2} />
                </tr>
              }
            >
              {d.items.map((q) => (
                <tr key={`${q.compraId}-${q.numero}`}>
                  <Celda>
                    <Link className="font-medium text-vecino-oscuro underline" to={`/dueno/cronogramas/${q.compraId}`}>{q.ticket}</Link>
                  </Celda>
                  <Celda>{q.cliente}<p className="text-xs text-gray-500">DNI {q.dni}</p></Celda>
                  <Celda derecha>{q.numero} de {q.numCuotas}</Celda>
                  <Celda>{formatearFecha(q.vence)}{q.esProxima && <p className="text-xs text-gray-500">próximo pago</p>}</Celda>
                  <Celda derecha>{m(q.saldoInicial, q.moneda)}</Celda>
                  <Celda derecha>{m(q.interes, q.moneda)}</Celda>
                  <Celda derecha>{m(q.amortizacion, q.moneda)}</Celda>
                  <Celda derecha><b>{m(q.monto, q.moneda)}</b></Celda>
                  <Celda derecha>{m(q.saldoFinal, q.moneda)}</Celda>
                  <Celda><Insignia estado={q.estado} /></Celda>
                </tr>
              ))}
            </Tabla>
            <p className="mt-2 text-xs text-gray-500">
              Interés compensatorio = saldo inicial × [(1 + TEP)<sup>días/p</sup> − 1]. Amortización = cuota − interés. Saldo final = saldo inicial − amortización.
              La última cuota es el saldo pendiente más su interés, por eso puede diferir en céntimos. Vencidas al {formatearFecha(d.hoy)}.
            </p>
            <div className="mt-3 flex items-center justify-between gap-3 text-sm">
              <span>{d.total} cuotas · página {pagina}</span>
              <div className="flex gap-2">
                <Boton variante="secundario" disabled={pagina <= 1 || cuotas.isFetching} onClick={() => setPagina((x) => x - 1)}>Anteriores</Boton>
                <Boton variante="secundario" disabled={pagina * 50 >= d.total || cuotas.isFetching} onClick={() => setPagina((x) => x + 1)}>Siguientes</Boton>
              </div>
            </div>
          </>
        )}
      </Tarjeta>
    </>
  );
}

export function D05Detalle() {
  const { compraId = '' } = useParams();
  const { sesion } = useSesion();
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: ['cronograma', sesion?.tienda?.id, compraId],
    queryFn: () => api.cronograma(compraId),
  });
  if (isLoading) return <Cargando />;
  if (error || !data) return <PanelError error={error} reintentar={refetch} />;
  const moneda = data.compra.moneda;
  const m = (x: string) => formatearMonto(x, moneda);
  return (
    <>
      <div>
        <Link to="/dueno/cronogramas" className="text-sm text-vecino-oscuro underline">
          ← Cronogramas
        </Link>
        <h1 className="text-2xl font-bold text-vecino-oscuro">Cronograma {data.compra.ticket}</h1>
        <p className="text-sm text-gray-500">
          {data.compra.cliente} · {formatearFechaHora(data.compra.fechaHora)} · pago del ciclo{' '}
          {formatearFecha(data.compra.fechaPago)}
        </p>
      </div>
      <Tarjeta titulo="Resumen">
        <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <Dato
            etiqueta="Monto del crédito"
            ayuda="Lo que el cliente compró, a precio base al crédito. Ejemplo: S/ 257.80."
          >
            {m(data.resumen.montoCredito)}
          </Dato>
          <Dato
            etiqueta="Días de gracia"
            ayuda="Días desde la compra hasta la fecha de pago del ciclo, sin pagos pero con interés. Ejemplo: 11."
          >
            {data.resumen.diasGracia}
          </Dato>
          <Dato
            etiqueta="Interés de gracia"
            ayuda="Lo que suman los días de gracia a la deuda. Ejemplo: S/ 3.27."
          >
            {m(data.resumen.interesGracia)}
          </Dato>
          <Dato
            etiqueta="Interés de las cuotas"
            ayuda="Suma del interés de todas las cuotas. Ejemplo: S/ 18.49."
          >
            {m(data.resumen.interesCuotas)}
          </Dato>
          <Dato
            etiqueta="Intereses totales"
            ayuda="Interés de gracia más interés de las cuotas. Ejemplo: S/ 21.76."
          >
            {m(data.resumen.interesesTotales)}
          </Dato>
          <Dato
            etiqueta="Cuota fija"
            ayuda="Cuota mensual; la última se ajusta por redondeo. Ejemplo: S/ 93.18."
          >
            {m(data.resumen.cuotaFija)}
          </Dato>
          <Dato etiqueta="TCEA" ayuda="Costo anual real para el cliente, sobre el precio contado. Ejemplo: 77.64 %.">
            {formatearPorcentajeApi(data.resumen.tceaPorcentaje)}
          </Dato>
          <Dato
            etiqueta="TIR diaria"
            ayuda="Tasa diaria que iguala las cuotas con el precio contado. Ejemplo: 0.0015972881."
          >
            {data.resumen.tirDiaria}
          </Dato>
        </dl>
      </Tarjeta>
      <Tarjeta titulo="Cronograma">
        <Tabla
          columnas={[
            'Cuota',
            'Vence',
            'Días financieros',
            'Saldo inicial',
            'Interés Compensatorio',
            'Amortización',
            'Cuota',
            'Saldo final',
            'Estado',
          ]}
          pie={
            <tr>
              <Celda colSpan={4}>Totales</Celda>
              <Celda derecha>{m(data.totales.interes)}</Celda>
              <Celda derecha>{m(data.totales.amortizacion)}</Celda>
              <Celda derecha>{m(data.totales.monto)}</Celda>
              <Celda colSpan={2} />
            </tr>
          }
        >
          {data.filas.map((f) => (
            <tr key={f.numero}>
              <Celda>{f.numero}</Celda>
              <Celda>{formatearFecha(f.vence)}</Celda>
              <Celda derecha>{f.diasPeriodo}</Celda>
              <Celda derecha>{m(f.saldoInicial)}</Celda>
              <Celda derecha>{m(f.interes)}</Celda>
              <Celda derecha>{m(f.amortizacion)}</Celda>
              <Celda derecha>{m(f.monto)}</Celda>
              <Celda derecha>{m(f.saldoFinal)}</Celda>
              <Celda>{f.estado && <Insignia estado={f.estado} />}</Celda>
            </tr>
          ))}
        </Tabla>
        <p className="mt-2 text-xs text-gray-500">
          Interés = Red(saldo inicial × [(1 + TEP)^(días/p) − 1]). {data.resumen.convencionCuotas === 'MES_30' ? 'Cada cuota mensual usa 30 días financieros; la gracia y el atraso usan días reales.' : 'Este cronograma conserva la convención de días reales con la que fue registrado.'}
          Amortización = cuota − interés. Saldo final = saldo inicial − amortización. La última cuota es el saldo pendiente más su interés, para terminar con saldo cero.
        </p>
      </Tarjeta>
      <Tarjeta titulo="Flujo de caja de la tienda">
        {!data.flujoCaja.cokVigenteCoincide && (
          <div className="mb-2">
            <Franja tipo="aviso">
              El COK de la tienda cambió después de esta venta. La TCEA y el VAN son los guardados.
            </Franja>
          </div>
        )}
        <FlujoCaja flujo={data.flujoCaja} moneda={moneda} />
      </Tarjeta>
    </>
  );
}
