// Rutas de Cuadre. Navegación por "#" para que funcione en GitHub Pages
// sin configurar el servidor. Módulo puro: no usa el DOM, se prueba con Node.

/** Pantallas del incremento 1, en el orden de la navegación. */
export const RUTAS = Object.freeze([
  Object.freeze({ id: "inicio", hash: "#/", titulo: "Inicio" }),
  Object.freeze({ id: "turno", hash: "#/turno", titulo: "Turno" }),
  Object.freeze({ id: "gastos", hash: "#/gastos", titulo: "Gastos" }),
  Object.freeze({ id: "turnos", hash: "#/turnos", titulo: "Turnos" }),
  Object.freeze({ id: "datos", hash: "#/datos", titulo: "Datos" }),
]);

const RUTA_INICIO = RUTAS[0];

/**
 * Devuelve la ruta que corresponde a un hash de la URL.
 * "", "#" y "#/" llevan a Inicio; una barra final se ignora.
 * @param {string} hash Por ejemplo, location.hash.
 * @returns {{ id: string, hash: string, titulo: string } | null} null si no existe.
 */
export function resolverRuta(hash) {
  const texto = String(hash ?? "").trim();
  if (texto === "" || texto === "#" || texto === "#/") return RUTA_INICIO;
  const normalizado = texto.length > 2 && texto.endsWith("/") ? texto.slice(0, -1) : texto;
  return RUTAS.find((ruta) => ruta.hash === normalizado) ?? null;
}
