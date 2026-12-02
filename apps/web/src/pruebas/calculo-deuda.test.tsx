import { render, screen } from '@testing-library/react';
import { it, expect } from 'vitest';
import { TablaCalculoDeuda } from '../pantallas/dueno/TablaCalculoDeuda';
import type { Liquidacion } from '../api/tipos';

// Ejercicio de la clase del 01/12: S/ 136 del 13/11, vence el 26/11, se paga el 01/12.
const liquidacion: Liquidacion = {
  fechaReal: '2026-12-01', horaReal: '12:00:00', fechaOperativaPago: '2026-12-01',
  diasMora: 5, mora: '0.68', totalALaFecha: '138.48', disponibleDespues: '500.00',
  imputacion: { capital: '136.00', interes: '1.80', mora: '0.68' },
  lineas: {
    fechaVencimiento: '2026-11-26', capital: '136.00', interesAlVencimiento: '1.29', ajusteInteres: '0.51',
    baseMora: '136.00', mora: '0.68', total: '138.48',
  },
  detalleCompensatorio: [{
    fechaInicio: '2026-11-13', dias: 18, diasAlVencimiento: 13, capital: '136.00', baseMora: '136.00',
    interesAlVencimiento: '1.29', ajusteInteres: '0.51', interes: '1.80',
  }],
  tasasAplicadas: {
    compensatoria: { tipo: 'EFECTIVA', valor: '0.30', plazo: 360, capitalizacion: null, tep: '0.30', dias: 360 },
    moratoria: { tipo: 'NOMINAL', valor: '0.36', tasaDiaria: '0.001' },
  },
};

it('muestra las cuatro líneas de la deuda: capital, compensatorio al vencimiento, días adicionales y mora', () => {
  const { rerender } = render(<TablaCalculoDeuda liquidacion={liquidacion} moneda="PEN" vencimiento="2026-11-26" />);
  expect(screen.getAllByRole('table')).toHaveLength(2);
  expect(screen.getByText(/hasta el vencimiento/)).toBeInTheDocument();
  expect(screen.getByText(/días posteriores al vencimiento/)).toBeInTheDocument();
  expect(screen.getAllByText(/1\.29/).length).toBeGreaterThan(0);
  expect(screen.getAllByText(/0\.51/).length).toBeGreaterThan(0);
  expect(screen.getByText('18', { selector: 'td' })).toBeInTheDocument();
  expect(screen.getByText('5', { selector: 'td' })).toBeInTheDocument();
  expect(screen.getAllByText(/138\.48/).length).toBeGreaterThan(0);
  expect(screen.getByText(/moratoria nominal 36/i)).toBeInTheDocument();

  rerender(<TablaCalculoDeuda liquidacion={{
    ...liquidacion, lineas: { ...liquidacion.lineas!, ajusteInteres: '-0.40', mora: '0.00', total: '136.89' },
  }} moneda="PEN" vencimiento="2026-11-26" />);
  expect(screen.queryByText(/138\.48/)).toBeNull();
  expect(screen.getByText(/descuento del compensatorio por pagar antes/i)).toBeInTheDocument();
});
