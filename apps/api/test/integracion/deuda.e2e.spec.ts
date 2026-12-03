import { Prueba, LUIS, dniUnico } from '../apoyo/app';

/** Casos de la exposición del 01/12/2026: deuda a una fecha, pago anticipado y cuota pagada tarde o antes. */
jest.setTimeout(60000);
const p = new Prueba();
beforeAll(async () => { await p.iniciar(); });
afterAll(() => p.cerrar());

async function preparar(nombre: string, extraCliente: object = {}) {
  const admin = await p.admin();
  const tienda = await p.crearTienda(nombre, admin, await p.rosa());
  const datos = LUIS(dniUnico());
  const cliente = (await p.post('/clientes', tienda.token, {
    dni: datos.dni, nombres: datos.nombres, apellidos: datos.apellidos, password: datos.password, aceptaDatos: true,
    moneda: 'PEN', limiteCredito: '500.00',
    tasa: { tipo: 'EFECTIVA', valor: '0.30', plazo: 360 },
    tasaMora: { tipo: 'EFECTIVA', valor: '0.15', plazo: 360 },
    ...extraCliente,
  }).expect(201)).body;
  const producto = (precioLista: string) => p.post('/productos', tienda.token, {
    codigo: `P${precioLista.replace('.', '')}`, nombre: `Producto de ${precioLista}`, unidad: 'unid',
    precioContado: precioLista, precioLista, permiteFinMes: true, permiteCuotas: true,
  }).expect(201).then((r) => r.body.id as string);
  return { admin, tienda, cliente, producto };
}

it('muestra intereses hasta el primer vencimiento inclusive y bloquea la cancelación desde el día siguiente', async () => {
  p.reloj.fijar('2026-12-03T12:00:00');
  const { tienda, cliente, producto } = await preparar('Límite del anticipo', { diaCorte: 25, diaPago: 30 });
  await p.post('/compras', tienda.token, {
    clienteId: cliente.id, modalidad: 'CUOTAS', numCuotas: 3,
    items: [{ productoId: await producto('105.50'), cantidad: '1' }],
  }).expect(201);
  for (const fecha of ['2027-01-01', '2027-01-29', '2027-01-30']) {
    const d = (await p.get(`/clientes/${cliente.id}/deuda?fecha=${fecha}&hora=12:00`, tienda.token).expect(200)).body;
    expect(d.creditos[0].cancelable).toBe(true);
    expect(d.creditos[0].cancelacion).not.toBeNull();
    expect(Number(d.creditos[0].cancelacion.interes)).toBeGreaterThan(0);
    expect(d.creditos[0].cuotasVencidas).toHaveLength(0);
    expect(d.totales.mora).toBe('0.00');
  }
  const tarde = (await p.get(`/clientes/${cliente.id}/deuda?fecha=2027-01-31&hora=12:00`, tienda.token).expect(200)).body;
  expect(tarde.creditos[0].cancelable).toBe(false);
  expect(tarde.creditos[0].cuotasVencidas[0].diasMora).toBe(1);
  const despuesCorte = (await p.get(`/clientes/${cliente.id}/deuda?fecha=2027-01-30&hora=17:01`, tienda.token).expect(200)).body;
  expect(despuesCorte.fechaOperativa).toBe('2027-01-31');
  expect(despuesCorte.creditos[0].cancelable).toBe(false);
});

it('compra de hoy pagada hoy: el reporte muestra 0 de interés y el pago anticipado cobra solo el precio', async () => {
  p.reloj.fijar('2026-12-01T12:00:00');
  const { admin, tienda, cliente, producto } = await preparar('Pago anticipado');
  const compra = (await p.post('/compras', tienda.token, {
    clienteId: cliente.id, modalidad: 'FIN_MES', items: [{ productoId: await producto('43.00'), cantidad: '1' }],
  }).expect(201)).body;
  const deuda = (await p.get(`/clientes/${cliente.id}/deuda`, tienda.token).expect(200)).body;
  expect(deuda.compras).toHaveLength(1);
  expect(deuda.compras[0]).toMatchObject({ capital: '43.00', dias: 0, interes: '0.00', diasAlVencimiento: 25, interesAlVencimiento: '0.79', total: '43.00' });
  expect(deuda.totales.total).toBe('43.00');
  // Al vencimiento sí cobraría los 25 días.
  const alVencer = (await p.get(`/clientes/${cliente.id}/deuda?fecha=2026-12-26&hora=12:00`, tienda.token).expect(200)).body;
  expect(alVencer.compras[0].interes).toBe('0.79');

  await p.post(`/clientes/${cliente.id}/pago-anticipado`, tienda.token, { compras: [compra.id], montoPagado: '43.79', medioPago: 'Efectivo' }).expect(422);
  const recibo = (await p.post(`/clientes/${cliente.id}/pago-anticipado`, tienda.token, {
    compras: [compra.id], montoPagado: '43.00', medioPago: 'Yape', numeroOperacion: '123456',
  }).expect(201)).body;
  expect(recibo.imputacion).toEqual({ mora: '0.00', interes: '0.00', capital: '43.00' });
  expect(recibo.listado.numero).toMatch(/^PA-202612-\d{5}$/);
  expect(recibo.disponible).toBe('500.00');
  expect((await p.get(`/compras/${compra.id}`, tienda.token)).body.estado).toBe('PAGADA');
  expect((await p.get(`/clientes/${cliente.id}/deuda`, tienda.token)).body.compras).toHaveLength(0);
  await p.post(`/clientes/${cliente.id}/pago-anticipado`, tienda.token, { compras: [compra.id], montoPagado: '43.00', medioPago: 'Efectivo' }).expect(409);
  // El corte ya no la lista.
  p.reloj.fijar('2026-12-20T17:01:00');
  await p.post('/cortes/ejecutar', admin).expect(200);
  const listados = (await p.get('/listados', tienda.token)).body.items as { numero: string }[];
  expect(listados.map((l) => l.numero.slice(0, 2))).toEqual(['PA']);
});

it('cuota de 55.10 que vence el 30/10: pagada el 28/10 descuenta 2 días y el 01/12 suma 2.36 + 1.30 de compensatorio y 0.69 de mora', async () => {
  p.reloj.fijar('2026-09-15T12:00:00');
  const { admin, tienda, cliente, producto } = await preparar('Cuota vencida', { diaCorte: 25, diaPago: 30 });
  const compra = (await p.post('/compras', tienda.token, {
    clienteId: cliente.id, modalidad: 'CUOTAS', numCuotas: 2, items: [{ productoId: await producto('105.50'), cantidad: '1' }],
  }).expect(201)).body;
  const cronograma = (await p.get(`/compras/${compra.id}/cronograma`, tienda.token).expect(200)).body;
  expect(cronograma.filas[0]).toMatchObject({ vence: '2026-10-30', monto: '55.10', interes: '2.36', amortizacion: '52.74' });
  // D05: una fila por cuota, filtrable por cliente y por la próxima fecha de pago.
  const todas = (await p.get(`/compras/cuotas?clienteId=${cliente.id}`, tienda.token).expect(200)).body;
  expect(todas.items.map((q: { numero: number; vence: string; monto: string; estado: string }) => [q.numero, q.vence, q.monto, q.estado]))
    .toEqual([[1, '2026-10-30', '55.10', 'PENDIENTE'], [2, '2026-11-30', '55.11', 'PENDIENTE']]);
  expect(todas.items[0]).toMatchObject({ saldoInicial: '106.66', interes: '2.36', amortizacion: '52.74', saldoFinal: '53.92', esProxima: true });
  expect(todas.totales).toEqual({ interes: '3.55', amortizacion: '106.66', monto: '110.21' });
  const proxima = (await p.get(`/compras/cuotas?clienteId=${cliente.id}&proxima=SI&desde=2026-10-01&hasta=2026-10-31`, tienda.token).expect(200)).body;
  expect(proxima.items).toHaveLength(1);
  expect(proxima.items[0].numero).toBe(1);
  await p.get('/compras/cuotas?desde=2026-11-01&hasta=2026-10-01', tienda.token).expect(400);

  // Antes de que se liste: cancelación anticipada el 15/10 = 106.66 × (1.30)^(15/360).
  p.reloj.fijar('2026-10-15T12:00:00');
  const deuda = (await p.get(`/clientes/${cliente.id}/deuda`, tienda.token).expect(200)).body;
  expect(deuda.creditos[0].cancelacion).toMatchObject({ desde: '2026-09-30', dias: 15, saldo: '106.66', total: '107.83' });
  // Deuda de la tienda: no hay nada vencido; con todo, la cancelación del crédito.
  expect((await p.get('/deuda', tienda.token).expect(200)).body.obligaciones).toHaveLength(0);
  const todo = (await p.get('/deuda?alcance=TODO', tienda.token).expect(200)).body;
  expect(todo.general).toEqual([expect.objectContaining({ moneda: 'PEN', clientes: 1, capital: '106.66', interes: '1.17', mora: '0.00', total: '107.83' })]);

  p.reloj.fijar('2026-10-25T17:01:00');
  await p.post('/cortes/ejecutar', admin).expect(200);
  const [l] = (await p.get('/listados', tienda.token)).body.items;
  expect(l.fechaPago).toBe('2026-10-30');
  const antes = (await p.get(`/listados/${l.id}/liquidacion?fechaPago=2026-10-28&horaPago=12:00`, tienda.token).expect(200)).body;
  expect(antes.lineas).toMatchObject({ interesAlVencimiento: '2.36', ajusteInteres: '-0.08', mora: '0.00', total: '55.02' });
  const tarde = (await p.get(`/listados/${l.id}/liquidacion?fechaPago=2026-12-01&horaPago=12:00`, tienda.token).expect(200)).body;
  expect(tarde.diasMora).toBe(32);
  expect(tarde.lineas).toMatchObject({ capital: '52.74', interesAlVencimiento: '2.36', ajusteInteres: '1.30', baseMora: '55.10', mora: '0.69', total: '57.09' });
  // Con un listado de cuota pendiente, el crédito no se cancela por adelantado.
  p.reloj.fijar('2026-12-01T12:00:00');
  const hoy = (await p.get(`/clientes/${cliente.id}/deuda`, tienda.token).expect(200)).body;
  expect(hoy.listados[0].liquidacion.lineas.total).toBe('57.09');
  expect(hoy.creditos[0].cancelacion).toBeNull();
  // La cuota 2 venció el 30/11 y aún no tiene listado (no corrió el corte del 25/11): se debe completa con 1 día de atraso.
  expect(hoy.creditos[0].cuotasVencidas).toEqual([expect.objectContaining({ numero: 2, diasMora: 1, interes: '1.23', mora: '0.02', total: '55.17' })]);
  // Deuda vencida de la tienda al 01/12: en general, por cliente y por producto.
  const vencida = (await p.get('/deuda', tienda.token).expect(200)).body;
  expect(vencida.general[0]).toMatchObject({ capital: '106.66', interes: '4.89', mora: '0.71', total: '112.26' });
  expect(vencida.porCliente).toEqual([expect.objectContaining({ clienteId: cliente.id, diasMora: 32, total: '112.26' })]);
  expect(vencida.porProducto).toEqual([expect.objectContaining({ nombre: 'Producto de 105.50', compras: 1, total: '112.26' })]);
  expect(vencida.obligaciones.map((o: { tipo: string; vence: string; total: string }) => [o.tipo, o.vence, o.total]))
    .toEqual([['LISTADO', '2026-10-30', '57.09'], ['CUOTA', '2026-11-30', '55.17']]);
  // Al 30/10, la cuota 1 cuesta exactamente 55.10: sin atraso no hay compensatorio adicional ni mora.
  const alVencer = (await p.get('/deuda?fecha=2026-10-30&hora=12:00', tienda.token).expect(200)).body;
  expect(alVencer.obligaciones).toEqual([expect.objectContaining({ tipo: 'LISTADO', interes: '2.36', mora: '0.00', total: '55.10' })]);
  const recibo = (await p.post(`/listados/${l.id}/pago`, tienda.token, { montoPagado: '57.09', medioPago: 'Efectivo' }).expect(201)).body;
  expect(recibo.imputacion).toEqual({ mora: '0.69', interes: '3.66', capital: '52.74' });
  const despues = (await p.get(`/compras/cuotas?clienteId=${cliente.id}`, tienda.token).expect(200)).body.items;
  expect(despues.map((q: { estado: string; esProxima: boolean }) => [q.estado, q.esProxima])).toEqual([['PAGADA', false], ['VENCIDA', true]]);
});
