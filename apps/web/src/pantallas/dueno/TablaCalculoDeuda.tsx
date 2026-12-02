import type { Liquidacion, Moneda } from '../../api/tipos';
import { formatearFecha, formatearMonto, formatearTasa } from '../../lib/formato';
import { Celda, Tabla, Tarjeta } from '../../ui/base';

export function TablaCalculoDeuda({ liquidacion: q, moneda, vencimiento }: {
  liquidacion: Liquidacion; moneda: Moneda; vencimiento: string;
}) {
  if (!q.tasasAplicadas || !q.detalleCompensatorio) return null;
  const { compensatoria: tc, moratoria: tm } = q.tasasAplicadas;
  const monto = (valor: string) => formatearMonto(valor, moneda);
  return (
    <Tarjeta titulo="Cálculo de la deuda total">
      <p className="mb-3 text-sm text-gray-600">
        Pago: {formatearFecha(q.fechaReal)} {q.horaReal} · fecha operativa: {formatearFecha(q.fechaOperativaPago)}.
        {' '}El compensatorio llega hasta el pago. La mora usa solo los días posteriores al vencimiento y se aplica al capital.
      </p>
      <div aria-live="polite">
        <Tabla columnas={['Concepto', 'Capital base', 'Período', 'Días', 'Tasa aplicada', 'Cálculo', 'Importe']}
          pie={<tr><Celda colSpan={6}>Deuda total: capital + interés compensatorio + interés moratorio</Celda><Celda derecha>{monto(q.totalALaFecha)}</Celda></tr>}>
          <tr>
            <Celda>Capital pendiente</Celda><Celda derecha>{monto(q.imputacion.capital)}</Celda>
            <Celda>—</Celda><Celda>—</Celda><Celda>—</Celda><Celda>Capital de las compras y cuotas incluidas</Celda>
            <Celda derecha>{monto(q.imputacion.capital)}</Celda>
          </tr>
          {q.detalleCompensatorio.map((i, indice) => (
            <tr key={indice}>
              <Celda>Compensatorio · {i.esCuota ? 'cuota' : 'compra'} {indice + 1}</Celda>
              <Celda derecha>{monto(i.capital)}</Celda>
              <Celda>{formatearFecha(i.fechaInicio)} → {formatearFecha(q.fechaOperativaPago)}{i.esCuota && <p className="text-xs text-gray-500">Días adicionales al cronograma</p>}</Celda>
              <Celda derecha>{i.dias}</Celda>
              <Celda>
                {tc.tipo === 'NOMINAL' ? 'Nominal' : 'Efectiva'} {formatearTasa(tc.valor)} / {tc.plazo} días
                <p className="text-xs text-gray-500">Equivalente efectiva: {formatearTasa(tc.tep)} / {tc.dias} días</p>
              </Celda>
              <Celda>
                {i.esCuota && i.interesCronograma && <span>{monto(i.interesCronograma)} del cronograma + </span>}
                {monto(i.capital)} × [(1 + {tc.tep})<sup>{i.dias}/{tc.dias}</sup> − 1]
              </Celda>
              <Celda derecha>{monto(i.interes)}</Celda>
            </tr>
          ))}
          <tr>
            <Celda>Interés moratorio</Celda><Celda derecha>{monto(q.imputacion.capital)}</Celda>
            <Celda>{formatearFecha(vencimiento)} → {formatearFecha(q.fechaOperativaPago)}</Celda>
            <Celda derecha>{q.diasMora}</Celda>
            <Celda>{formatearTasa(tm.tasaDiaria)} efectiva diaria<p className="text-xs text-gray-500">Pactada: {tm.tipo === 'NOMINAL' ? 'nominal' : 'efectiva'} {formatearTasa(tm.valor)}</p></Celda>
            <Celda>{monto(q.imputacion.capital)} × [(1 + {tm.tasaDiaria})<sup>{q.diasMora}</sup> − 1]</Celda>
            <Celda derecha>{monto(q.imputacion.mora)}</Celda>
          </tr>
        </Tabla>
      </div>
      <p className="mt-2 text-xs text-gray-500">Las tasas de las fórmulas están expresadas en tanto por uno. El interés se redondea a dos decimales por compra; la mora se calcula sobre el capital total.</p>
    </Tarjeta>
  );
}
