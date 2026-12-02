import { render, screen } from '@testing-library/react';
import { it, expect } from 'vitest';
import { TablaCalculoDeuda } from '../pantallas/dueno/TablaCalculoDeuda';
import type { Liquidacion } from '../api/tipos';

it('muestra las tasas realmente aplicadas, los días y el total del ejercicio', () => {
  const liquidacion: Liquidacion = {
    fechaReal: '2026-12-01', horaReal: '12:00:00', fechaOperativaPago: '2026-12-01',
    diasMora: 5, mora: '0.68', totalALaFecha: '138.48', disponibleDespues: '500.00',
    imputacion: { capital: '136.00', interes: '1.80', mora: '0.68' },
    detalleCompensatorio: [{ fechaInicio: '2026-11-13', dias: 18, capital: '136.00', interes: '1.80' }],
    tasasAplicadas: {
      compensatoria: { tipo: 'EFECTIVA', valor: '0.30', plazo: 360, capitalizacion: null, tep: '0.30', dias: 360 },
      moratoria: { tipo: 'NOMINAL', valor: '0.36', tasaDiaria: '0.001' },
    },
  };
  const { rerender } = render(<TablaCalculoDeuda liquidacion={liquidacion} moneda="PEN" vencimiento="2026-11-26" />);
  expect(screen.getByRole('table')).toBeInTheDocument();
  expect(screen.getByText('18')).toBeInTheDocument();
  expect(screen.getByText('5', { selector: 'td' })).toBeInTheDocument();
  expect(screen.getByText(/1\.80/)).toBeInTheDocument();
  expect(screen.getByText(/0\.68/)).toBeInTheDocument();
  expect(screen.getByText(/138\.48/)).toBeInTheDocument();
  expect(screen.getByText(/nominal 36/i)).toBeInTheDocument();
  rerender(<TablaCalculoDeuda liquidacion={{ ...liquidacion, totalALaFecha: '138.72', diasMora: 6 }} moneda="PEN" vencimiento="2026-11-26" />);
  expect(screen.queryByText(/138\.48/)).toBeNull();
  expect(screen.getByText(/138\.72/)).toBeInTheDocument();
});
