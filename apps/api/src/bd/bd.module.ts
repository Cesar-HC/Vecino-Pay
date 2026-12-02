import { Global, Module } from '@nestjs/common';
import { RELOJ, RelojSistema } from '../reloj/reloj';
import { BdService } from './bd.service';
import { PrismaService } from './prisma.service';

@Global()
@Module({
  providers: [
    PrismaService,
    BdService,
    // Siempre la hora real. Las pruebas automáticas reemplazan este proveedor desde su propio código.
    { provide: RELOJ, useClass: RelojSistema },
  ],
  exports: [BdService, RELOJ],
})
export class BdModule {}
