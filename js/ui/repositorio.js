// Acceso de la interfaz al repositorio de datos (ADR-002). La base se abre una
// sola vez y todas las pantallas comparten la misma conexión.

import { abrirRepositorio } from "../datos/repositorio.js";

let pendiente = null;

/** @returns {Promise<Awaited<ReturnType<typeof abrirRepositorio>>>} */
export function obtenerRepositorio() {
  pendiente ??= abrirRepositorio().catch((error) => {
    // Si falla, el siguiente intento vuelve a abrirla.
    pendiente = null;
    throw error;
  });
  return pendiente;
}
