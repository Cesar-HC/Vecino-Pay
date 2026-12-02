# Avance del 01–02/12/2026: correcciones de la exposición y nuevos reportes

Este documento resume lo que se hizo después de la exposición del 01/12/2026, para que quien continúe no pierda el
contexto. El detalle de cada decisión está en `docs/decisiones.md` (entradas del 2026-12-01 y 2026-12-02).

## 1. Punto de partida

- `9e32dc5` (compañero): topes BCRP, compensatorio hasta el pago en compras a fin de mes, cuotas con meses de 30 días
  (`MES_30`), listados adicionales del mismo ciclo, seguimiento de pagos con desglose y procedimiento.
- En la exposición, el profesor validó a varios grupos con estos casos. Todos se reproducen en
  `packages/finance/test/clase-0112.test.ts`:

| Caso | Cifras del profesor |
|---|---|
| S/ 150 al 36 % nominal con capitalización diaria, 20/11 → 01/12 (11 días) | S = 151.66 |
| S/ 150 del 05/11, vence 26/11, paga 01/12 | 3.18 + 0.77 = 3.95 de compensatorio; mora 12 % efectiva 0.24; total 154.19 |
| S/ 136 del 13/11, vence 26/11, paga 01/12 (TEA 30 %) | 1.29 al vencimiento, 1.80 al pago; mora 0.68 (36 % nominal) o 0.28 (15 % nominal) |
| Compra de hoy pagada hoy | 0 de interés |
| Canasta S/ 120, 36 % nominal diaria, 3 cuotas, 25 días de gracia | P' = 123.04, R = 43.54 |
| Caja S/ 105.50, TEA 30 %, 2 cuotas, 15 días de gracia | P' = 106.66, R = 55.10 (interés 2.36, amortización 52.74), última 55.11 |
| Cuota de 55.10 vencida el 30/10 y pagada el 01/12 (32 días, octubre tiene 31) | compensatorio 2.36 + 1.30 = 3.66; mora 15 % 0.69; total 57.09 |
| Batería S/ 530, TEA 30 %, 3 cuotas, 25 días de gracia | P' = 539.74, R = 187.93 |

## 2. Reglas de cálculo vigentes

- **Días:** calendario real (octubre 31, noviembre 30…) y año de 360 para convertir tasas. Después de las 17:00:00 de
  Lima todo cuenta como del día siguiente (fecha operativa).
- **Compra a fin de mes:** el compensatorio corre desde la compra hasta el **pago efectivo**:
  I = C·[(1 + TEP)^(d/p) − 1]. Si paga antes del vencimiento, paga menos días; si paga después, más. La mora corre solo
  desde el vencimiento y se aplica al capital.
- **Cuota:** la obligación vencida es la cuota completa R = A + I del cronograma. Si se paga tarde, R sigue ganando
  compensatorio por los días de atraso y es la base de la mora. Si se paga antes del vencimiento, se descuenta su
  interés de esos días: R − R/(1 + TEP)^(d/p).
- **Cuatro líneas de la deuda** (pantalla de pago y reportes): capital, compensatorio hasta el vencimiento,
  compensatorio de los días posteriores (o descuento si paga antes) y mora.
- **Cancelación anticipada de un crédito en cuotas:** saldo de capital al inicio del período en curso más el
  compensatorio de los días transcurridos. Durante la gracia, el saldo es el precio a crédito y los días corren desde la
  compra. Las cuotas que ya vencieron se deben completas, con su atraso.
- **Cuota francesa:** todas las cuotas iguales salvo la última, que es saldo + interés y absorbe los céntimos del
  redondeo (55.10 y 55.11). Es lo que el profesor aceptó en clase.

## 3. Cambios de este avance (commits sobre `9e32dc5`)

| Commit | Qué hace |
|---|---|
| `24b31dd` | Motor: liquidación por partida (compra o cuota) con compensatorio al vencimiento + ajuste y mora sobre la cuota completa. Reporte de deuda de un cliente a una fecha y pago anticipado. Pantalla de pago con las cuatro líneas. |
| `22844f5`, `ec079da`, `d10b76f` | Pruebas de integración con las cifras de clase. La prueba de Prisma anula sus compras gigantes para que el corte no falle. |
| `2c20599`, `ba15158` | Cronogramas: una fila por cuota con vencimiento, saldo inicial, interés compensatorio, amortización, cuota, saldo final y estado (pendiente, vencida, pagada), con filtros por cliente, rango de vencimiento, estado y "solo la próxima cuota". |
| `bdf2e5c` | Menú **Deuda a la fecha**: deuda de la tienda en general, por cliente, por producto y por obligación. |
| `8722d07` | Las cuotas vencidas que aún no tienen listado entran a los reportes (antes el crédito desaparecía). |
| `480b3d1`, `2e438ab` | **Se quita el reloj fijo:** la app usa siempre la hora real de Lima y el corte es automático. Las pruebas fijan su propia hora fuera de `src`. |

### Pantallas y rutas nuevas

| Dónde | Qué muestra | API |
|---|---|---|
| Menú **Deuda a la fecha** (`/dueno/deuda`) | Deuda de la tienda a la fecha elegida: en general, por cliente, por producto y el detalle de cada obligación. Alcance: lo exigible (vencido o que vence ese día) o toda la deuda. | `GET /api/deuda?fecha&hora&alcance=VENCIDO\|TODO` |
| Ficha del cliente → **Deuda a una fecha y pago anticipado** (`/dueno/clientes/:id/deuda`) | Listados sin pagar, compras sin listado, cuotas vencidas sin listado y cancelación anticipada de cada crédito, con el pago anticipado. | `GET /api/clientes/:id/deuda`, `POST /api/clientes/:id/pago-anticipado` |
| **Cronogramas** (`/dueno/cronogramas`) | Una fila por cuota, con filtros. | `GET /api/compras/cuotas` |
| **Pagos → Cobrar** | Las cuatro líneas de la deuda a la fecha y hora del pago. | `GET /api/listados/:id/liquidacion` |

El pago anticipado queda como un listado ya pagado con número `PA-AAAAMM-nnnnn`.

## 4. Fechas y reloj

Ya no hay reloj fijo. Si el `.env` aún trae `RELOJ_FIJO`, la API solo avisa que se puede borrar. Los datos de demo
(semillas) están al 22/09/2026; con la fecha real, al arrancar, el corte automático emite los listados atrasados y
aparecen vencidos con mora. Para ver cualquier caso a otra fecha, se elige la fecha en Deuda a la fecha, en la deuda
del cliente o en Pagos → Cobrar.

- Pruebas de integración: `RelojControlable` en `apps/api/test/apoyo/app.ts`.
- Pruebas unitarias: `RelojDePrueba` en `apps/api/test/apoyo/reloj-de-prueba.ts`.
- Pruebas de navegador: `e2e/api-con-reloj.cjs` levanta la API compilada con la hora de cada prueba (`RELOJ_E2E`).

**Para volver al reloj fijo:** la etiqueta `antes-de-quitar-reloj-fijo` marca el estado previo (`8722d07`).
Se revierte con `git revert 2e438ab 480b3d1`, se pone `RELOJ_FIJO=2026-09-22T12:00:00-05:00` en el `.env` y se recarga
la base con `npm run db:recrear -- --confirmar`.

## 5. Estado de las pruebas

| Suite | Estado |
|---|---|
| Motor (`packages/finance`, Jest) | 265 pasan |
| API unitarias | 52 pasan |
| API integración | 115 pasan hasta `d10b76f`; falta correrlas después de `bdf2e5c`, `8722d07` y de quitar el reloj fijo |
| Web (Vitest) | falta correrlas después de los últimos cambios |
| Navegador (Playwright) | falta correrlas: usan el nuevo `e2e/api-con-reloj.cjs` |

```
npm test
npm run test:integracion
npm run test:e2e
```

## 6. Pendientes

1. Correr las suites de la sección 5 y corregir lo que falle.
2. Actualizar el informe (v11): la fórmula de la mora (6.3i) todavía dice que se calcula sobre el total; ahora es sobre
   el capital en compras y sobre la cuota completa en cuotas. Agregar el compensatorio hasta el pago efectivo, el pago
   anticipado, la cancelación anticipada, los reportes de deuda a la fecha y que ya no hay reloj fijo. Las capturas y
   cifras del 22/09 del informe y del guion se pueden mantener como ejemplo de los juegos de prueba.
3. Antes de grabar el video: `npm run db:recrear -- --confirmar` para quitar los datos de prueba ("Prueba Clase",
   "Rosa Quispe Huaman", "Jorge Paredez") y revisar `docs/guia_demo.md`, que ahora describe la demo con fecha real.
4. Entrega en Blackboard: archivos reales (sin enlaces): informe con anexos, código fuente completo sin `node_modules`,
   script de la base de datos, PPT y video.

## 7. Cómo levantar

```
npm install
npm run db:recrear -- --confirmar
npm run demo
```
Web en http://localhost:8080 (Rosa: `rosa@vecinopay.test` / `Tienda#2026`) y API en http://localhost:3000/api/docs.
