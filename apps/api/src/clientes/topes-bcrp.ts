import { Dec, TasaPactada, teaDePactada } from '@vecinopay/finance';
import { ErrorNegocio } from '../comun/error-negocio';

// TEA en tanto por uno. Actualizar esta tabla con cada publicación semestral.
// Fuentes: BCRP, series PD38032DD (MN) y PD38033DD (ME), Circular 0008-2021-BCRP.
// El periodo operativo actual termina en enero por configuracion del proyecto.
const VIGENCIAS = [
  { desde: '2026-05-01', hasta: '2026-10-31', PEN: '1.1413', USD: '0.9984' },
  { desde: '2026-11-01', hasta: '2027-01-31', PEN: '1.1468', USD: '1.0314' },
];

export function obtenerTopeBcrp(moneda: string, fecha: string, mora = false) {
  const vigencia = VIGENCIAS.find(v => v.desde <= fecha && fecha <= v.hasta);
  if (!vigencia || (moneda !== 'PEN' && moneda !== 'USD')) {
    throw new ErrorNegocio(422, 'TOPE_BCRP_NO_DISPONIBLE', 'Falta actualizar los topes del BCRP para la fecha y moneda de la operación.');
  }
  const tope = new Dec(vigencia[moneda]).times(mora ? '0.15' : '1');
  return { tope, desde: vigencia.desde, hasta: vigencia.hasta };
}

export function validarTopeAnual(tasaAnual: Dec, moneda: string, fecha: string, mora = false) {
  const { tope, ...vigencia } = obtenerTopeBcrp(moneda, fecha, mora);
  if (tasaAnual.gt(tope)) {
    throw new ErrorNegocio(422, mora ? 'TASA_MORA_TOPE_BCRP' : 'TASA_TOPE_BCRP',
      `La tasa ${mora ? 'moratoria' : 'compensatoria'} supera el tope del BCRP de ${tope.times(100).toFixed(4)} % efectivo anual en ${moneda === 'PEN' ? 'soles' : 'dólares'} (vigente del ${vigencia.desde} al ${vigencia.hasta}).`);
  }
}

export function validarTopeBcrp(tasa: TasaPactada, moneda: string, fecha: string, mora = false) {
  validarTopeAnual(teaDePactada(tasa), moneda, fecha, mora);
}
