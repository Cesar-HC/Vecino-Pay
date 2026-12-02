import { join } from 'node:path';
import { cfg, psql, RAIZ } from './lib/pg.mjs';

const c = cfg();
psql({ usuario: c.dueno, clave: c.claveDueno, db: c.bd, archivo: join(RAIZ, 'db', 'actualizar_alcance.sql') });
console.log('Base actualizada; compras, cuotas y pagos conservados.');
