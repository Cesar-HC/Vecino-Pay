import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/api';
import type { Moneda } from '../../api/tipos';
import { formatearFecha, formatearMonto } from '../../lib/formato';
import { useSesion } from '../../sesion/Sesion';
import { Campo, Cargando, Celda, claseEntrada, Dato, Insignia, PanelError, Tabla, Tarjeta, Vacio } from '../../ui/base';

const TIPOS = { LISTADO: 'Listado emitido', COMPRA: 'Compra sin listado', CUOTA: 'Cuota sin listado', CREDITO: 'Resto del crédito en cuotas' } as const;

/**
 * "¿Cuánto me deben hoy?": la deuda de la tienda liquidada a una fecha, en general, por cliente y por producto.
 * El compensatorio corre hasta esa fecha y la mora solo desde cada vencimiento.
 */
export function D10DeudaGeneral() {
  const { sesion } = useSesion();
  const salud = useQuery({ queryKey: ['salud'], queryFn: api.salud });
  const [fecha, setFecha] = useState('');
  const [hora, setHora] = useState('');
  const [alcance, setAlcance] = useState<'VENCIDO' | 'TODO'>('VENCIDO');
  useEffect(() => {
    if (salud.data) {
      setFecha((f) => f || salud.data.fechaLima);
      setHora((h) => h || salud.data.horaLima.slice(0, 5));
    }
  }, [salud.data]);
  const deuda = useQuery({
    queryKey: ['deuda-general', sesion?.tienda?.id, fecha, hora, alcance],
    queryFn: () => api.deudaGeneral({ fecha, hora, alcance }),
    enabled: !!fecha && !!hora,
  });
  const d = deuda.data;
  const m = (x: string, moneda: Moneda) => formatearMonto(x, moneda);
  const columnas = ['Capital', 'Interés compensatorio', 'Interés moratorio', 'Total a pagar'];

  return (
    <>
      <h1 className="text-2xl font-bold text-vecino-oscuro">Deuda a la fecha</h1>
      <p className="text-sm text-gray-600">
        Cuánto deben pagar los clientes si pagan en la fecha elegida. El interés compensatorio corre desde la compra hasta ese día;
        el moratorio, solo desde el vencimiento. Los días se cuentan con el calendario real (octubre tiene 31, noviembre 30). Para cobrar, entra al cliente o al listado.
      </p>
      <Tarjeta titulo="¿A qué fecha?">
        <div className="grid gap-3 sm:grid-cols-3">
          <Campo etiqueta="Fecha de pago" ayuda="Los intereses se calculan hasta este día.">
            {(cid) => <input id={cid} type="date" className={claseEntrada} value={fecha} onChange={(e) => setFecha(e.target.value)} />}
          </Campo>
          <Campo etiqueta="Hora" ayuda="Hora de Lima. Después de las 17:00 cuenta como del día siguiente.">
            {(cid) => <input id={cid} type="time" step={60} className={claseEntrada} value={hora} onChange={(e) => setHora(e.target.value)} />}
          </Campo>
          <Campo etiqueta="Qué incluir" ayuda="Exigible: lo vencido y lo que vence ese mismo día. Todo: además lo que vence después y la cancelación de los créditos en cuotas.">
            {(cid) => (
              <select id={cid} className={claseEntrada} value={alcance} onChange={(e) => setAlcance(e.target.value as 'VENCIDO' | 'TODO')}>
                <option value="VENCIDO">Lo exigible a la fecha (vencido o vence ese día)</option>
                <option value="TODO">Toda la deuda (cancelación total)</option>
              </select>
            )}
          </Campo>
        </div>
      </Tarjeta>

      {(deuda.isLoading || !fecha) && <Cargando />}
      {deuda.error && <PanelError error={deuda.error} reintentar={deuda.refetch} />}
      {d && !d.obligaciones.length && <Tarjeta><Vacio texto={alcance === 'VENCIDO' ? 'No hay deuda vencida a esta fecha.' : 'No hay deuda pendiente.'} /></Tarjeta>}
      {d && !!d.obligaciones.length && (
        <>
          {d.general.map((g) => (
            <Tarjeta key={g.moneda} titulo={`En general (${g.moneda === 'USD' ? 'dólares' : 'soles'}) al ${formatearFecha(d.fechaOperativa)}`}>
              <dl className="grid gap-3 text-sm sm:grid-cols-6">
                <Dato etiqueta="Clientes">{g.clientes}</Dato>
                <Dato etiqueta="Obligaciones">{g.obligaciones}</Dato>
                <Dato etiqueta="Capital">{m(g.capital, g.moneda)}</Dato>
                <Dato etiqueta="Interés compensatorio">{m(g.interes, g.moneda)}</Dato>
                <Dato etiqueta="Interés moratorio">{m(g.mora, g.moneda)}</Dato>
                <Dato etiqueta="Total a pagar"><span className="text-lg font-bold text-vecino-oscuro">{m(g.total, g.moneda)}</span></Dato>
              </dl>
            </Tarjeta>
          ))}

          <Tarjeta titulo="Por cliente">
            <Tabla columnas={['Cliente', 'Obligaciones', 'Días de mora', ...columnas, '']}>
              {d.porCliente.map((c) => (
                <tr key={c.clienteId}>
                  <Celda>{c.cliente}<p className="text-xs text-gray-500">DNI {c.dni}</p></Celda>
                  <Celda derecha>{c.obligaciones}</Celda>
                  <Celda derecha>{c.diasMora}</Celda>
                  <Celda derecha>{m(c.capital, c.moneda)}</Celda>
                  <Celda derecha>{m(c.interes, c.moneda)}</Celda>
                  <Celda derecha>{m(c.mora, c.moneda)}</Celda>
                  <Celda derecha><b>{m(c.total, c.moneda)}</b></Celda>
                  <Celda><Link className="font-medium text-vecino-oscuro underline" to={`/dueno/clientes/${c.clienteId}/deuda`}>Ver y cobrar</Link></Celda>
                </tr>
              ))}
            </Tabla>
          </Tarjeta>

          <Tarjeta titulo="Por producto">
            <p className="mb-2 text-sm text-gray-600">Cada obligación se reparte entre los productos de su compra según su subtotal.</p>
            <Tabla columnas={['Producto', 'Compras', ...columnas]}>
              {d.porProducto.map((p) => (
                <tr key={`${p.codigo}-${p.moneda}`}>
                  <Celda>{p.nombre}<p className="text-xs text-gray-500">{p.codigo}</p></Celda>
                  <Celda derecha>{p.compras}</Celda>
                  <Celda derecha>{m(p.capital, p.moneda)}</Celda>
                  <Celda derecha>{m(p.interes, p.moneda)}</Celda>
                  <Celda derecha>{m(p.mora, p.moneda)}</Celda>
                  <Celda derecha><b>{m(p.total, p.moneda)}</b></Celda>
                </tr>
              ))}
            </Tabla>
          </Tarjeta>

          <Tarjeta titulo="Detalle por obligación">
            <Tabla columnas={['Cliente', 'Ticket', 'Origen', 'Vence', 'Estado', 'Días de mora', ...columnas]}>
              {d.obligaciones.map((o, k) => (
                <tr key={k}>
                  <Celda>{o.cliente}</Celda>
                  <Celda>{o.ticket}</Celda>
                  <Celda>{TIPOS[o.tipo]}<p className="text-xs text-gray-500">{o.referencia}</p></Celda>
                  <Celda>{formatearFecha(o.vence)}</Celda>
                  <Celda><Insignia estado={o.vencido ? 'VENCIDO' : 'PENDIENTE'} etiqueta={o.vencido ? 'VENCIDO' : o.vence === d.fechaOperativa ? 'VENCE HOY' : 'POR VENCER'} /></Celda>
                  <Celda derecha>{o.diasMora}</Celda>
                  <Celda derecha>{m(o.capital, o.moneda)}</Celda>
                  <Celda derecha>{m(o.interes, o.moneda)}</Celda>
                  <Celda derecha>{m(o.mora, o.moneda)}</Celda>
                  <Celda derecha><b>{m(o.total, o.moneda)}</b></Celda>
                </tr>
              ))}
            </Tabla>
          </Tarjeta>
        </>
      )}
    </>
  );
}
