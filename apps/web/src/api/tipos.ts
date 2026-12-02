// Contrato JSON de la API (docs/diseno/fase-3.md, sección 9). Montos y tasas son texto: la web no calcula con ellos.
export type Monto = string;
export type Tasa = string;
export type Moneda = 'PEN' | 'USD';
export type Perfil = 'ADMIN_SISTEMA' | 'DUENO' | 'CLIENTE';
export type EstadoRegistro = 'ACTIVO' | 'INACTIVO';

export interface Lista<T> {
  items: T[];
  total: number;
}

export interface Salud {
  estado: string;
  fechaLima: string;
  horaLima: string;
  horaCorte: string;
  fechaOperativa: string;
}

export interface TiendaCorta {
  id: string;
  nombreComercial: string;
}

export interface Sesion {
  usuario: { id: string; username: string; nombres: string; perfil: Perfil };
  tienda?: TiendaCorta;
  tiendas: TiendaCorta[];
  cliente?: { id: string; numeroCuenta: string };
}

export interface ResumenPlataforma {
  tiendasActivas: number;
  usuariosActivos: number;
  clientesRegistrados: number;
  operacionesHoy: number;
  altasPorMes: { mes: string; cantidad: number }[];
  operacionesPorDia: { fecha: string; cantidad: number }[];
  tiendasPorGiro: { giro: string; cantidad: number }[];
  ultimasOperaciones: {
    fechaHora: string;
    usuario: string | null;
    tienda: string | null;
    accion: string;
    tabla: string;
  }[];
}

export interface ResultadoCorte {
  fecha: string;
  listadosEmitidos: { numero: string; clienteId: string; tienda: string }[];
  omitidos: number;
  vencidos: number;
  errores: { clienteId: string; mensaje: string }[];
}

export interface Tienda {
  id: string;
  ruc: string;
  razonSocial: string;
  nombreComercial: string;
  giro: string;
  telefono: string | null;
  direccion: string | null;
  cokTea: Tasa;
  estado: EstadoRegistro;
  duenio: { id: string; username: string; nombres: string; estado: EstadoRegistro };
}

export interface Usuario {
  id: string;
  username: string;
  nombres: string;
  perfil: Perfil;
  tienda: TiendaCorta | null;
  tiendas: TiendaCorta[];
  ultimoAcceso: string | null;
  estado: EstadoRegistro;
}

export interface FilaAuditoria {
  id: string;
  fechaHora: string;
  usuario: string | null;
  tienda: string | null;
  accion: string;
  tabla: string;
  registroId: string | null;
  detalle: string | null;
}

export interface ResumenMoneda {
  capitalPorCobrar: Monto;
  cobroProximo: { fecha: string; total: Monto } | null;
  interesesDelCiclo: Monto;
  carteraEnMora: Monto;
  vanAcumulado: Monto;
  ventasPorSemana: { semana: string; monto: Monto }[];
  ventasPorModalidad: { modalidad: string; monto: Monto }[];
  cobrosPorFecha: { fecha: string; total: Monto }[];
  usoLimite: { cliente: string; su: Monto; limite: Monto; usoPorcentaje: string }[];
  productosMasVendidos: { codigo: string; nombre: string; cantidad: string; subtotal: Monto }[];
}

export interface ResumenNegocio {
  fecha: string;
  cokTea: Tasa;
  clientes: number;
  porMoneda: Partial<Record<Moneda, ResumenMoneda>>;
}

export interface Producto {
  id: string;
  codigo: string;
  nombre: string;
  marca: string | null;
  descripcion: string | null;
  unidad: string;
  proveedor: string | null;
  imagenUrl: string | null;
  precioContado: Monto;
  precioLista: Monto;
  permiteFinMes: boolean;
  permiteCuotas: boolean;
  estado: EstadoRegistro;
}

export interface Cliente {
  id: string;
  dni: string;
  nombres: string;
  apellidos: string;
  celular: string | null;
  direccion: string | null;
  moneda: Moneda;
  limiteCredito: Monto;
  maxMeses: number;
  diaCorte: number;
  horaCorte: string;
  diaPago: number;
  tipoTasa: string;
  valorTasa: Tasa;
  plazoTasa: number;
  capitalizacion: number | null;
  tipoTasaMora: string;
  valorTasaMora: Tasa;
  ted: Tasa;
  tedMora: Tasa;
  /** TEA equivalente de la mora: (1 + TEPm)^(360/pm) − 1. */
  teaMora: Tasa;
  activado: boolean;
  estado: EstadoRegistro;
  su: Monto;
  disponible: Monto;
  usoPorcentaje: string;
  codigoActivacion?: string | null;
  deudaALaFecha?: Monto;
}

export interface TasaEntrada {
  tipo: 'EFECTIVA' | 'NOMINAL';
  valor: string;
  plazo: number;
  capitalizacion?: number;
}

export interface TasasCalculadas {
  bcrp?: { tope: Tasa; desde: string; hasta: string; excede: boolean };
  /** Tasa efectiva del período: la TEP pactada o i' = TN/m. */
  tep: Tasa;
  /** Días del período de esa tasa: p si es efectiva, c si es nominal. */
  diasTep: number;
  tem: Tasa;
  tea: Tasa;
}

export interface FilaCuota {
  numero: number;
  vence: string;
  diasPeriodo: number;
  t?: number;
  valorActual?: Monto;
  saldoInicial: Monto;
  interes: Monto;
  amortizacion: Monto;
  monto: Monto;
  saldoFinal: Monto;
  estado?: string;
}

export interface Simulacion {
  lineas: {
    productoId: string;
    codigo: string;
    nombre: string;
    cantidad: string;
    precioLista: Monto;
    precioContado: Monto;
    subtotal: Monto;
    subtotalContado: Monto;
  }[];
  montoLista: Monto;
  montoContado: Monto;
  fechaOperativa: string;
  fechaCorte: string;
  fechaPago: string;
  limite: {
    aceptada: boolean;
    disponible: Monto;
    limite: Monto;
    su: Monto;
    usoActualPorcentaje: string;
    usoConCompraPorcentaje: string;
    mensaje?: string;
  };
  finMes?: { dias: number; interes: Monto; total: Monto };
  cuotas?: {
    convencionCuotas?: 'MES_30' | 'REAL_360';
    g: number;
    capitalCapitalizado: Monto;
    interesGracia: Monto;
    cuotaFija: Monto;
    ultimaCuota: Monto;
    primeraCuota: string;
    tcea: Tasa;
    tceaPorcentaje: string;
    van: Monto;
    tirDiaria: string;
    cokTea: Tasa;
    sumaValorActual: Monto;
    filas: FilaCuota[];
  };
}

export interface CompraEntrada {
  fechaInicio?: string;
  horaCompra?: string;
  fechaVencimiento?: string;
  clienteId: string;
  modalidad: 'FIN_MES' | 'CUOTAS';
  numCuotas?: number;
  items: { productoId: string; cantidad: string }[];
}

export interface Compra {
  cliente?: string;
  dni?: string;
  moneda?: Moneda;
  proximoCortePendiente?: string;
  proximoVencimiento?: string;
  id: string;
  ticket: string;
  clienteId: string;
  fechaHora: string;
  fechaOperativa: string;
  modalidad: 'FIN_MES' | 'CUOTAS';
  montoLista: Monto;
  montoContado: Monto;
  fechaCorte: string;
  fechaPago: string;
  numCuotas: number | null;
  tceaPorcentaje: string | null;
  cuotaFija: Monto | null;
  van: Monto | null;
  estado: string;
}

export interface Cronograma {
  compra: {
    id: string;
    ticket: string;
    clienteId: string;
    cliente: string;
    moneda: Moneda;
    fechaHora: string;
    fechaOperativa: string;
    fechaPago: string;
    montoLista: Monto;
    montoContado: Monto;
  };
  resumen: {
    convencionCuotas?: 'MES_30' | 'REAL_360';
    montoCredito: Monto;
    diasGracia: number;
    capitalCapitalizado: Monto;
    interesGracia: Monto;
    interesCuotas: Monto;
    interesesTotales: Monto;
    cuotaFija: Monto;
    tcea: Tasa;
    tceaPorcentaje: string;
    tirDiaria: string;
    van: Monto;
  };
  filas: FilaCuota[];
  totales: { interes: Monto; amortizacion: Monto; monto: Monto };
  flujoCaja: {
    cokTea: Tasa;
    filas: { momento: number; t: number; flujo: Monto; valorActual: Monto }[];
    sumaValorActual: Monto;
    van: Monto;
    cokVigenteCoincide: boolean;
  };
}

export type EstadoListado = 'EMITIDO' | 'PAGADO' | 'VENCIDO';

export interface ListadoResumen {
  id: string;
  numero: string;
  clienteId: string;
  fechaCorte: string;
  horaCorte: string;
  fechaPago: string;
  totalCapital: Monto;
  totalInteres: Monto;
  totalMora: Monto;
  total: Monto;
  estado: EstadoListado;
  estadoEfectivo: EstadoListado;
  fechaPagoReal: string | null;
  diasMora: number | null;
}

export interface ItemListado {
  orden: number;
  tipo: 'COMPRA' | 'CUOTA' | 'MORA';
  ticket: string | null;
  compraId?: string | null;
  cuotaNumero: number | null;
  detalle: {
    codigo: string;
    nombre: string;
    unidad: string;
    cantidad: string;
    precioLista: Monto;
    subtotal: Monto;
  }[];
  fechaHoraRegistro: string | null;
  fecha: string;
  posteriorAlCorte: boolean;
  dias: number;
  capital: Monto;
  interes: Monto;
  mora: Monto;
  total: Monto;
}

export interface ListadoDetalle extends ListadoResumen {
  moneda: Moneda;
  cliente: string;
  /** Tasa compensatoria del cliente como TEP y sus días. */
  tasa: { tep: Tasa; dias: number };
  items: ItemListado[];
  comprasPosteriores: {
    ticket: string;
    fechaHora: string;
    fechaOperativa: string;
    monto: Monto;
    fechaPago: string;
  }[];
  moraALaFecha?: { diasMora: number; mora: Monto; totalALaFecha: Monto };
}

export interface ValorHoy {
  td: number;
  te: Tasa;
  d: Tasa;
  descuento: Monto;
  neto: Monto;
}

export interface Imputacion {
  mora: Monto;
  interes: Monto;
  capital: Monto;
}

export interface LineasDeuda {
  fechaVencimiento: string;
  capital: Monto;
  interesAlVencimiento: Monto;
  /** Positivo: compensatorio de los días posteriores al vencimiento. Negativo: descuento por pagar antes. */
  ajusteInteres: Monto;
  baseMora: Monto;
  mora: Monto;
  total: Monto;
}

export interface Liquidacion {
  detalleCompensatorio?: {
    esCuota?: boolean; interesCronograma?: Monto; fechaInicio: string; dias: number; capital: Monto; interes: Monto;
    diasAlVencimiento?: number; diasAjuste?: number; baseMora?: Monto; interesAlVencimiento?: Monto; ajusteInteres?: Monto;
  }[];
  lineas?: LineasDeuda;
  tasasAplicadas?: {
    compensatoria: { tipo: string; valor: Tasa; plazo: number; capitalizacion: number | null; tep: Tasa; dias: number };
    moratoria: { tipo: string; valor: Tasa; tasaDiaria: Tasa };
  };
  fechaReal: string;
  horaReal: string;
  fechaOperativaPago: string;
  diasMora: number;
  mora: Monto;
  totalALaFecha: Monto;
  imputacion: Imputacion;
  disponibleDespues: Monto;
}

export interface ReciboPago {
  pago: {
    id: string;
    fecha: string;
    hora: string;
    monto: Monto;
    medioPago: string;
    numeroOperacion: string | null;
    diasMora: number;
  };
  imputacion: Imputacion;
  listado: { id: string; numero: string; estado: string; total: Monto };
  disponible: Monto;
}

export interface SeguimientoPago {
  id: string;
  numero: string;
  clienteId: string;
  cliente: string;
  dni: string;
  moneda: Moneda;
  estado: EstadoListado;
  fechaInicio: string;
  fechaVencimiento: string;
  fechaPago: string | null;
  fechaCalculo: string | null;
  diasCompensatorios: number[];
  diasMora: number;
  capital: Monto;
  interes: Monto;
  mora: Monto;
  total: Monto;
  desglose: Omit<Liquidacion, 'disponibleDespues'> | null;
  historicoDisponible: boolean;
}

/** Tasa pactada con la tienda, tal como la devuelve /api/mi: el valor viene como tanto por uno. */
export interface TasaPactada {
  tipo: string;
  valor: Tasa;
  plazo: number;
  capitalizacion: number | null;
}

export interface MiResumen {
  cliente: { nombre: string; numeroCuenta: string };
  tienda: { nombreComercial: string };
  moneda: Moneda;
  proximoPago: {
    total: Monto;
    capital: Monto;
    interes: Monto;
    mora: Monto;
    totalALaFecha: Monto;
    fecha: string;
    diasRestantes: number;
    proyectado: boolean;
  } | null;
  credito: {
    limite: Monto;
    usado: Monto;
    disponible: Monto;
    usoPorcentaje: string;
  };
  comprasPorSemana: { semana: string; monto: Monto }[];
  comprasDelCiclo: number;
  tasa: TasaPactada;
}

export interface MiCuotaCompra {
  ticket: string;
  cuotaFija: Monto | null;
  tcea: string | null;
  tceaPorcentaje: string | null;
  proximaCuota: { numero: number; vence: string; monto: Monto } | null;
  filas: { numero: number; vence: string; monto: Monto; estado: string }[];
  explicacion: {
    fechaCompra: string;
    fechaPago: string;
    g: number;
    interesGracia: Monto;
    montoLista: Monto;
    capitalCapitalizado: Monto;
  };
}

export interface MiCuotas {
  compras: MiCuotaCompra[];
}

export interface MiPagoFila {
  fecha: string;
  medioPago: string;
  numeroOperacion: string | null;
  monto: Monto;
  diasMora: number;
  imputacion: Imputacion;
  listadoNumero: string;
}

export interface MiPagos {
  pagos: MiPagoFila[];
  disponible: Monto;
}

export interface MiPerfil {
  id: string;
  numeroCuenta: string;
  dni: string;
  nombres: string;
  apellidos: string;
  celular: string;
  direccion: string | null;
  moneda: Moneda;
  limiteCredito: Monto;
  maxMeses: number;
  diaCorte: number;
  horaCorte: string;
  diaPago: number;
  tasa: TasaPactada;
  tasaMora: { tipo: string; valor: Tasa };
}

export interface MiEjemplo {
  ticket: string;
  capital: Monto;
  tep: string;
  diasTep: number;
  dias: number;
  factor: string;
  interes: Monto;
  total: Monto;
}

export interface ActivarEntrada {
  dni: string;
  codigo: string;
  celular: string;
  password: string;
  passwordConfirmacion: string;
  aceptaDatos: boolean;
}

export interface CambiarClaveEntrada {
  actual: string;
  nueva: string;
}

/** Reporte de deuda de un cliente a una fecha: lo que paga si paga ese día. */
export interface DeudaCliente {
  cliente: { id: string; nombre: string; dni: string; moneda: Moneda };
  fecha: string;
  hora: string;
  fechaOperativa: string;
  tasas: NonNullable<Liquidacion['tasasAplicadas']>;
  listados: {
    id: string; numero: string; fechaCorte: string; fechaVencimiento: string; estado: string;
    liquidacion: Omit<Liquidacion, 'disponibleDespues'> | null; motivo: string | null;
  }[];
  compras: {
    id: string; ticket: string; fechaCompra: string; fechaVencimiento: string; capital: Monto;
    diasAlVencimiento: number; interesAlVencimiento: Monto; dias: number; interes: Monto; ajusteInteres: Monto;
    diasMora: number; mora: Monto; total: Monto;
  }[];
  creditos: {
    id: string; ticket: string; fechaCompra: string; numCuotas: number | null; cuotasPendientes: number;
    proximaCuota: { numero: number; vence: string; monto: Monto } | null; sumaCuotasPendientes: Monto;
    cuotasVencidas: {
      numero: number; vence: string; diasMora: number; capital: Monto; interesAlVencimiento: Monto;
      ajusteInteres: Monto; interes: Monto; mora: Monto; total: Monto;
    }[];
    cancelacion: { desde: string; dias: number; enGracia: boolean; saldo: Monto; interes: Monto; total: Monto } | null;
    cancelable: boolean;
    motivo: string | null;
  }[];
  totales: { capital: Monto; interes: Monto; mora: Monto; total: Monto };
}

export interface ReciboPagoAnticipado {
  pago: { id: string; fecha: string; hora: string; monto: Monto; medioPago: string; numeroOperacion: string | null };
  listado: { id: string; numero: string };
  imputacion: Imputacion;
  disponible: Monto;
}

/** D05: una fila por cuota de las compras en cuotas. */
export interface CuotaDeCredito {
  compraId: string; ticket: string; clienteId: string; cliente: string; dni: string; moneda: Moneda;
  numero: number; numCuotas: number | null; vence: string;
  saldoInicial: Monto; interes: Monto; amortizacion: Monto; monto: Monto; saldoFinal: Monto;
  estado: 'PENDIENTE' | 'VENCIDA' | 'PAGADA'; esProxima: boolean;
}

export interface ListaCuotas {
  items: CuotaDeCredito[];
  total: number;
  hoy: string;
  totales: { interes: Monto; amortizacion: Monto; monto: Monto };
}

interface ImportesDeuda { capital: Monto; interes: Monto; mora: Monto; total: Monto }

/** Deuda de la tienda a una fecha: en general, por cliente, por producto y por obligación. */
export interface DeudaGeneral {
  fecha: string;
  hora: string;
  fechaOperativa: string;
  alcance: 'VENCIDO' | 'TODO';
  general: (ImportesDeuda & { moneda: Moneda; clientes: number; obligaciones: number })[];
  porCliente: (ImportesDeuda & { clienteId: string; cliente: string; dni: string; moneda: Moneda; diasMora: number; obligaciones: number })[];
  porProducto: (ImportesDeuda & { codigo: string; nombre: string; moneda: Moneda; compras: number })[];
  obligaciones: (ImportesDeuda & {
    clienteId: string; cliente: string; moneda: Moneda; tipo: 'LISTADO' | 'COMPRA' | 'CUOTA' | 'CREDITO'; referencia: string;
    fechaCompra?: string | null; productos?: string[];
    ticket: string; compraId: string; vence: string; vencido: boolean; diasMora: number;
  })[];
}
