import { expect, test } from '@playwright/test';
import { entrarDueno } from '../ayudas/sesion';

// Prueba de humo: el entorno aparte levanta, la web llega a la API y las semillas están cargadas.
test('Rosa entra y D01 muestra las cifras del juego 1 al 22/09/2026', async ({ page }) => {
  await page.goto('/login');
  // Ya no hay franja de reloj fijo: la hora de la prueba (22/09/2026 12:00) la pone e2e/api-con-reloj.cjs.
  await entrarDueno(page, 'rosa@vecinopay.test');
  const cuerpo = page.locator('main');
  for (const cifra of ['S/ 502.72', 'S/ 228.42', 'S/ 4.80', 'S/ 0.00', 'S/ 20.01']) {
    await expect(cuerpo).toContainText(cifra);
  }
});
