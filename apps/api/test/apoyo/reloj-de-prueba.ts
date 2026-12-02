import { Reloj } from '../../src/reloj/reloj';

/** Hora fija para pruebas unitarias. La app ya no tiene reloj fijo: solo las pruebas lo usan. */
export class RelojDePrueba implements Reloj {
  private readonly instante: Date;
  constructor(iso: string) {
    if (!/(Z|[+-]\d{2}:\d{2})$/.test(iso) || Number.isNaN(Date.parse(iso))) {
      throw new Error('La hora de la prueba debe ser ISO 8601 con desplazamiento.');
    }
    this.instante = new Date(iso);
  }
  ahora(): Date {
    return new Date(this.instante);
  }
}
