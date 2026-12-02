import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { api } from '../api/api';
import type { SeguimientoPago } from '../api/tipos';
import { SeguimientoPagos } from '../pantallas/dueno/SeguimientoPagos';
import { ProcedimientoPago } from '../pantallas/dueno/ProcedimientoPago';
import { ComprasSinListado } from '../pantallas/dueno/ComprasSinListado';

vi.mock('../sesion/Sesion', () => ({ useSesion: () => ({ sesion: { tienda: { id: '1' } } }) }));

const ejemplo: SeguimientoPago = {
  id: '1', numero: 'EC-001', clienteId: '2', cliente: 'Luis Quispe', dni: '12345678', moneda: 'PEN', estado: 'PAGADO',
  fechaInicio: '2026-11-13', fechaVencimiento: '2026-11-26', fechaPago: '2026-12-01', fechaCalculo: '2026-12-01',
  diasCompensatorios: [18], diasMora: 5, capital: '136.00', interes: '1.80', mora: '0.68', total: '138.48', historicoDisponible: true,
  desglose: {
    fechaReal: '2026-12-01', horaReal: '12:00:00', fechaOperativaPago: '2026-12-01', diasMora: 5,
    mora: '0.68', totalALaFecha: '138.48', imputacion: { capital: '136.00', interes: '1.80', mora: '0.68' },
    detalleCompensatorio: [{ esCuota: false, fechaInicio: '2026-11-13', dias: 18, capital: '136.00', interes: '1.80' }],
    tasasAplicadas: {
      compensatoria: { tipo: 'EFECTIVA', valor: '0.30', plazo: 360, capitalizacion: null, tep: '0.30', dias: 360 },
      moratoria: { tipo: 'NOMINAL', valor: '0.36', tasaDiaria: '0.001' },
    },
  },
};

it('abre el procedimiento con datos, fracciones y exponentes MathML y aplica filtros', async () => {
  const clientes = vi.spyOn(api, 'clientes').mockResolvedValue({ items: [{ id: '2', nombres: 'Luis', apellidos: 'Quispe', dni: '12345678' } as Awaited<ReturnType<typeof api.cliente>>], total: 1 });
  const consultar = vi.spyOn(api, 'seguimientoPagos').mockResolvedValue({ items: [ejemplo], total: 1 });
  const programadas = vi.spyOn(api, 'compras').mockResolvedValue({ items: [], total: 0 });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={queryClient}><MemoryRouter><SeguimientoPagos /></MemoryRouter></QueryClientProvider>);
  await screen.findByRole('option', { name: /Luis Quispe/ });
  await userEvent.selectOptions(screen.getByLabelText('Cliente'), '2');
  await waitFor(() => expect(consultar).toHaveBeenLastCalledWith(expect.objectContaining({ clienteId: '2' })));
  expect(screen.getByRole('button', { name: 'Desplegar deuda total y productos' })).toBeInTheDocument();
  await waitFor(() => expect(programadas).toHaveBeenLastCalledWith(expect.objectContaining({ clienteId: '2' })));
  await userEvent.click(await screen.findByRole('button', { name: 'Ver procedimiento' }));
  const dialogo = screen.getByRole('dialog');
  expect(dialogo.querySelector('math')?.namespaceURI).toBe('http://www.w3.org/1998/Math/MathML');
  expect(dialogo.querySelector('mfrac')).not.toBeNull();
  expect(dialogo.querySelector('msup')).not.toBeNull();
  expect(screen.getByText('1. Datos del cálculo')).toBeInTheDocument();
  expect(screen.getByText('3. Interés compensatorio hasta el pago')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
  await userEvent.selectOptions(screen.getByLabelText('Estado'), 'PAGADO');
  await userEvent.type(screen.getByLabelText('Cliente o DNI'), '12345678');
  await waitFor(() => expect(consultar).toHaveBeenLastCalledWith(expect.objectContaining({ texto: '12345678', estadoSeguimiento: 'PAGADO', pagina: 1 })));
  await userEvent.selectOptions(screen.getByLabelText('Filtrar fechas de'), 'INICIO');
  await userEvent.type(screen.getByLabelText('Desde'), '2026-11-01');
  await userEvent.type(screen.getByLabelText('Hasta'), '2026-12-01');
  const esperados = { clienteId: '2', texto: '12345678', estadoSeguimiento: 'PAGADO', tipoFecha: 'INICIO', desde: '2026-11-01', hasta: '2026-12-01' };
  await waitFor(() => expect(consultar).toHaveBeenLastCalledWith(expect.objectContaining(esperados)));
  const deuda = vi.spyOn(api, 'deudaGeneral').mockResolvedValue({ fechaOperativa: '2026-12-01', hora: '17:00', obligaciones: [], general: [], porCliente: [], porProducto: [] } as unknown as Awaited<ReturnType<typeof api.deudaGeneral>>);
  await userEvent.click(screen.getByRole('button', { name: 'Desplegar deuda total y productos' }));
  await waitFor(() => expect(deuda).toHaveBeenLastCalledWith(expect.objectContaining({ ...esperados, fecha: '2026-12-01', hora: '17:00' })));
  await userEvent.selectOptions(screen.getByLabelText('Estado'), 'VENCIDO');
  await userEvent.selectOptions(screen.getByLabelText('Filtrar fechas de'), 'VENCIMIENTO');
  await waitFor(() => expect(deuda).toHaveBeenLastCalledWith(expect.objectContaining({ estadoSeguimiento: 'VENCIDO', tipoFecha: 'VENCIMIENTO' })));
  await userEvent.selectOptions(screen.getByLabelText('Estado'), 'EN_CURSO');
  await userEvent.selectOptions(screen.getByLabelText('Filtrar fechas de'), 'PAGO');
  await waitFor(() => expect(consultar).toHaveBeenLastCalledWith(expect.objectContaining({ estadoSeguimiento: 'EN_CURSO', tipoFecha: 'PAGO' })));
  await userEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
  await waitFor(() => expect(deuda).toHaveBeenLastCalledWith(expect.objectContaining({ clienteId: undefined, texto: undefined, estadoSeguimiento: undefined, desde: undefined, hasta: undefined, tipoFecha: 'VENCIMIENTO' })));
  deuda.mockRestore();
  consultar.mockRestore();
  programadas.mockRestore();
  clientes.mockRestore();
});

it('muestra compras confirmadas aunque todavía no tengan listado y enlaza el cronograma de cuotas', async () => {
  const base = { id: '50', ticket: 'T-000050', clienteId: '2', cliente: 'Luis Quispe', dni: '12345678', moneda: 'PEN' as const,
    fechaHora: '2026-12-01T12:00:00', fechaOperativa: '2026-12-01', montoLista: '136.00', montoContado: '100.00',
    fechaCorte: '2026-12-14', fechaPago: '2026-12-15', numCuotas: null, tceaPorcentaje: null, cuotaFija: null, van: null, estado: 'PENDIENTE' };
  const consultar = vi.spyOn(api, 'compras').mockResolvedValue({ items: [
    { ...base, modalidad: 'FIN_MES' },
    { ...base, id: '51', ticket: 'T-000051', modalidad: 'CUOTAS' },
  ], total: 2 });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter><ComprasSinListado /></MemoryRouter></QueryClientProvider>);
  expect(await screen.findByText('T-000050')).toBeInTheDocument();
  expect(screen.getByText('Esperando emisión del listado')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Ver cronograma' })).toHaveAttribute('href', '/dueno/cronogramas/51');
  expect(consultar).toHaveBeenCalledWith(expect.objectContaining({ porListar: 'SI', estado: 'PENDIENTE' }));
  consultar.mockRestore();
});

it('no inventa tasas históricas cuando un pago antiguo no tiene procedimiento guardado', () => {
  const { container } = render(<ProcedimientoPago pago={{ ...ejemplo, desglose: null, historicoDisponible: false }} />);
  expect(screen.getByText(/sus tasas históricas no están disponibles/)).toBeInTheDocument();
  expect(container.querySelector('mfrac')).toBeNull();
  expect(screen.getByText('5. Deuda total pagada')).toBeInTheDocument();
});
