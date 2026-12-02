import { BadRequestException, INestApplication, Module, ValidationError, ValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { GuardAutenticacion, GuardRoles } from './auth/guardias';
import { BdModule } from './bd/bd.module';
import { ClientesController, ClientesService } from './clientes/clientes';
import { FiltroErrores } from './comun/error-negocio';
import { ComprasController, ComprasService } from './compras/compras';
import { cargarConfiguracion } from './config/configuracion';
import { CorteService, CortesController } from './cortes/cortes';
import { DeudaController, DeudaService, DeudaTiendaController } from './deuda/deuda';
import { ListadosController, ListadosService } from './listados/listados';
import { MiController, MiService } from './mi/mi';
import { NegocioController, NegocioService } from './negocio/negocio';
import { PlataformaController } from './plataforma/plataforma.controller';
import { PlataformaService } from './plataforma/plataforma.service';
import { ProductosController, ProductosService } from './productos/productos';
import { SaludController } from './salud.controller';

@Module({
  imports: [
    BdModule,
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([
      { name: 'usuario', ttl: 60000, limit: 10 },
      { name: 'ip', ttl: 60000, limit: 60, getTracker: (req) => String(req.ip) },
    ]),
    JwtModule.registerAsync({
      global: true,
      useFactory: () => ({
        secret: cargarConfiguracion(process.env).jwtSecreto,
        signOptions: { algorithm: 'HS256', expiresIn: '8h' },
        verifyOptions: { algorithms: ['HS256'] },
      }),
    }),
  ],
  controllers: [
    SaludController,
    AuthController,
    PlataformaController,
    ProductosController,
    ClientesController,
    ComprasController,
    CortesController,
    ListadosController,
    DeudaController,
    DeudaTiendaController,
    NegocioController,
    MiController,
  ],
  providers: [
    AuthService,
    PlataformaService,
    ProductosService,
    ClientesService,
    ComprasService,
    CorteService,
    ListadosService,
    DeudaService,
    NegocioService,
    MiService,
    { provide: APP_GUARD, useClass: GuardAutenticacion },
    { provide: APP_GUARD, useClass: GuardRoles },
    { provide: APP_FILTER, useClass: FiltroErrores },
  ],
})
export class AppModule {}

/** Los mensajes propios ya están en español; los de la librería se reemplazan (Tabla 11). */
function mensajesEnEspanol(errores: ValidationError[], padre = ''): string[] {
  const mensajes = errores.flatMap((e) => {
    const campo = padre ? `${padre}.${e.property}` : e.property;
    if (e.children?.length) return mensajesEnEspanol(e.children, campo);
    return Object.entries(e.constraints ?? {}).map(([regla, mensaje]) => {
      if (regla === 'whitelistValidation') return `El campo ${campo} no está permitido.`;
      return /\b(must|should)\b/.test(mensaje) ? `El campo ${campo} no es válido.` : mensaje;
    });
  });
  return [...new Set(mensajes)];
}

/** Lo que comparten el arranque real y las pruebas. */
export function configurarApp(app: INestApplication) {
  app.setGlobalPrefix('api');
  // Solo nginx llega a la API (publicada en 127.0.0.1): su cabecera da la IP real para el límite de intentos.
  app.getHttpAdapter().getInstance().set('trust proxy', 1);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (errores) => new BadRequestException(mensajesEnEspanol(errores)),
    }),
  );
}
