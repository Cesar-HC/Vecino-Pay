import { consulta, pedir } from './cliente';
import type {
  ActivarEntrada,
  CambiarClaveEntrada,
  Cliente,
  Compra,
  CompraEntrada,
  Cronograma,
  DeudaCliente,
  DeudaGeneral,
  ListaCuotas,
  EstadoRegistro,
  FilaAuditoria,
  Liquidacion,
  Lista,
  ListadoDetalle,
  ListadoResumen,
  MiCuotas,
  MiEjemplo,
  MiPagos,
  MiPerfil,
  MiResumen,
  Producto,
  ReciboPago,
  ReciboPagoAnticipado,
  ResultadoCorte,
  ResumenNegocio,
  ResumenPlataforma,
  Salud,
  SeguimientoPago,
  Sesion,
  Simulacion,
  TasaEntrada,
  TasasCalculadas,
  Tienda,
  TiendaCorta,
  Usuario,
  ValorHoy,
} from './tipos';

type Params = Record<string, string | number | undefined>;
type Cuerpo = Record<string, unknown>;

export const api = {
  salud: () => pedir<Salud>('/salud'),

  login: (cuerpo: { username: string; password: string; perfil: string }) =>
    pedir<Sesion & { token: string }>('/auth/login', { metodo: 'POST', cuerpo }),
  yo: () => pedir<Sesion>('/auth/yo'),
  cambiarTienda: (tiendaId: string) =>
    pedir<{ token: string; tienda: TiendaCorta }>('/auth/cambiar-tienda', {
      metodo: 'POST',
      cuerpo: { tiendaId },
    }),

  resumenPlataforma: () => pedir<ResumenPlataforma>('/plataforma/resumen'),
  ejecutarCorte: () => pedir<ResultadoCorte>('/cortes/ejecutar', { metodo: 'POST' }),

  tiendas: (p: Params = {}) => pedir<Lista<Tienda>>(`/tiendas${consulta({ tamano: 200, ...p })}`),
  crearTienda: (cuerpo: Cuerpo) => pedir<Tienda>('/tiendas', { metodo: 'POST', cuerpo }),
  editarTienda: (id: string, cuerpo: Cuerpo) =>
    pedir<Tienda>(`/tiendas/${id}`, { metodo: 'PATCH', cuerpo }),
  estadoTienda: (id: string, estado: EstadoRegistro) =>
    pedir<Tienda>(`/tiendas/${id}/estado`, { metodo: 'PATCH', cuerpo: { estado } }),

  usuarios: (p: Params = {}) =>
    pedir<Lista<Usuario>>(`/usuarios${consulta({ tamano: 200, ...p })}`),
  crearUsuario: (cuerpo: Cuerpo) => pedir<Usuario>('/usuarios', { metodo: 'POST', cuerpo }),
  editarUsuario: (id: string, cuerpo: Cuerpo) =>
    pedir<Usuario>(`/usuarios/${id}`, { metodo: 'PATCH', cuerpo }),
  restablecerClave: (id: string, claveTemporal: string) =>
    pedir<void>(`/usuarios/${id}/restablecer-clave`, { metodo: 'POST', cuerpo: { claveTemporal } }),
  estadoUsuario: (id: string, estado: EstadoRegistro) =>
    pedir<Usuario>(`/usuarios/${id}/estado`, { metodo: 'PATCH', cuerpo: { estado } }),

  auditoria: (p: Params) => pedir<Lista<FilaAuditoria>>(`/auditoria${consulta(p)}`),

  resumenNegocio: () => pedir<ResumenNegocio>('/negocio/resumen'),

  productos: (p: Params = {}) =>
    pedir<Lista<Producto>>(`/productos${consulta({ tamano: 200, ...p })}`),
  crearProducto: (cuerpo: Cuerpo) => pedir<Producto>('/productos', { metodo: 'POST', cuerpo }),
  editarProducto: (id: string, cuerpo: Cuerpo) =>
    pedir<Producto>(`/productos/${id}`, { metodo: 'PATCH', cuerpo }),
  estadoProducto: (id: string, estado: EstadoRegistro) =>
    pedir<Producto>(`/productos/${id}/estado`, { metodo: 'PATCH', cuerpo: { estado } }),

  clientes: (p: Params = {}) =>
    pedir<Lista<Cliente>>(`/clientes${consulta({ tamano: 200, ...p })}`),
  cliente: (id: string) => pedir<Cliente>(`/clientes/${id}`),
  crearCliente: (cuerpo: Cuerpo) => pedir<Cliente>('/clientes', { metodo: 'POST', cuerpo }),
  editarCliente: (id: string, cuerpo: Cuerpo) =>
    pedir<Cliente>(`/clientes/${id}`, { metodo: 'PATCH', cuerpo }),
  estadoCliente: (id: string, estado: EstadoRegistro) =>
    pedir<Cliente>(`/clientes/${id}/estado`, { metodo: 'PATCH', cuerpo: { estado } }),
  calcularTasas: (tasa: TasaEntrada, moneda?: string, mora = false) =>
    pedir<TasasCalculadas>('/clientes/calcular-tasas', { metodo: 'POST', cuerpo: { tasa, moneda, mora } }),

  simular: (cuerpo: CompraEntrada) =>
    pedir<Simulacion>('/compras/simular', { metodo: 'POST', cuerpo }),
  registrarCompra: (cuerpo: CompraEntrada) => pedir<Compra>('/compras', { metodo: 'POST', cuerpo }),
  compras: (p: Params = {}) => pedir<Lista<Compra>>(`/compras${consulta({ tamano: 200, ...p })}`),
  cronograma: (id: string) => pedir<Cronograma>(`/compras/${id}/cronograma`),
  cuotas: (p: Params = {}) => pedir<ListaCuotas>(`/compras/cuotas${consulta({ tamano: 50, ...p })}`),

  listados: (p: Params = {}) =>
    pedir<Lista<ListadoResumen>>(`/listados${consulta({ tamano: 200, ...p })}`),
  seguimientoPagos: (p: Params = {}) =>
    pedir<Lista<SeguimientoPago>>(`/listados${consulta({ seguimiento: 'SI', ...p })}`),
  listado: (id: string) => pedir<ListadoDetalle>(`/listados/${id}`),
  valorHoy: (id: string, fecha?: string) =>
    pedir<ValorHoy>(`/listados/${id}/valor-hoy${consulta({ fecha })}`),
  liquidacion: (id: string, fechaPago?: string, horaPago?: string) => pedir<Liquidacion>(`/listados/${id}/liquidacion${consulta({ fechaPago, horaPago })}`),
  pagar: (id: string, cuerpo: Cuerpo) =>
    pedir<ReciboPago>(`/listados/${id}/pago`, { metodo: 'POST', cuerpo }),
  deudaCliente: (id: string, fecha?: string, hora?: string) =>
    pedir<DeudaCliente>(`/clientes/${id}/deuda${consulta({ fecha, hora })}`),
  deudaGeneral: (p: Params = {}) => pedir<DeudaGeneral>(`/deuda${consulta(p)}`),
  pagoAnticipado: (id: string, cuerpo: Cuerpo) =>
    pedir<ReciboPagoAnticipado>(`/clientes/${id}/pago-anticipado`, { metodo: 'POST', cuerpo }),

  activar: (cuerpo: ActivarEntrada) =>
    pedir<Sesion & { token: string }>('/auth/activar', { metodo: 'POST', cuerpo }),
  cambiarContrasena: (cuerpo: CambiarClaveEntrada) =>
    pedir<void>('/auth/cambiar-contrasena', { metodo: 'POST', cuerpo }),

  miResumen: () => pedir<MiResumen>('/mi/resumen'),
  miListados: () => pedir<{ items: ListadoResumen[]; total: number }>('/mi/listados'),
  miListado: (id: string) => pedir<ListadoDetalle>(`/mi/listados/${id}`),
  miCuotas: () => pedir<MiCuotas>('/mi/cuotas'),
  miPagos: () => pedir<MiPagos>('/mi/pagos'),
  miPerfil: () => pedir<MiPerfil>('/mi/perfil'),
  miEjemplo: () => pedir<MiEjemplo>('/mi/ayuda/ejemplo'),
};
