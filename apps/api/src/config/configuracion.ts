export interface Configuracion {
  entorno: 'development' | 'test' | 'production';
  puerto: number;
  jwtSecreto: string;
  corsOrigenes: string[];
  avisos: string[];
}

const SECRETOS_CONOCIDOS = ['cambia-este-secreto', 'secret', 'changeme', 'jwt-secret'];
const CLAVE_POR_DEFECTO = 'VecinoApp2026dev';
/** El superusuario y el dueño de la base nunca son el usuario de la API. */
const USUARIOS_PROHIBIDOS = ['postgres', 'vecinopay_owner'];

export class ConfiguracionInvalida extends Error {
  constructor(public readonly problemas: string[]) {
    super(`Configuración inválida:\n- ${problemas.join('\n- ')}`);
  }
}

/** Valida todo el entorno de una vez. Si falta NODE_ENV o es otro valor, se trata como producción. */
export function cargarConfiguracion(env: Record<string, string | undefined>): Configuracion {
  const entorno =
    env.NODE_ENV === 'development' || env.NODE_ENV === 'test'
      ? env.NODE_ENV
      : ('production' as const);
  const produccion = entorno === 'production';
  const problemas: string[] = [];

  const jwt = env.JWT_SECRET ?? '';
  if (!jwt) problemas.push('Falta JWT_SECRET.');
  else if (produccion && (jwt.length < 32 || SECRETOS_CONOCIDOS.includes(jwt))) {
    problemas.push(
      'JWT_SECRET en producción debe tener 32 o más caracteres y no ser un valor conocido.',
    );
  }

  const url = env.DATABASE_URL ?? '';
  if (!url) problemas.push('Falta DATABASE_URL.');
  else {
    let analizada: URL | null = null;
    try {
      analizada = new URL(url);
    } catch {
      problemas.push(
        'DATABASE_URL no es una URL válida (postgresql://usuario:clave@servidor:5432/base).',
      );
    }
    if (analizada) {
      if (analizada.protocol !== 'postgresql:' && analizada.protocol !== 'postgres:') {
        problemas.push('DATABASE_URL debe empezar por postgresql://.');
      }
      const usuario = decodeURIComponent(analizada.username);
      if (USUARIOS_PROHIBIDOS.includes(usuario)) {
        problemas.push(
          `DATABASE_URL no puede usar el usuario ${usuario}: la API usa su propio rol de pocos privilegios.`,
        );
      }
      if (produccion && decodeURIComponent(analizada.password) === CLAVE_POR_DEFECTO) {
        problemas.push('DATABASE_URL en producción no puede usar la contraseña por defecto.');
      }
    }
  }

  const cors =
    env.CORS_ORIGENES?.split(',')
      .map((o) => o.trim())
      .filter(Boolean) ?? [];

  if (problemas.length) throw new ConfiguracionInvalida(problemas);
  const avisos = SECRETOS_CONOCIDOS.includes(jwt)
    ? ['JWT_SECRET es un valor conocido: úsalo solo en desarrollo.']
    : [];
  if (env.RELOJ_FIJO) {
    avisos.push('RELOJ_FIJO ya no se usa: la API trabaja siempre con la hora real de Lima. Puedes borrar esa línea del .env.');
  }
  return {
    entorno,
    puerto: Number(env.PORT ?? 3000),
    jwtSecreto: jwt,
    corsOrigenes: cors.length ? cors : ['http://localhost:5173', 'http://localhost:8080'],
    avisos,
  };
}
