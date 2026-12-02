import { Prueba, LUIS, dniUnico } from '../apoyo/app';
import { CorteService } from '../../src/cortes/cortes';

jest.setTimeout(60000);
const p = new Prueba();
beforeAll(async () => { await p.iniciar(); p.reloj.fijar('2026-12-01T12:00:00'); });
afterAll(() => p.cerrar());

it('el detalle y el listado coinciden en cuotas pendientes, vencidas y pagadas', async () => {
  p.reloj.fijar('2026-09-15T12:00:00');
  const admin = await p.admin();
  const tienda = await p.crearTienda('Estados del cronograma', admin, await p.rosa());
  const cliente = (await p.post('/clientes', tienda.token, LUIS(dniUnico())).expect(201)).body;
  const compra = (await p.post('/compras', tienda.token, {
    clienteId: cliente.id, modalidad: 'CUOTAS', numCuotas: 2,
    items: [{ productoId: tienda.productos.P012, cantidad: '1' }],
  }).expect(201)).body;
  const detalle = async () => (await p.get(`/compras/${compra.id}/cronograma`, tienda.token).expect(200)).body.filas;
  const comprobar = async (esperados: string[]) => {
    const filas = await detalle();
    const listado = (await p.get(`/compras/cuotas?clienteId=${cliente.id}`, tienda.token).expect(200)).body.items;
    expect(filas.map((f: { estado: string }) => f.estado)).toEqual(esperados);
    expect(listado.map((f: { estado: string }) => f.estado)).toEqual(esperados);
  };
  const filas = await detalle();
  p.reloj.fijar(`${filas[0].vence}T12:00:00`);
  await comprobar(['PENDIENTE', 'PENDIENTE']);
  p.reloj.fijar(`${filas[1].vence}T12:00:00`);
  await comprobar(['VENCIDA', 'PENDIENTE']);
  p.reloj.fijar('2027-01-01T12:00:00');
  await comprobar(['VENCIDA', 'VENCIDA']);
  await p.bd.cuota.updateMany({ where: { compra_id: BigInt(compra.id), numero: 1 }, data: { estado: 'PAGADA' } });
  await comprobar(['PAGADA', 'VENCIDA']);
});

it('emite listados adicionales del mismo ciclo sin alterar ni duplicar los anteriores', async () => {
  p.reloj.fijar('2026-12-01T12:00:00');
  const admin = await p.admin();
  const tienda = await p.crearTienda('Listados adicionales', admin, await p.rosa());
  const cliente = (await p.post('/clientes', tienda.token, LUIS(dniUnico())).expect(201)).body;
  const entrada = {
    clienteId: cliente.id, modalidad: 'FIN_MES', fechaInicio: '2026-11-10', horaCompra: '12:00',
    fechaVencimiento: '2026-11-26', items: [{ productoId: tienda.productos.P001, cantidad: '1' }],
  };
  const listar = async () => {
    await p.post('/cortes/ejecutar', admin).expect(200);
    return (await p.get('/listados', tienda.token).expect(200)).body.items;
  };
  await p.post('/compras', tienda.token, entrada).expect(201);
  p.reloj.fijar('2026-12-01T17:01:00');
  const [primero] = await listar();
  const original = (await p.get(`/listados/${primero.id}`, tienda.token).expect(200)).body;
  await p.post('/compras', tienda.token, entrada).expect(201);
  const dos = await listar();
  expect(dos).toHaveLength(2);
  expect(new Set(dos.map((l: { numero: string }) => l.numero)).size).toBe(2);
  expect(dos.map((l: { fechaCorte: string }) => l.fechaCorte)).toEqual([primero.fechaCorte, primero.fechaCorte]);
  expect((await p.get(`/listados/${primero.id}`, tienda.token)).body).toEqual({ ...original, estado: 'VENCIDO' });
  expect(await listar()).toHaveLength(2);
  const liquidacion = (await p.get(`/listados/${primero.id}/liquidacion?fechaPago=2026-11-26&horaPago=12:00`, tienda.token).expect(200)).body;
  await p.post(`/listados/${primero.id}/pago`, tienda.token, { fechaPago: '2026-11-26', horaPago: '12:00', montoPagado: liquidacion.totalALaFecha, medioPago: 'Efectivo' }).expect(201);
  const pagado = (await p.get(`/listados/${primero.id}`, tienda.token)).body;
  await p.post('/compras', tienda.token, entrada).expect(201);
  expect(await listar()).toHaveLength(3);
  expect((await p.get(`/listados/${primero.id}`, tienda.token)).body).toEqual(pagado);
  const cuotas = (await p.post('/compras', tienda.token, { clienteId: cliente.id, fechaInicio: '2026-11-10', horaCompra: '12:00', modalidad: 'CUOTAS', numCuotas: 2, items: [{ productoId: tienda.productos.P012, cantidad: '1' }] }).expect(201)).body;
  expect((await p.get(`/compras/${cuotas.id}/cronograma`, tienda.token).expect(200)).body.filas).toHaveLength(2);
  expect(await listar()).toHaveLength(3);
});

it('acepta corte y pago hasta 30, ajusta febrero y emite las cuotas en su corte', async () => {
  p.reloj.fijar('2027-01-10T12:00:00');
  const admin = await p.admin();
  const tienda = await p.crearTienda('Ciclo hasta 30', admin, await p.rosa());
  const cliente = (await p.post('/clientes', tienda.token, { ...LUIS(dniUnico()), diaCorte: 29, diaPago: 30 }).expect(201)).body;
  expect(cliente).toMatchObject({ diaCorte: 29, diaPago: 30 });
  await p.post('/clientes', tienda.token, { ...LUIS(dniUnico()), diaCorte: 31, diaPago: 30 }).expect(400);
  p.reloj.fijar('2027-02-10T12:00:00');
  const compra = (await p.post('/compras', tienda.token, {
    clienteId: cliente.id, modalidad: 'CUOTAS', numCuotas: 2,
    items: [{ productoId: tienda.productos.P012, cantidad: '1' }],
  }).expect(201)).body;
  expect(compra).toMatchObject({ fechaCorte: '2027-02-28', fechaPago: '2027-03-30' });
  const cronograma = (await p.get(`/compras/${compra.id}/cronograma`, tienda.token).expect(200)).body;
  expect(cronograma.filas.map((f: { vence: string }) => f.vence)).toEqual(['2027-04-30', '2027-05-30']);
  p.reloj.fijar('2027-03-29T17:01:00');
  await p.post('/cortes/ejecutar', admin).expect(200);
  const listados = (await p.get('/listados', tienda.token).expect(200)).body.items;
  expect(listados).toEqual(expect.arrayContaining([expect.objectContaining({ fechaCorte: '2027-03-29', fechaPago: '2027-04-30' })]));
});

it('permite vencer antes del corte heredado y recupera listados de compras con fechas anteriores', async () => {
  p.reloj.fijar('2026-12-01T12:00:00');
  const admin = await p.admin();
  const tienda = await p.crearTienda('Vencimiento elegido', admin, await p.rosa());
  const cliente = (await p.post('/clientes', tienda.token, LUIS(dniUnico())).expect(201)).body;
  const entrada = {
    clienteId: cliente.id, modalidad: 'FIN_MES', fechaInicio: '2026-11-01', horaCompra: '19:08',
    fechaVencimiento: '2026-11-15', items: [{ productoId: tienda.productos.P001, cantidad: '1' }],
  };
  const simulada = (await p.post('/compras/simular', tienda.token, entrada).expect(200)).body;
  expect(simulada.fechaOperativa).toBe('2026-11-02');
  expect(simulada.fechaCorte).toBe('2026-11-14');
  expect(simulada.fechaPago).toBe('2026-11-15');
  expect(simulada.finMes.dias).toBe(13);
  const compra = (await p.post('/compras', tienda.token, entrada).expect(201)).body;
  expect(compra.fechaPago).toBe('2026-11-15');
  await p.post('/compras', tienda.token, { ...entrada, fechaVencimiento: '2026-11-20' }).expect(201);
  await p.post('/compras/simular', tienda.token, { ...entrada, fechaVencimiento: '2026-11-01' }).expect(400);
  p.reloj.fijar('2026-12-01T12:00:00');
  const cortes = p.app.get(CorteService);
  const automatico = jest.spyOn(cortes as unknown as { readonly automatico: boolean }, 'automatico', 'get').mockReturnValue(true);
  try { await cortes.programado(); } finally { automatico.mockRestore(); }
  const listados = (await p.get(`/listados?clienteId=${cliente.id}`, tienda.token).expect(200)).body.items;
  expect(listados.map((l: { fechaPago: string }) => l.fechaPago).sort()).toEqual(['2026-11-15', '2026-11-20']);
  p.reloj.fijar('2026-12-01T17:01:00');
  await p.post('/cortes/ejecutar', admin).expect(200);
  expect((await p.get(`/listados?clienteId=${cliente.id}`, tienda.token)).body.total).toBe(2);
});

it('una compra futura aparece como programada y una compra en cuotas tiene cronograma al guardarse', async () => {
  p.reloj.fijar('2026-12-01T12:00:00');
  const admin = await p.admin();
  const tienda = await p.crearTienda('Seguimiento inmediato', admin, await p.rosa());
  const cliente = (await p.post('/clientes', tienda.token, LUIS(dniUnico())).expect(201)).body;
  const compra = (await p.post('/compras', tienda.token, {
    clienteId: cliente.id, modalidad: 'FIN_MES', fechaInicio: '2026-12-01', horaCompra: '12:00',
    fechaVencimiento: '2026-12-15', items: [{ productoId: tienda.productos.P001, cantidad: '1' }],
  }).expect(201)).body;
  const programadas = (await p.get('/compras?porListar=SI&estado=PENDIENTE', tienda.token).expect(200)).body;
  expect(programadas.items).toEqual(expect.arrayContaining([expect.objectContaining({ id: compra.id, cliente: 'Luis Quispe', proximoCortePendiente: '2026-12-14', proximoVencimiento: '2026-12-15' })]));
  expect((await p.get('/listados', tienda.token)).body.total).toBe(0);
  const enCuotas = (await p.post('/compras', tienda.token, {
    clienteId: cliente.id, modalidad: 'CUOTAS', numCuotas: 3,
    items: [{ productoId: tienda.productos.P012, cantidad: '1' }],
  }).expect(201)).body;
  const cronograma = (await p.get(`/compras/${enCuotas.id}/cronograma`, tienda.token).expect(200)).body;
  expect(cronograma.filas).toHaveLength(3);
  expect((await p.get('/compras?modalidad=CUOTAS', tienda.token)).body.items.some((c: { id: string }) => c.id === enCuotas.id)).toBe(true);
});

it('guarda la fecha y hora elegidas y emite listados separados por vencimiento', async () => {
  const admin = await p.admin();
  const tienda = await p.crearTienda('Fechas de compra', admin, await p.rosa());
  const cliente = (await p.post('/clientes', tienda.token, LUIS(dniUnico())).expect(201)).body;
  const base = {
    clienteId: cliente.id, modalidad: 'FIN_MES', fechaInicio: '2026-11-25', horaCompra: '16:42',
    items: [{ productoId: tienda.productos.P001, cantidad: '10' }],
  };
  for (const fechaVencimiento of ['2026-12-26', '2026-12-28']) {
    const entrada = { ...base, fechaVencimiento };
    const simulada = (await p.post('/compras/simular', tienda.token, entrada).expect(200)).body;
    expect(simulada.fechaPago).toBe(fechaVencimiento);
    expect(simulada.fechaOperativa).toBe('2026-11-25');
    const compra = (await p.post('/compras', tienda.token, entrada).expect(201)).body;
    expect(compra.fechaHora).toBe('2026-11-25T16:42:00');
    expect(compra.fechaPago).toBe(fechaVencimiento);
  }
  await p.post('/compras', tienda.token, { ...base, fechaVencimiento: '2026-11-24' }).expect(400);
  p.reloj.fijar('2026-12-20T17:00:01');
  await p.post('/cortes/ejecutar', admin).expect(200);
  const listados = (await p.get('/listados', tienda.token).expect(200)).body.items;
  expect(listados.map((l: { fechaPago: string }) => l.fechaPago).sort()).toEqual(['2026-12-26', '2026-12-28']);
  await p.post('/cortes/ejecutar', admin).expect(200);
  expect((await p.get('/listados', tienda.token)).body.items).toHaveLength(2);
  const listado = listados.find((l: { fechaPago: string }) => l.fechaPago === '2026-12-26');
  p.reloj.fijar('2027-01-10T12:00:00');
  const antes = (await p.get(`/listados/${listado.id}/liquidacion?fechaPago=2026-12-26&horaPago=16:59`, tienda.token).expect(200)).body;
  expect(antes.diasMora).toBe(0);
  const despues = (await p.get(`/listados/${listado.id}/liquidacion?fechaPago=2026-12-26&horaPago=17:01`, tienda.token).expect(200)).body;
  expect(despues.diasMora).toBe(1);
  expect(despues.totalALaFecha).not.toBe(antes.totalALaFecha);
  await p.get(`/listados/${listado.id}/liquidacion?fechaPago=2026-11-01&horaPago=12:00`, tienda.token).expect(400);
  await p.post(`/listados/${listado.id}/pago`, tienda.token, {
    fechaPago: '2026-12-26', horaPago: '17:01', montoPagado: antes.totalALaFecha, medioPago: 'Efectivo',
  }).expect(422);
  const recibo = (await p.post(`/listados/${listado.id}/pago`, tienda.token, {
    fechaPago: '2026-12-26', horaPago: '17:01', montoPagado: despues.totalALaFecha, medioPago: 'Efectivo',
  }).expect(201)).body;
  expect(recibo.pago).toMatchObject({ fecha: '2026-12-26', hora: '17:01:00', diasMora: 1, monto: despues.totalALaFecha });
  const guardado = await p.bd.pago.findFirstOrThrow({ where: { listado_id: BigInt(listado.id) } });
  expect(guardado.fecha.toISOString().slice(0, 10)).toBe('2026-12-26');
  const pagado = (await p.get(`/listados/${listado.id}`, tienda.token).expect(200)).body;
  expect(pagado.totalInteres).toBe(despues.imputacion.interes);
  expect(pagado.total).toBe(despues.totalALaFecha);
  expect(pagado.items.filter((i: { tipo: string }) => i.tipo === 'COMPRA')[0].dias).toBe(32);
});

it('extiende el compensatorio hasta el pago: 18 días desde el 13/11 y mora sobre capital', async () => {
  p.reloj.fijar('2026-11-13T12:00:00');
  const admin = await p.admin();
  const tienda = await p.crearTienda('Interes hasta el pago', admin, await p.rosa());
  const datosCliente = LUIS(dniUnico());
  const cliente = (await p.post('/clientes', tienda.token, {
    dni: datosCliente.dni, nombres: datosCliente.nombres, apellidos: datosCliente.apellidos,
    password: datosCliente.password, aceptaDatos: true, moneda: 'PEN', limiteCredito: '500.00',
    tasa: { tipo: 'EFECTIVA', valor: '0.30', plazo: 360 },
    tasaMora: { tipo: 'NOMINAL', valor: '0.12', plazo: 360, capitalizacion: 1 },
  }).expect(201)).body;
  const producto = (await p.post('/productos', tienda.token, {
    codigo: 'EJ136', nombre: 'Capital del ejercicio', unidad: 'unid',
    precioContado: '100.00', precioLista: '136.00', permiteFinMes: true, permiteCuotas: true,
  }).expect(201)).body;
  await p.post('/compras', tienda.token, {
    clienteId: cliente.id, modalidad: 'FIN_MES', fechaInicio: '2026-11-13', horaCompra: '12:00',
    fechaVencimiento: '2026-11-26', items: [{ productoId: producto.id, cantidad: '1' }],
  }).expect(201);
  p.reloj.fijar('2026-11-20T17:00:01');
  await p.post('/cortes/ejecutar', admin).expect(200);
  const [l] = (await p.get('/listados', tienda.token)).body.items;
  const alVencer = (await p.get(`/listados/${l.id}/liquidacion?fechaPago=2026-11-26&horaPago=12:00`, tienda.token).expect(200)).body;
  const alPagar = (await p.get(`/listados/${l.id}/liquidacion?fechaPago=2026-12-01&horaPago=12:00`, tienda.token).expect(200)).body;
  expect(alVencer.imputacion.interes).toBe('1.29');
  expect(alPagar.imputacion.interes).toBe('1.80');
  expect(alPagar.tasasAplicadas.compensatoria).toMatchObject({ tipo: 'EFECTIVA', valor: '0.300000000', dias: 360 });
  expect(alPagar.tasasAplicadas.moratoria.tipo).toBe('NOMINAL');
  expect(alPagar.tasasAplicadas.moratoria.tasaDiaria).toBe('0.000333333333333');
  expect(alPagar.detalleCompensatorio[0].dias).toBe(18);
  expect(alPagar.diasMora).toBe(5);
  // Mora nominal 12 %: tasa permitida por el tope; el ejemplo 36 % se prueba en el motor puro.
  expect(alPagar.mora).toBe('0.23');
  expect(alPagar.totalALaFecha).toBe('138.03');
  p.reloj.fijar('2026-12-01T12:00:00');
  const filtroCliente = `seguimiento=SI&texto=${cliente.dni}`;
  const pendientes = (await p.get(`/listados?${filtroCliente}&estadoSeguimiento=VENCIDO`, tienda.token).expect(200)).body;
  expect(pendientes.total).toBe(1);
  expect(pendientes.items[0]).toMatchObject({ estado: 'VENCIDO', fechaInicio: '2026-11-13', total: '138.03', diasCompensatorios: [18] });
  expect((await p.get(`/listados?${filtroCliente}&tipoFecha=INICIO&desde=2026-11-14`, tienda.token)).body.total).toBe(0);
  expect((await p.get(`/listados?${filtroCliente}`, await p.rosa())).body.total).toBe(0);
  await p.get('/listados?seguimiento=SI&desde=2026-12-02&hasta=2026-12-01', tienda.token).expect(400);
  const recibo = (await p.post(`/listados/${l.id}/pago`, tienda.token, {
    fechaPago: '2026-12-01', horaPago: '12:00', montoPagado: alPagar.totalALaFecha, medioPago: 'Efectivo',
  }).expect(201)).body;
  expect(recibo.imputacion).toEqual(alPagar.imputacion);
  const final = (await p.get(`/listados/${l.id}`, tienda.token)).body;
  expect(final.totalInteres).toBe('1.80');
  expect(final.totalMora).toBe('0.23');
  expect(final.total).toBe('138.03');
  const historico = (await p.get(`/listados?${filtroCliente}&estadoSeguimiento=PAGADO&tipoFecha=PAGO&desde=2026-12-01&hasta=2026-12-01`, tienda.token).expect(200)).body;
  expect(historico.total).toBe(1);
  expect(historico.items[0]).toMatchObject({ estado: 'PAGADO', fechaPago: '2026-12-01', total: '138.03', historicoDisponible: true });
  expect(historico.items[0].desglose.tasasAplicadas.compensatoria.valor).toBe('0.300000000');
  await p.patch(`/clientes/${cliente.id}`, tienda.token, { moneda: 'USD', tasa: { tipo: 'EFECTIVA', valor: '0.50', plazo: 360 } }).expect(200);
  const conservado = (await p.get(`/listados?${filtroCliente}&estadoSeguimiento=PAGADO`, tienda.token).expect(200)).body.items[0];
  expect(conservado.moneda).toBe('PEN');
  expect(conservado.desglose.tasasAplicadas.compensatoria.valor).toBe('0.300000000');
  expect(conservado.total).toBe('138.03');
});
