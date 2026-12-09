// Montos en pesos colombianos: enteros, sin decimales, con punto de miles.
// Funciones puras (ADR-001). Tomadas de la prueba de concepto (poc/captura).

/** Validación de longitud (RNF-11): hasta 9 dígitos (menos de mil millones). */
export const MAXIMO_DIGITOS = 9;

/** Monto más alto que se acepta: 999.999.999 (RNF-11). */
export const MONTO_MAXIMO = 10 ** MAXIMO_DIGITOS - 1;

/** Límite de verificación por defecto (RN-09, documento 04). */
export const LIMITE_VERIFICACION_POR_DEFECTO = 200000;

/** Conserva solo los dígitos de un texto. */
export function soloDigitos(texto) {
  return String(texto ?? "").replace(/\D/g, "");
}

/**
 * Interpreta el texto de un campo de monto (RN-06, RN-18).
 * Acepta solo dígitos; ignora espacios y puntos de miles.
 * @param {string} texto
 * @returns {{ valido: true, monto: number } | { valido: false, error: string }}
 */
export function interpretarMonto(texto) {
  const limpio = String(texto ?? "").replace(/[\s.]/g, "");
  if (limpio === "") {
    return { valido: false, error: "Escribe el monto." };
  }
  if (!/^\d+$/.test(limpio)) {
    return { valido: false, error: "El monto solo puede tener números." };
  }
  if (limpio.length > MAXIMO_DIGITOS) {
    return { valido: false, error: "El monto es demasiado grande." };
  }
  const monto = Number(limpio);
  if (monto <= 0) {
    return { valido: false, error: "El monto debe ser mayor que 0." };
  }
  return { valido: true, monto };
}

/**
 * Formatea el monto mientras se escribe: solo dígitos (hasta 9), sin ceros a
 * la izquierda y con punto de miles. Ejemplo: "40000" → "40.000".
 * @param {string} texto
 * @returns {string}
 */
export function formatearMontoEscrito(texto) {
  const digitos = soloDigitos(texto).replace(/^0+(?=\d)/, "").slice(0, MAXIMO_DIGITOS);
  return digitos.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/**
 * Posición del cursor en un texto formateado justo después de la cantidad de
 * dígitos indicada, para que el cursor no salte al final al formatear.
 * @param {string} textoFormateado
 * @param {number} cantidadDigitos
 * @returns {number}
 */
export function posicionTrasDigitos(textoFormateado, cantidadDigitos) {
  if (cantidadDigitos <= 0) return 0;
  let vistos = 0;
  for (let i = 0; i < textoFormateado.length; i++) {
    if (/\d/.test(textoFormateado[i])) vistos++;
    if (vistos === cantidadDigitos) return i + 1;
  }
  return textoFormateado.length;
}

/**
 * RN-09: un monto mayor al límite de verificación se confirma antes de
 * guardarlo. No se bloquea.
 * @param {number} monto
 * @param {number} limiteVerificacion
 */
export function requiereVerificacion(monto, limiteVerificacion = LIMITE_VERIFICACION_POR_DEFECTO) {
  return monto > limiteVerificacion;
}

const formatoMiles = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });

/** Monto en COP sin decimales y con punto de miles: "$ 52.000" o "-$ 4.000". */
export function formatoCOP(monto) {
  const signo = monto < 0 ? "-" : "";
  return `${signo}$ ${formatoMiles.format(Math.abs(monto))}`;
}

/** Valida que un valor sea un entero dentro de un rango (RNF-11). */
export function esEnteroEnRango(valor, minimo, maximo = Number.MAX_SAFE_INTEGER) {
  return Number.isSafeInteger(valor) && valor >= minimo && valor <= maximo;
}
