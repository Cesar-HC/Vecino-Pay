export const RELOJ = Symbol('RELOJ');

/** Única fuente de la hora de una operación: siempre la hora real del servidor, interpretada en Lima. */
export interface Reloj {
  ahora(): Date;
}

export class RelojSistema implements Reloj {
  ahora(): Date {
    return new Date();
  }
}
