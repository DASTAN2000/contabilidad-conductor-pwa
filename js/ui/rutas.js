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

/**
 * Pantalla con la que arranca la aplicación. Al abrirla de nuevo (pestaña
 * nueva, dirección pegada, ícono instalado) siempre empieza en Inicio, aunque
 * la dirección traiga otra ruta: Chrome puede autocompletar la dirección con
 * una visitada antes, como "#/datos" (hallazgo de la prueba en Android). Al
 * recargar o al volver con Atrás se respeta la ruta de la dirección.
 * @param {string} hash location.hash
 * @param {string|undefined} tipoDeNavegacion "navigate", "reload", "back_forward" o "prerender".
 * @returns {boolean} true si hay que cambiar la dirección a Inicio.
 */
export function debeEmpezarEnInicio(hash, tipoDeNavegacion) {
  if (tipoDeNavegacion === "reload" || tipoDeNavegacion === "back_forward") return false;
  return resolverRuta(hash) !== RUTA_INICIO;
}
