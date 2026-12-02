import { dniUnico, LUIS, Prueba } from '../apoyo/app';

jest.setTimeout(120000);

const p = new Prueba();
let admin: string;

beforeAll(async () => {
  await p.iniciar();
  admin = await p.admin();
});

afterAll(async () => { await p.cerrar(); });

it('la baja de usuario revoca su token y bloquea nuevos ingresos; reactivar permite entrar', async () => {
  const tienda = await p.crearTienda('Baja de usuario', admin, await p.rosa());
  const usuario = (await p.get('/auth/yo', tienda.token).expect(200)).body.usuario;
  await p.patch(`/usuarios/${usuario.id}/estado`, admin, { estado: 'INACTIVO' }).expect(200);
  await p.get('/productos', tienda.token).expect(401);
  await p.post('/auth/login', undefined, { username: tienda.usuarioDueno, password: tienda.clave, perfil: 'DUENO' }).expect(401);
  expect((await p.get(`/usuarios?texto=${tienda.usuarioDueno}`, admin).expect(200)).body.items[0].estado).toBe('INACTIVO');
  expect(await p.bd.auditoria.count({ where: { tabla: 'usuario', registro_id: BigInt(usuario.id), accion: 'BAJA' } })).toBe(1);
  await p.patch(`/usuarios/${usuario.id}/estado`, admin, { estado: 'ACTIVO' }).expect(200);
  await p.login(tienda.usuarioDueno, tienda.clave, 'DUENO');
});

it('la baja de tienda bloquea al dueño y al cliente, conserva los registros y registra auditoría', async () => {
  const tienda = await p.crearTienda('Baja de tienda', admin, await p.rosa());
  const dni = dniUnico();
  const cliente = (await p.post('/clientes', tienda.token, LUIS(dni)).expect(201)).body;
  const tokenCliente = await p.login(dni, 'Clave#2026', 'CLIENTE');
  await p.get('/auth/yo', tokenCliente).expect(200);
  await p.patch(`/tiendas/${tienda.tiendaId}/estado`, admin, { estado: 'INACTIVO' }).expect(200);
  await p.get('/productos', tienda.token).expect(401);
  await p.get('/auth/yo', tokenCliente).expect(401);
  await p.post('/auth/login', undefined, { username: dni, password: 'Clave#2026', perfil: 'CLIENTE' }).expect(401);
  await p.post('/auth/login', undefined, { username: tienda.usuarioDueno, password: tienda.clave, perfil: 'DUENO' }).expect(401);
  expect(await p.bd.cliente.findUnique({ where: { id: BigInt(cliente.id) } })).not.toBeNull();
  const filas = (await p.get('/tiendas?estado=INACTIVO', admin).expect(200)).body.items;
  expect(filas.some((t: { id: string }) => t.id === tienda.tiendaId)).toBe(true);
  await p.patch(`/tiendas/${tienda.tiendaId}/estado`, admin, { estado: 'INACTIVO' }).expect(200);
  expect(await p.bd.auditoria.count({ where: { tabla: 'tienda', registro_id: BigInt(tienda.tiendaId), accion: 'BAJA' } })).toBe(1);
});

it('el administrador no puede darse de baja a sí mismo', async () => {
  const yo = (await p.get('/auth/yo', admin).expect(200)).body.usuario;
  const respuesta = await p.patch(`/usuarios/${yo.id}/estado`, admin, { estado: 'INACTIVO' }).expect(409);
  expect(respuesta.body.codigo).toBe('AUTOBAJA');
  await p.get('/auth/yo', admin).expect(200);
});
