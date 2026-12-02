import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/api';
import { formatearFecha, formatearMonto } from '../../lib/formato';
import { useSesion } from '../../sesion/Sesion';
import { Boton, Celda, PanelError, Tabla, Tarjeta } from '../../ui/base';

export function ComprasSinListado({ clienteId, texto, desde, hasta, tipoFecha = 'VENCIMIENTO' }: {
  clienteId?: string; texto?: string; desde?: string; hasta?: string; tipoFecha?: string;
}) {
  const { sesion } = useSesion();
  const [pagina, setPagina] = useState(1);
  const compras = useQuery({
    queryKey: ['compras-programadas', sesion?.tienda?.id, clienteId, texto, desde, hasta, tipoFecha, pagina],
    queryFn: () => api.compras({ estado: 'PENDIENTE', porListar: 'SI', clienteId: clienteId || undefined, texto: texto || undefined,
      desde: desde || undefined, hasta: hasta || undefined, tipoFecha, pagina, tamano: 10 }),
    refetchInterval: 30000,
  });
  if (compras.error) return <PanelError error={compras.error} reintentar={compras.refetch} />;
  if (!compras.data?.items.length) return null;
  return <Tarjeta titulo="Compras registradas pendientes de listado">
    <p className="mb-3 text-sm text-gray-600">Estas compras ya están guardadas. Su listado se emite al llegar el corte; los cortes de fechas anteriores se recuperan automáticamente. Las compras en cuotas ya tienen su cronograma disponible.</p>
    <Tabla columnas={['Ticket', 'Cliente', 'Modalidad', 'Inicio', 'Próximo corte', 'Vencimiento', 'Capital', 'Seguimiento']}>
      {compras.data.items.map(c => <tr key={c.id}>
        <Celda>{c.ticket}</Celda><Celda>{c.cliente}<p className="text-xs text-gray-500">DNI {c.dni}</p></Celda>
        <Celda>{c.modalidad === 'CUOTAS' ? 'En cuotas' : 'Pago único'}</Celda>
        <Celda>{formatearFecha(c.fechaOperativa)}</Celda>
        <Celda>{formatearFecha(c.proximoCortePendiente ?? c.fechaCorte)}</Celda>
        <Celda>{formatearFecha(c.proximoVencimiento ?? c.fechaPago)}</Celda>
        <Celda derecha>{formatearMonto(c.montoLista, c.moneda)}</Celda>
        <Celda>{c.modalidad === 'CUOTAS' ? <Link className="font-medium text-vecino-oscuro underline" to={`/dueno/cronogramas/${c.id}`}>Ver cronograma</Link> : <span className="text-sm text-gray-600">Esperando emisión del listado</span>}</Celda>
      </tr>)}
    </Tabla>
    <div className="mt-3 flex items-center justify-between gap-3 text-sm"><span>{compras.data.total} compras pendientes · página {pagina}</span>
      <div className="flex gap-2"><Boton variante="secundario" disabled={pagina <= 1 || compras.isFetching} onClick={() => setPagina(p => p - 1)}>Programadas anteriores</Boton><Boton variante="secundario" disabled={pagina * 10 >= compras.data.total || compras.isFetching} onClick={() => setPagina(p => p + 1)}>Programadas siguientes</Boton></div>
    </div>
  </Tarjeta>;
}
