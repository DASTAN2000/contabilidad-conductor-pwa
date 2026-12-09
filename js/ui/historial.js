// Formularios que se abren dentro de una pantalla (registrar carrera, cerrar
// turno, registrar gasto, corregir turno). Cada uno abre una entrada propia
// en el historial: así "Atrás" cierra el formulario y deja al conductor en
// la pantalla de origen, en vez de saltar a la pantalla anterior (hallazgo
// de la prueba en Android). La URL no cambia.

const MARCA = "cuadreFormulario";

/**
 * @param {{ alVolver: () => void, senal?: AbortSignal }} opciones
 *   alVolver se llama cuando el conductor toca "Atrás" con el formulario abierto.
 */
export function crearEntradaDeHistorial({ alVolver, senal }) {
  let abierta = false;

  window.addEventListener(
    "popstate",
    () => {
      if (!abierta || history.state?.[MARCA]) return;
      abierta = false; // "Atrás" ya quitó la entrada.
      alVolver();
    },
    { signal: senal },
  );

  return {
    /** Agrega la entrada al abrir el formulario; si ya está, no hace nada. */
    abrir() {
      if (abierta) return;
      history.pushState({ [MARCA]: true }, "", location.href);
      abierta = true;
    },
    /** Quita la entrada al cerrar el formulario con sus propios botones. */
    cerrar() {
      if (!abierta) return;
      abierta = false;
      history.back();
    },
  };
}
