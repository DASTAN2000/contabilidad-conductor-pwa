// Campo numérico con punto de miles mientras se escribe ("40000" → "40.000").
// Solo acepta dígitos y el cursor queda después del mismo dígito. Viene de la
// prueba de concepto (poc/captura), donde se probó en Android.

import { formatearMontoEscrito, posicionTrasDigitos, soloDigitos } from "../dominio/monto.js";

/**
 * Conecta el formato a un campo de texto.
 * @param {HTMLInputElement} campo
 * @param {() => void} [alCambiar] Se llama después de cada cambio.
 */
export function conectarCampoConMiles(campo, alCambiar) {
  let anterior = campo.value;

  campo.addEventListener("input", (evento) => {
    if (evento.isComposing) return;
    const cursor = campo.selectionStart ?? campo.value.length;
    let digitos = soloDigitos(campo.value);
    let digitosAntesDelCursor = soloDigitos(campo.value.slice(0, cursor)).length;

    // Si al borrar solo desapareció un punto, el formato lo volvería a poner y
    // parecería que Borrar no hace nada: se borra también el dígito anterior.
    if (
      evento.inputType === "deleteContentBackward" &&
      digitos === soloDigitos(anterior) &&
      digitosAntesDelCursor > 0
    ) {
      digitos = digitos.slice(0, digitosAntesDelCursor - 1) + digitos.slice(digitosAntesDelCursor);
      digitosAntesDelCursor -= 1;
    }

    const formateado = formatearMontoEscrito(digitos);
    if (formateado !== campo.value) {
      campo.value = formateado;
      const posicion = posicionTrasDigitos(formateado, digitosAntesDelCursor);
      campo.setSelectionRange(posicion, posicion);
    }
    anterior = formateado;
    alCambiar?.();
  });

  return {
    /** Cambia el valor desde el código, ya formateado. */
    poner(valor) {
      campo.value = formatearMontoEscrito(String(valor ?? ""));
      anterior = campo.value;
    },
  };
}
