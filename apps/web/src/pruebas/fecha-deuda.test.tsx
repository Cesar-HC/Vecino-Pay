import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { api } from '../api/api';
import type { DeudaCliente } from '../api/tipos';
import { D09DeudaCliente } from '../pantallas/dueno/D09DeudaCliente';

vi.mock('../sesion/Sesion', () => ({ useSesion: () => ({ sesion: { tienda: { id: '1' } } }) }));
afterEach(() => vi.restoreAllMocks());

it('mantiene la fecha editable al borrar, recalcular y recibir un error; impide pagar importes anteriores', async () => {
  const datos = {
    cliente: { nombre: 'Cliente', dni: '12345678', moneda: 'PEN' }, fechaOperativa: '2026-12-03',
    tasas: { compensatoria: { tipo: 'EFECTIVA', valor: '0.30', plazo: 360, tep: '0.30', dias: 360 },
      moratoria: { tipo: 'EFECTIVA', valor: '0.15', tasaDiaria: '0.0004' } },
    listados: [], compras: [], creditos: [{ id: '10', ticket: 'T-10', cuotasPendientes: 3, numCuotas: 3,
      proximaCuota: null, sumaCuotasPendientes: '112.39', cuotasVencidas: [], cancelable: true, motivo: null,
      cancelacion: { saldo: '105.50', interes: '0.00', total: '105.50', dias: 0, enGracia: true } }],
    totales: { capital: '105.50', interes: '0.00', mora: '0.00', total: '105.50' },
  } as unknown as DeudaCliente;
  vi.spyOn(api, 'salud').mockResolvedValue({ fechaLima: '2026-12-03', horaLima: '12:00:00' } as Awaited<ReturnType<typeof api.salud>>);
  const consultar = vi.spyOn(api, 'deudaCliente').mockResolvedValueOnce(datos);
  const pagar = vi.spyOn(api, 'pagoAnticipado');
  let resolver!: (d: DeudaCliente) => void;
  consultar.mockImplementation(() => new Promise(resolve => { resolver = resolve; }));
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/clientes/1/deuda']}><Routes>
      <Route path="/clientes/:id/deuda" element={<D09DeudaCliente />} />
    </Routes></MemoryRouter>
  </QueryClientProvider>);
  await userEvent.click(await screen.findByLabelText('Cancelar T-10'));
  const boton = screen.getByRole('button', { name: /Registrar pago de/ });
  expect(boton).toBeEnabled();
  const fecha = screen.getByLabelText('Fecha de pago');
  fecha.focus();
  fireEvent.change(fecha, { target: { value: '' } });
  expect(fecha).toHaveFocus();
  expect(screen.getByLabelText('Fecha de pago')).toBe(fecha);
  expect(boton).toBeDisabled();
  await screen.findByText(/Completa una fecha y hora/);
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 450)); });
  expect(consultar).toHaveBeenCalledTimes(1);
  fireEvent.change(fecha, { target: { value: '2026-12-04' } });
  fireEvent.change(fecha, { target: { value: '2026-12-05' } });
  await waitFor(() => expect(consultar).toHaveBeenLastCalledWith('1', '2026-12-05', '12:00'));
  expect(consultar).toHaveBeenCalledTimes(2);
  expect(screen.getByLabelText('Fecha de pago')).toBe(fecha);
  expect(fecha).toHaveFocus();
  expect(boton).toBeDisabled();
  await act(async () => { resolver({ ...datos, fechaOperativa: '2026-12-05' }); });
  await waitFor(() => expect(boton).toBeEnabled());
  consultar.mockRejectedValue(new Error('Error de prueba'));
  fireEvent.change(fecha, { target: { value: '2026-12-06' } });
  await screen.findByRole('alert');
  expect(screen.getByLabelText('Fecha de pago')).toBeInTheDocument();
  expect(pagar).not.toHaveBeenCalled();
});
