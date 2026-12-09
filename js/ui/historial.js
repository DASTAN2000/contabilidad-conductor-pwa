// Formularios que se abren dentro de una pantalla (registrar carrera, cerrar
// turno, registrar gasto, corregir turno): el botón Atrás de Android los
// cierra y deja al conductor en la pantalla de origen.
//
// En Chrome se usa CloseWatcher, la interfaz hecha para esto: no agrega
// entradas al historial. Con history.pushState, Chrome en Android puede
// saltar la entrada y Atrás no hacía nada (hallazgo de la prueba en Android).
// Donde no hay CloseWatcher, se usa una entrada propia en el historial.

const MARCA = "cuadreFormulario";

/**
 * @param {{ alVolver: () => void, senal?: AbortSignal }} opciones
 *   alVolver se llama cuando el conductor toca "Atrás" con el formulario abierto.
 */
export function crearEntradaDeHistorial({ alVolver, senal }) {
  return "CloseWatcher" in window ? conCloseWatcher({ alVolver, senal }) : conHistorial({ alVolver, senal });
}

function conCloseWatcher({ alVolver, senal }) {
  let vigilante = null;
  senal?.addEventListener("abort", () => vigilante?.destroy());
  return {
    /** Al abrir el formulario; si ya está abierto, no hace nada. */
    abrir() {
      if (vigilante) return;
      vigilante = new CloseWatcher();
      vigilante.addEventListener("close", () => {
        vigilante = null;
        alVolver();
      });
    },
    /** Al cerrar el formulario con sus propios botones. */
    cerrar() {
      vigilante?.destroy();
      vigilante = null;
    },
  };
}

function conHistorial({ alVolver, senal }) {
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
    abrir() {
      if (abierta) return;
      history.pushState({ [MARCA]: true }, "", location.href);
      abierta = true;
    },
    cerrar() {
      if (!abierta) return;
      abierta = false;
      history.back();
    },
  };
}
