import type { SeguimientoPago } from '../../api/tipos';
import { formatearFecha, formatearMonto, formatearTasa, formatearTasaResumida } from '../../lib/formato';
import { Celda, Franja, Tabla } from '../../ui/base';
import { Ecuacion, fila, fraccion, numero as n, operador as op, parentesis, potencia, simbolo as v, subindice as sub, textoMatematico as txt } from '../../ui/Ecuacion';

export function ProcedimientoPago({ pago: r }: { pago: SeguimientoPago }) {
  const q = r.desglose;
  const tc = q?.tasasAplicadas?.compensatoria;
  const tm = q?.tasasAplicadas?.moratoria;
  const m = (valor: string) => formatearMonto(valor, r.moneda);
  const simbolica = fila(sub('I', 'c'), op('='), v('C'), op('×'), parentesis(fila(
    potencia(parentesis(fila(n(1), op('+'), sub('i', 'c'))), fraccion(sub('d', 'c'), v('p'))), op('−'), n(1),
  )));
  return <div className="space-y-5">
    <section>
      <h3 className="mb-2 text-base font-semibold">1. Datos del cálculo</h3>
      <Tabla columnas={['Concepto', 'Valor']}>
        <tr><Celda>Cliente</Celda><Celda>{r.cliente} · DNI {r.dni}</Celda></tr>
        <tr><Celda>Estado</Celda><Celda>{r.estado === 'PAGADO' ? 'Finalizado: importes registrados' : 'En curso: estimación a la fecha indicada'}</Celda></tr>
        <tr><Celda>Capital</Celda><Celda>{m(r.capital)}</Celda></tr>
        <tr><Celda>Fecha de inicio</Celda><Celda>{formatearFecha(r.fechaInicio)}</Celda></tr>
        <tr><Celda>Vencimiento</Celda><Celda>{formatearFecha(r.fechaVencimiento)}</Celda></tr>
        <tr><Celda>Fecha de pago</Celda><Celda>{r.fechaPago ? formatearFecha(r.fechaPago) : 'Pendiente de pago'}</Celda></tr>
        <tr><Celda>Fecha efectiva usada en el cálculo</Celda><Celda>{r.fechaCalculo ? formatearFecha(r.fechaCalculo) : 'No disponible'}{q && ` · hora declarada ${q.horaReal}`}</Celda></tr>
        <tr><Celda>Días compensatorios por compra / adicionales por cuota</Celda><Celda>{r.diasCompensatorios.join(', ')}</Celda></tr>
        <tr><Celda>Días de mora</Celda><Celda>{r.diasMora}</Celda></tr>
        {tc && <tr><Celda>Tasa compensatoria pactada</Celda><Celda>{tc.tipo === 'NOMINAL' ? 'Nominal' : 'Efectiva'} {formatearTasaResumida(tc.valor)} / {tc.plazo} días{tc.tipo === 'NOMINAL' && ` · capitalización cada ${tc.capitalizacion ?? 1} días`}</Celda></tr>}
        {tm && <tr><Celda>Tasa moratoria pactada</Celda><Celda>{tm.tipo === 'NOMINAL' ? 'Nominal' : 'Efectiva'} {formatearTasaResumida(tm.valor)} · equivalente diaria {formatearTasa(tm.tasaDiaria)}</Celda></tr>}
      </Tabla>
    </section>
    {!q && <Franja tipo="aviso">Este pago es anterior al guardado del procedimiento. Se muestran los importes registrados; sus tasas históricas no están disponibles y no se reemplazan por las tasas actuales.</Franja>}
    {q && tc && tm && <>
      <section className="space-y-3">
        <h3 className="text-base font-semibold">2. Tasas efectivas utilizadas</h3>
        {tc.tipo === 'NOMINAL' && <>
          <Ecuacion etiqueta="Conversión de tasa nominal a efectiva por período">{fila(sub('i', 'c'), op('='), fraccion(v('j'), fraccion(v('p'), v('c'))), op('='), fraccion(n(tc.valor), fraccion(n(tc.plazo), n(tc.capitalizacion ?? 1))), op('='), n(tc.tep))}</Ecuacion>
        </>}
        <Ecuacion etiqueta="Tasa compensatoria efectiva y duración de su período">{fila(sub('i', 'c'), op('='), n(tc.tep), op(';'), v('p'), op('='), n(tc.dias), txt(' días'))}</Ecuacion>
        <Ecuacion etiqueta="Tasa moratoria efectiva diaria">{fila(sub('i', 'm,d'), op('='), n(tm.tasaDiaria))}</Ecuacion>
        <p className="text-sm text-gray-600">Se usa la tasa diaria equivalente guardada para la mora. Las tasas de las fórmulas están en tanto por uno; los importes se redondean a dos decimales.</p>
      </section>
      <section className="space-y-3">
        <h3 className="text-base font-semibold">3. Interés compensatorio hasta el pago</h3>
        <Ecuacion etiqueta="Fórmula del interés compensatorio">{simbolica}</Ecuacion>
        {q.detalleCompensatorio?.map((i, indice) => <div key={indice} className="space-y-2 rounded-xl border border-gray-200 p-3">
          <p className="text-sm font-medium">{i.esCuota ? 'Cuota' : 'Compra'} {indice + 1} · capital {m(i.capital)}{i.esCuota && ' · se conserva el interés del cronograma y se agrega el del atraso'}</p>
          <Ecuacion etiqueta={`Días compensatorios ${indice + 1}`}>{fila(sub('d', 'c'), op('='),
            ...(i.esCuota ? [v('max'), parentesis(fila(txt(formatearFecha(q.fechaOperativaPago)), op('−'), txt(formatearFecha(i.fechaInicio)), op(','), n(0)))] :
              [txt(formatearFecha(q.fechaOperativaPago)), op('−'), txt(formatearFecha(i.fechaInicio))]),
            op('='), n(i.dias), txt(' días'))}</Ecuacion>
          {i.esCuota && (i.diasAjuste ?? 0) < 0 ? <Ecuacion etiqueta={`Interés de la cuota pagada antes ${indice + 1}`}>{fila(
            sub('I', 'c'), op('='), n(i.interesCronograma ?? '0'), op('−'), n(i.baseMora ?? i.capital), op('×'),
            parentesis(fila(n(1), op('−'), potencia(parentesis(fila(n(1), op('+'), n(tc.tep))), fraccion(n(String(i.diasAjuste)), n(tc.dias))))),
            op('='), n(i.interes),
          )}</Ecuacion> : <Ecuacion etiqueta={`Interés compensatorio calculado ${indice + 1}`}>{fila(
            sub('I', 'c'), op('='), ...(i.esCuota && i.interesCronograma ? [n(i.interesCronograma), op('+')] : []),
            n(i.esCuota ? (i.baseMora ?? i.capital) : i.capital), op('×'), parentesis(fila(potencia(parentesis(fila(n(1), op('+'), n(tc.tep))), fraccion(n(i.dias), n(tc.dias))), op('−'), n(1))),
            op('='), n(i.interes),
          )}</Ecuacion>}
          {!i.esCuota && i.interesAlVencimiento !== undefined && <p className="text-sm text-gray-600">
            Hasta el vencimiento ({i.diasAlVencimiento} días): {m(i.interesAlVencimiento)} · {Number(i.ajusteInteres) < 0 ? 'descuento por pagar antes' : 'días posteriores al vencimiento'}: {m(i.ajusteInteres ?? '0')}
          </p>}
        </div>)}
      </section>
      <section className="space-y-3">
        <h3 className="text-base font-semibold">4. Interés moratorio sobre lo vencido</h3>
        <Ecuacion etiqueta="Fórmula del interés moratorio">{fila(sub('I', 'm'), op('='), v('C'), op('×'), parentesis(fila(potencia(parentesis(fila(n(1), op('+'), sub('i', 'm,d'))), sub('d', 'm')), op('−'), n(1))))}</Ecuacion>
        <Ecuacion etiqueta="Días de mora calculados">{fila(sub('d', 'm'), op('='), v('max'), parentesis(fila(txt(formatearFecha(q.fechaOperativaPago)), op('−'), txt(formatearFecha(r.fechaVencimiento)), op(','), n(0))), op('='), n(r.diasMora), txt(' días'))}</Ecuacion>
        <Ecuacion etiqueta="Interés moratorio calculado">{fila(sub('I', 'm'), op('='), n(q.lineas?.baseMora ?? r.capital), op('×'), parentesis(fila(potencia(parentesis(fila(n(1), op('+'), n(tm.tasaDiaria))), n(r.diasMora)), op('−'), n(1))), op('='), n(r.mora))}</Ecuacion>
      </section>
    </>}
    <section className="space-y-3">
      <h3 className="text-base font-semibold">5. Deuda total {r.estado === 'PAGADO' ? 'pagada' : 'a pagar'}</h3>
      <Ecuacion etiqueta="Fórmula de la deuda total">{fila(v('T'), op('='), v('C'), op('+'), sub('I', 'c'), op('+'), sub('I', 'm'))}</Ecuacion>
      <Ecuacion etiqueta="Deuda total calculada">{fila(v('T'), op('='), n(r.capital), op('+'), n(r.interes), op('+'), n(r.mora), op('='), n(r.total))}</Ecuacion>
      <p className="text-right text-xl font-bold text-vecino-oscuro">{m(r.total)}</p>
    </section>
  </div>;
}
