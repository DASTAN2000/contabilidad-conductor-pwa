// Textos que se repiten en varias pantallas.

/** Termina una frase con punto, sin duplicarlo después de "p. m.". */
export function frase(texto) {
  return texto.endsWith(".") ? texto : `${texto}.`;
}

/** "1 carrera" o "3 carreras". */
export function textoDeCantidad(cantidad) {
  return cantidad === 1 ? "1 carrera" : `${cantidad} carreras`;
}
