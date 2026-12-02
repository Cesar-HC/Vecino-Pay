import { createElement, ReactNode } from 'react';

// MathML nativo: fracciones, subíndices y exponentes sin convertir fórmulas en imágenes.
export const simbolo = (texto: string) => createElement('mi', null, texto);
export const numero = (valor: string | number) => createElement('mn', null, valor);
export const operador = (texto: string) => createElement('mo', null, texto);
export const fila = (...contenido: ReactNode[]) => createElement('mrow', null, ...contenido);
export const fraccion = (a: ReactNode, b: ReactNode) => createElement('mfrac', null, a, b);
export const potencia = (a: ReactNode, b: ReactNode) => createElement('msup', null, a, b);
export const subindice = (a: string, b: string) => createElement('msub', null, simbolo(a), simbolo(b));
export const textoMatematico = (texto: string) => createElement('mtext', null, texto.replace(/ /g, '\u00a0'));
export const parentesis = (contenido: ReactNode) => fila(operador('('), contenido, operador(')'));

export function Ecuacion({ children, etiqueta }: { children: ReactNode; etiqueta: string }) {
  return <div className="overflow-x-auto rounded-xl border border-gray-200 bg-gray-50 px-5 py-4 text-xl" style={{ fontFamily: '"Cambria Math", "STIX Two Math", math, serif' }}>
    {createElement('math', {
      xmlns: 'http://www.w3.org/1998/Math/MathML', display: 'block', 'aria-label': etiqueta,
    }, children)}
  </div>;
}
