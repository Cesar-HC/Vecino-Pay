import * as bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { ClientesService } from '../../src/clientes/clientes';
import { BdService } from '../../src/bd/bd.service';
import { RelojDePrueba } from '../apoyo/reloj-de-prueba';
import { LUIS } from '../apoyo/app';

it('crea la cuenta al registrar al cliente, sin generar código, y guarda solo el hash', async () => {
  const crearCuentaCliente = jest.fn().mockResolvedValue(71n);
  const create = jest
    .fn()
    .mockImplementation(({ data }) => ({
      id: 21n, estado: 'ACTIVO', ...data,
      ...Object.fromEntries(['limite_credito', 'valor_tasa', 'valor_tasa_mora', 'ted', 'ted_mora'].map(k => [k, new Prisma.Decimal(data[k])])),
    }));
  const auditar = jest.fn();
  const bd = {
    transaccionEnTienda: jest.fn().mockImplementation((_id, trabajo) =>
      trabajo({
        tiendaId: 1n,
        bd: { cliente: { findFirst: jest.fn().mockResolvedValue(null), create } },
        crearCuentaCliente,
        auditar,
      }),
    ),
  };
  const servicio = new ClientesService(
    bd as unknown as BdService,
    new RelojDePrueba('2026-09-22T10:00:00-05:00'),
  );
  const resultado = await servicio.crear(
    { perfil: 'DUENO', usuarioId: 2n, tiendaId: 1n },
    LUIS('12345678'),
  );
  expect(resultado.activado).toBe(true);
  expect(resultado).not.toHaveProperty('claveTemporal');
  expect(resultado).not.toHaveProperty('codigoActivacion');
  const [dni, nombre, hash] = crearCuentaCliente.mock.calls[0];
  expect(dni).toBe('12345678');
  expect(nombre).toBe('Luis Quispe');
  expect(await bcrypt.compare('Clave#2026', hash)).toBe(true);
  expect(create.mock.calls[0][0].data).toMatchObject({ usuario_id: 71n, codigo_activacion: null });
  expect(
    JSON.stringify(auditar.mock.calls, (_k, v) => (typeof v === 'bigint' ? String(v) : v)),
  ).not.toContain('Clave#2026');
});
