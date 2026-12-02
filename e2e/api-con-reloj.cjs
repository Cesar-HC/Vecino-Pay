// Solo para las pruebas de navegador. La API ya no tiene reloj fijo: siempre usa la hora real.
// Para que las pruebas reproduzcan los juegos del informe (22/09/2026, 26/09, 01/10...), este script
// levanta la API compilada reemplazando su proveedor de hora, igual que hacen las pruebas de integración.
// Vive en e2e/ y nunca en apps/api/src.
const path = require('node:path');
const { createRequire } = require('node:module');

const RAIZ = path.resolve(__dirname, '..');
const API = path.join(RAIZ, 'apps', 'api');
const desdeApi = createRequire(path.join(API, 'package.json'));
desdeApi('reflect-metadata');
const dist = (archivo) => require(path.join(API, 'dist', archivo));

async function main() {
  const instante = new Date(process.env.RELOJ_E2E ?? '');
  if (Number.isNaN(instante.getTime())) throw new Error('RELOJ_E2E debe ser ISO 8601 con desplazamiento.');

  const { Test } = desdeApi('@nestjs/testing');
  const { DocumentBuilder, SwaggerModule } = desdeApi('@nestjs/swagger');
  const helmetModulo = desdeApi('helmet');
  const helmet = helmetModulo.default ?? helmetModulo;
  const { Settings } = desdeApi('luxon');
  const { AppModule, configurarApp } = dist('app.module.js');
  const { RELOJ } = dist('reloj/reloj.js');
  const { cargarConfiguracion } = dist('config/configuracion.js');

  const config = cargarConfiguracion(process.env);
  Settings.defaultZone = 'America/Lima';
  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(RELOJ)
    .useValue({ ahora: () => new Date(instante) })
    .compile();
  const app = modulo.createNestApplication();
  configurarApp(app);
  app.use(helmet());
  app.enableCors({ origin: config.corsOrigenes });
  const documento = new DocumentBuilder().setTitle('VecinoPay API (pruebas de navegador)').addBearerAuth().build();
  SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, documento));
  await app.listen(config.puerto);
  console.log(`API de pruebas en ${config.puerto} con la hora ${process.env.RELOJ_E2E}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
