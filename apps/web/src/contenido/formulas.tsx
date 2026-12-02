// Ayuda de D08 (RF13): explicación, fórmula, leyenda de términos y un caso resuelto paso a paso.
// Son datos de texto para que el buscador los recorra. Las cifras se copian del informe (6.3, 6.4 y sus tablas):
// aquí no se calcula nada.
export interface Tema {
  id: string;
  titulo: string;
  explicacion: string;
  formulas: string[];
  leyenda: [string, string][];
  /** Título del caso resuelto y sus pasos. */
  caso?: { titulo: string; pasos: string[] };
}

export const TEMAS: Tema[] = [
  {
    id: 'tasas',
    titulo: 'Conversión de tasas',
    explicacion:
      'Toda tasa se lleva a una tasa efectiva del período (TEP). En cuotas se usan meses de 30 días financieros; en gracia y mora, días reales: S = C × (1 + TEP)^(días a trasladar / días de la TEP). Si la tasa es nominal, se usa la tasa del período de capitalización, i\' = TN/m.',
    formulas: [
      'Nominal a efectiva: TEP = (1 + TN/m)^n − 1, con m = p/c y n = días/c',
      'Efectiva a efectiva: TEP₂ = (1 + TEP₁)^(n₂/n₁) − 1',
      'TEM = (1 + TEP)^(30/p) − 1',
      'TEA = (1 + TEP)^(360/p) − 1',
    ],
    leyenda: [
      ['TEP', 'tasa efectiva del período pactado'],
      ['TN', 'tasa nominal pactada'],
      ['p', 'días del plazo de la tasa'],
      ['c', 'días de capitalización; si no se indica, diaria'],
      ['m', 'capitalizaciones dentro del plazo de la tasa nominal'],
      ['n', 'capitalizaciones dentro del tiempo que se calcula'],
      ['TEM, TEA', 'tasa efectiva mensual y anual'],
    ],
    caso: {
      titulo: 'TNA 42 % con capitalización mensual',
      pasos: [
        'p = 360 y c = 30, así que m = 360 / 30 = 12.',
        "Tasa del período de capitalización: i' = 0.42 / 12 = 3.5 %.",
        'TEM: n = 30/30 = 1, (1 + 0.42/12)^1 − 1 = 3.5000000 %.',
        'TEA: n = 360/30 = 12, (1 + 0.42/12)^12 − 1 = 51.1068657 %.',
      ],
    },
  },
  {
    id: 'ciclo',
    titulo: 'Ciclo de corte y pago',
    explicacion:
      'El corte cierra el ciclo a las 17:00 y genera el listado. Lo registrado después de esa hora cuenta como del día siguiente: esa es su fecha operativa. La fecha de pago es el primer día de pago después del corte. Son reglas de calendario, con meses reales y años bisiestos.',
    formulas: [],
    leyenda: [
      ['Fecha operativa', 'la del día, o la del día siguiente si fue después de las 17:00:00'],
      ['Día de corte', 'el día del mes en que se cierra el ciclo; en el ejemplo, el 20'],
      ['Día de pago', 'el día del mes en que vence el listado; en el ejemplo, el 26'],
    ],
    caso: {
      titulo: 'Compra del 20/09 a las 17:45',
      pasos: [
        'Es después de las 17:00, así que cuenta como del 21/09.',
        'El día 21 es posterior al corte del 20: entra al corte del 20/10.',
        'El día de pago 26 es posterior al corte: se paga el 26/10.',
      ],
    },
  },
  {
    id: 'interes',
    titulo: 'Interés del pago único',
    explicacion:
      'Cada compra paga interés por sus días exactos, desde su fecha operativa hasta la fecha de pago. Se redondea compra por compra.',
    formulas: ['I = Red(P × [(1 + TEP)^(d/p) − 1])'],
    leyenda: [
      ['I', 'interés de la compra'],
      ['P', 'capital de la compra, a precio base al crédito'],
      ['TEP', 'tasa efectiva pactada con el cliente'],
      ['p', 'días de esa tasa; 360 si es una TEA'],
      ['d', 'días exactos desde la fecha operativa hasta la fecha de pago'],
      ['Red', 'redondeo al céntimo'],
    ],
    caso: {
      titulo: 'Compra T-000231 de Luis',
      pasos: [
        'P = 44.20; TEA = 45 %, así que p = 360.',
        'Del 22/08 al 26/09 hay d = 35 días.',
        'Factor: (1.45)^(35/360) − 1 = 0.0367846.',
        'I = Red(44.20 × 0.0367846) = 1.63; total de la compra, 45.83.',
        'El listado de Luis suma 223.62 de capital, 4.80 de interés y 228.42 en total.',
      ],
    },
  },
  {
    id: 'mora',
    titulo: 'Mora y prelación',
    explicacion:
      'Si el pago llega después de la fecha de pago, se cobra interés moratorio sobre el total. Solo se acepta el total exacto a la fecha, y se imputa en orden: mora, interés y capital.',
    formulas: ['Mora = Red(T × [(1 + TEPm)^(dm/pm) − 1])', 'Total a la fecha = T + Mora'],
    leyenda: [
      ['T', 'total del listado que debió pagarse'],
      ['TEPm', 'tasa moratoria efectiva pactada'],
      ['pm', 'días de la tasa moratoria; 360 si es una TEA'],
      ['dm', 'días de atraso desde la fecha de pago'],
    ],
    caso: {
      titulo: 'Luis paga el 01/10 un listado que vencía el 26/09',
      pasos: [
        'T = 228.42; TEAm = 10 %; dm = 5 días.',
        'Factor: (1.10)^(5/360) − 1 = 0.0013246.',
        'Mora = Red(228.42 × 0.0013246) = 0.30.',
        'Total a la fecha: 228.42 + 0.30 = 228.72. Un pago de 200.00 se rechaza.',
        'Imputación: 0.30 a mora, 4.80 a interés y 223.62 a capital.',
      ],
    },
  },
  {
    id: 'cuotas',
    titulo: 'Cuotas con gracia',
    explicacion:
      'La gracia usa días reales y su interés se suma al capital. Luego se aplica el método francés con meses de 30 días financieros. Los vencimientos conservan sus fechas del calendario. La última cuota es el saldo pendiente más su interés, ajustando los céntimos de redondeo.',
    formulas: [
      "P' = Red(P × (1 + TEP)^(g/p))",
      "R = Red(P' / Σ (1 + TEP)^(−Tk/p))",
      'Interés k = Red(saldo × [(1 + TEP)^(días/p) − 1])',
      'Amortización k = R − Interés k; saldo final = saldo − Amortización k',
    ],
    leyenda: [
      ['P', 'monto de la compra, a precio base al crédito'],
      ["P'", 'capital con el interés de la gracia'],
      ['g', 'días de gracia, desde la compra hasta la fecha de pago'],
      ['R', 'cuota fija'],
      ['Tk', '30 × k días financieros desde el inicio de las cuotas'],
      ['días', '30 días financieros por cuota mensual'],
      ['TEP, p', "la tasa del cliente y sus días; con TNA 42 % c.m. es i' = 3.5 % cada 30 días"],
    ],
    caso: {
      titulo: 'María compra S/ 257.80 el 15/09 en 3 cuotas',
      pasos: [
        "TNA 42 % c.m.: i' = 0.42/12 = 3.5 % por cada 30 días.",
        'Del 15/09 al 26/09 hay g = 11 días.',
        "P' = Red(257.80 × (1.035)^(11/30)) = 261.07; la gracia cuesta 3.27.",
        'Tk = 30, 60 y 90 días; Σ (1.035)^(−Tk/30) = 2.8016370.',
        'R = Red(261.07 / 2.8016370) = 93.18. Equivale al FRC: 261.07 × 0.035 × 1.035³ / (1.035³ − 1) = 93.18.',
        'Cuota 1: interés 9.14, amortización 84.04, saldo 177.03.',
        'Cuota 3: saldo 90.05 más interés 3.15 = 93.20, y el saldo queda en 0.00.',
      ],
    },
  },
  {
    id: 'tcea-van',
    titulo: 'TCEA y VAN',
    explicacion:
      'La TCEA es el costo anual real para el cliente: la TIR que iguala sus cuotas con el precio contado, que es lo que en verdad recibe. Así el sobreprecio base al crédito también cuenta como costo del crédito. El VAN es lo que gana la tienda frente a cobrar al contado, descontando con su COK.',
    formulas: [
      'Pc = Σ Cuota k / (1 + TIR)^tk',
      'TCEA = (1 + TIR)^360 − 1',
      'VAN = Σ Cuota k / (1 + COK)^(tk/360) − contado',
    ],
    leyenda: [
      ['Pc', 'precio contado de la compra, que es lo que el cliente recibe en realidad'],
      ['Cuota k', 'importe de la cuota k'],
      ['tk', 'gracia real + 30 × k días financieros'],
      ['TIR', 'tasa interna de retorno diaria'],
      ['COK', 'costo de oportunidad del capital de la tienda, anual'],
      ['contado', 'lo que la tienda recibiría si cobrara al contado'],
    ],
    caso: {
      titulo: 'La venta a María',
      pasos: [
        'Cuotas 93.18, 93.18 y 93.20 en tk = 41, 71 y 101 días.',
        'La TIR que iguala las cuotas con el contado de 249.80 es 0.0015972881.',
        'TCEA = (1 + TIR)^360 − 1 = 77.64 %, frente a una TEA pactada de 51.11 %: la diferencia es el sobreprecio de 8.00.',
        'Con COK de 20 %: 93.18 / (1.20)^(41/360) = 91.27.',
        'Valores actuales: 91.27, 89.89 y 88.55; su suma sin redondear da 269.71.',
        'VAN = 269.71 − 249.80 = 19.91.',
      ],
    },
  },
  {
    id: 'descontada',
    titulo: 'Tasa descontada',
    explicacion:
      'Si necesitas liquidez antes de la fecha de pago, la tasa descontada te dice cuánto vale hoy el total que cobrarás después. Es una valoración para la tienda: el cliente sigue debiendo el total, porque solo se acepta el pago completo.',
    formulas: [
      'TE = (1 + TEP)^(td/p) − 1',
      'd = TE / (1 + TE)',
      'Descuento = Red(VN × d)',
      'Valor neto = VN − Descuento',
    ],
    leyenda: [
      ['VN', 'valor nominal: el total del listado'],
      ['TEP, p', 'tasa efectiva del cliente y sus días (TEA y 360)'],
      ['td', 'días que faltan hasta la fecha de pago'],
      ['TE', 'tasa efectiva de esos días'],
      ['d', 'tasa descontada'],
    ],
    caso: {
      titulo: 'El listado de Luis, valorado el 16/09, 10 días antes de la fecha de pago',
      pasos: [
        'VN = 228.42; TEA = 45 %; td = 10.',
        'TE = (1.45)^(10/360) − 1 = 1.0374657 %.',
        'd = TE / (1 + TE) = 1.0268129 %.',
        'Descuento = Red(228.42 × d) = 2.35.',
        'Valor neto = 228.42 − 2.35 = 226.07. Luis sigue debiendo 228.42.',
      ],
    },
  },
  {
    id: 'glosario',
    titulo: 'Glosario',
    explicacion: 'Los términos que verás en las pantallas.',
    formulas: [],
    leyenda: [
      ['TEP', 'tasa efectiva del período: lo que crece la deuda en el plazo de la tasa'],
      [
        'COK',
        'costo de oportunidad del capital: lo que la tienda ganaría con su dinero en otro uso',
      ],
      [
        'Capital pendiente',
        'lo que el cliente aún debe de capital, sin intereses; es lo que consume su límite',
      ],
      [
        'Fecha operativa',
        'la fecha con la que cuenta una operación: la del día, o la del día siguiente si fue después de las 17:00',
      ],
      [
        'Gracia',
        'días entre la compra y la fecha de pago del ciclo, en los que no se paga nada pero corre el interés',
      ],
      ['Prelación', 'el orden en que se aplica un pago: mora, interés y capital'],
    ],
  },
];

/** Sin acentos ni mayúsculas. */
export const normalizar = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Todo el contenido del tema: el buscador lo recorre completo. */
export const textoDelTema = (t: Tema) =>
  [
    t.titulo,
    t.explicacion,
    ...t.formulas,
    ...t.leyenda.flat(),
    t.caso?.titulo ?? '',
    ...(t.caso?.pasos ?? []),
  ].join(' ');
