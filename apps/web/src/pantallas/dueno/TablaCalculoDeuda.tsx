import type { Liquidacion, Moneda } from '../../api/tipos';
import { formatearFecha, formatearMonto, formatearTasa } from '../../lib/formato';
import { Celda, Tabla, Tarjeta } from '../../ui/base';

/**
 * Lo que se cobra el día del pago, en las cuatro líneas que pide el curso: capital, compensatorio hasta el
 * vencimiento, compensatorio de los días posteriores (o descuento si paga antes) y moratorio.
 */
export function TablaCalculoDeuda({ liquidacion: q, moneda, vencimiento }: {
  liquidacion: Liquidacion; moneda: Moneda; vencimiento: string;
}) {
  if (!q.tasasAplicadas || !q.detalleCompensatorio) return null;
  const { compensatoria: tc, moratoria: tm } = q.tasasAplicadas;
  const monto = (valor: string) => formatearMonto(valor, moneda);
  const li = q.lineas;
  const adelanto = li ? Number(li.ajusteInteres) < 0 : false;
  const factor = (dias: number) => <>[(1 + {tc.tep})<sup>{dias}/{tc.dias}</sup> − 1]</>;
  return (
    <Tarjeta titulo="Cálculo de la deuda total">
      <p className="mb-3 text-sm text-gray-600">
        Pago: {formatearFecha(q.fechaReal)} {q.horaReal} · fecha operativa {formatearFecha(q.fechaOperativaPago)} · vencimiento {formatearFecha(vencimiento)}.
        {' '}Tasa compensatoria {tc.tipo === 'NOMINAL' ? 'nominal' : 'efectiva'} {formatearTasa(tc.valor)} / {tc.plazo} días
        {tc.tipo === 'NOMINAL' && ` con capitalización cada ${tc.capitalizacion ?? 1} días`} → TEP {formatearTasa(tc.tep)} cada {tc.dias} días.
      </p>
      {li && (
        <div aria-live="polite" className="mb-4">
          <Tabla columnas={['Concepto', 'Importe']}
            pie={<tr><Celda>Deuda total al {formatearFecha(q.fechaOperativaPago)}</Celda><Celda derecha>{monto(li.total)}</Celda></tr>}>
            <tr><Celda>Capital</Celda><Celda derecha>{monto(li.capital)}</Celda></tr>
            <tr><Celda>Interés compensatorio hasta el vencimiento ({formatearFecha(li.fechaVencimiento)})</Celda><Celda derecha>{monto(li.interesAlVencimiento)}</Celda></tr>
            <tr>
              <Celda>{adelanto ? 'Descuento del compensatorio por pagar antes del vencimiento' : 'Interés compensatorio de los días posteriores al vencimiento'}</Celda>
              <Celda derecha>{monto(li.ajusteInteres)}</Celda>
            </tr>
            <tr>
              <Celda>Interés moratorio ({q.diasMora} días sobre {monto(li.baseMora)})</Celda>
              <Celda derecha>{monto(li.mora)}</Celda>
            </tr>
          </Tabla>
        </div>
      )}
      <Tabla columnas={['Partida', 'Base', 'Días', 'Cálculo', 'Interés']}>
        {q.detalleCompensatorio.map((i, k) => (
          <tr key={k}>
            <Celda>{i.esCuota ? 'Cuota' : 'Compra'} {k + 1}<p className="text-xs text-gray-500">desde {formatearFecha(i.fechaInicio)}</p></Celda>
            <Celda derecha>{monto(i.esCuota && i.baseMora ? i.baseMora : i.capital)}</Celda>
            <Celda derecha>{i.esCuota ? (i.diasAjuste ?? i.dias) : i.dias}</Celda>
            <Celda>
              {i.esCuota ? <>
                {monto(i.interesCronograma ?? '0')} del cronograma
                {(i.diasAjuste ?? 0) > 0 && <> + {monto(i.baseMora ?? i.capital)} × {factor(i.diasAjuste ?? 0)}</>}
                {(i.diasAjuste ?? 0) < 0 && <> − descuento: {monto(i.baseMora ?? i.capital)} × [1 − (1 + {tc.tep})<sup>−{-(i.diasAjuste ?? 0)}/{tc.dias}</sup>]</>}
              </> : <>{monto(i.capital)} × {factor(i.dias)}{i.interesAlVencimiento !== undefined && <p className="text-xs text-gray-500">al vencimiento ({i.diasAlVencimiento} días): {monto(i.interesAlVencimiento)}</p>}</>}
            </Celda>
            <Celda derecha>{monto(i.interes)}</Celda>
          </tr>
        ))}
        <tr>
          <Celda>Mora</Celda>
          <Celda derecha>{monto(li?.baseMora ?? q.imputacion.capital)}</Celda>
          <Celda derecha>{q.diasMora}</Celda>
          <Celda>{monto(li?.baseMora ?? q.imputacion.capital)} × [(1 + {tm.tasaDiaria})<sup>{q.diasMora}</sup> − 1] · moratoria {tm.tipo === 'NOMINAL' ? 'nominal' : 'efectiva'} {formatearTasa(tm.valor)}</Celda>
          <Celda derecha>{monto(q.mora)}</Celda>
        </tr>
      </Tabla>
      <p className="mt-2 text-xs text-gray-500">
        Compras: el compensatorio corre desde la compra hasta el pago y la mora se aplica al capital. Cuotas: la cuota completa sigue ganando compensatorio
        después de vencer y es la base de la mora; si se paga antes, se descuenta su interés de esos días. Tasas en tanto por uno; importes redondeados a 2 decimales.
      </p>
    </Tarjeta>
  );
}
