// Reglas de los gastos, los apartados y el fondo del carro (documento 02,
// RN-18 a RN-21). Funciones puras (ADR-001). Trabajan con los campos de los
// almacenes "gastos" y "apartados" del documento 04.

import { esEnteroEnRango, formatoCOP, MONTO_MAXIMO } from "./monto.js";
import { esFechaNegocioValida, fechaNegocio } from "./fechas.js";
import { turnoAbierto } from "./turnos.js";

/** RN-19: la gasolina es gasto operativo; lo demás es gasto de fondo. */
export const TIPOS_DE_GASTO = Object.freeze({ operativo: "operativo", fondo: "fondo" });

/** RN-19 y HU-07, criterio 1: categorías de gasto con su nombre y su tipo. */
export const CATEGORIAS_DE_GASTO = Object.freeze({
  gasolina: Object.freeze({ nombre: "Gasolina", tipo: TIPOS_DE_GASTO.operativo }),
  parqueadero: Object.freeze({ nombre: "Parqueadero pagado", tipo: TIPOS_DE_GASTO.fondo }),
  lavado: Object.freeze({ nombre: "Lavado", tipo: TIPOS_DE_GASTO.fondo }),
  mantenimiento: Object.freeze({ nombre: "Mantenimiento realizado", tipo: TIPOS_DE_GASTO.fondo }),
});

/** RN-20: los dos apartados que se registran al cerrar un turno. */
export const CATEGORIAS_DE_APARTADO = Object.freeze({
  mantenimiento: "Mantenimiento",
  parqueadero: "Parqueadero",
});

/** Documento 04, configuración: últimos apartados al empezar. */
export const APARTADOS_POR_DEFECTO = Object.freeze({ mantenimiento: 0, parqueadero: 0 });

/** Documento 04: la nota de un gasto tiene hasta 100 caracteres. */
export const MAXIMO_CARACTERES_NOTA = 100;

/**
 * RN-19: el tipo se deriva de la categoría y no se guarda (documento 04).
 * @param {string} categoria
 * @returns {"operativo" | "fondo" | null} null si la categoría no existe.
 */
export function tipoDeGasto(categoria) {
  return Object.hasOwn(CATEGORIAS_DE_GASTO, categoria ?? "") ? CATEGORIAS_DE_GASTO[categoria].tipo : null;
}

/** true si el gasto se paga con el dinero apartado (RN-19). */
export function esGastoDeFondo(gasto) {
  return tipoDeGasto(gasto.categoria) === TIPOS_DE_GASTO.fondo;
}

/** true si el gasto se paga con el dinero del turno (RN-19). */
export function esGastoOperativo(gasto) {
  return tipoDeGasto(gasto.categoria) === TIPOS_DE_GASTO.operativo;
}

/**
 * HU-07, criterios 2 y 3: con un turno abierto, el gasto nuevo queda asociado
 * a ese turno y con su fecha; sin turno abierto, queda sin turno y con la
 * fecha actual. Ambas cosas se pueden cambiar antes de guardar.
 * @param {Array<object>} turnos
 * @param {string|Date} ahora
 * @returns {{ turnoId: string|null, fechaNegocio: string }}
 */
export function asociacionInicialDeGasto(turnos, ahora) {
  const abierto = turnoAbierto(turnos);
  if (abierto) return { turnoId: abierto.id, fechaNegocio: abierto.fechaNegocio };
  return { turnoId: null, fechaNegocio: fechaNegocio(ahora) };
}

/**
 * Revisa las reglas de un gasto (RN-18, RN-19 y documento 04).
 * @param {object} gasto
 * @returns {string[]} Errores; vacío si el gasto es válido.
 */
export function erroresDeGasto(gasto) {
  const errores = [];
  if (gasto.turnoId !== null && (typeof gasto.turnoId !== "string" || gasto.turnoId === "")) {
    errores.push("El turno asociado no es válido.");
  }
  if (!esFechaNegocioValida(gasto.fechaNegocio)) {
    errores.push("La fecha del gasto no es válida.");
  }
  if (tipoDeGasto(gasto.categoria) === null) {
    errores.push("Elige la categoría: gasolina, parqueadero pagado, lavado o mantenimiento realizado.");
  }
  if (!esEnteroEnRango(gasto.monto, 1, MONTO_MAXIMO)) {
    errores.push("El monto debe ser un número entero mayor que 0.");
  }
  if (gasto.nota !== undefined && (typeof gasto.nota !== "string" || gasto.nota.length > MAXIMO_CARACTERES_NOTA)) {
    errores.push(`La nota puede tener hasta ${MAXIMO_CARACTERES_NOTA} caracteres.`);
  }
  return errores;
}

/**
 * Valida un gasto nuevo y lo arma con los campos del documento 04. La nota se
 * guarda sin espacios sobrantes y se omite si queda vacía.
 * @param {{ turnoId?: string|null, fechaNegocio: string, categoria: string, monto: number, nota?: string }} datos
 * @returns {{ valido: true, gasto: object } | { valido: false, error: string }}
 */
export function validarNuevoGasto({ turnoId = null, fechaNegocio: fecha, categoria, monto, nota }) {
  const gasto = { turnoId, fechaNegocio: fecha, categoria, monto };
  const notaLimpia = typeof nota === "string" ? nota.trim() : nota;
  if (notaLimpia !== undefined && notaLimpia !== "") gasto.nota = notaLimpia;
  const errores = erroresDeGasto(gasto);
  if (errores.length > 0) return { valido: false, error: errores[0] };
  return { valido: true, gasto };
}

/**
 * RN-20: los apartados se sugieren con el último valor de cada uno. Si lo
 * guardado no es válido, se sugiere 0.
 * @param {{ mantenimiento?: number, parqueadero?: number } | null} ultimosApartados
 */
export function apartadosSugeridos(ultimosApartados) {
  const sugeridos = {};
  for (const categoria of Object.keys(CATEGORIAS_DE_APARTADO)) {
    const valor = ultimosApartados?.[categoria];
    sugeridos[categoria] = esEnteroEnRango(valor, 0, MONTO_MAXIMO) ? valor : APARTADOS_POR_DEFECTO[categoria];
  }
  return sugeridos;
}

/**
 * Revisa las reglas de un apartado (RN-20 y documento 04).
 * @param {object} apartado
 * @returns {string[]} Errores; vacío si el apartado es válido.
 */
export function erroresDeApartado(apartado) {
  const errores = [];
  if (typeof apartado.turnoId !== "string" || apartado.turnoId === "") {
    errores.push("El apartado debe pertenecer a un turno.");
  }
  if (!esFechaNegocioValida(apartado.fechaNegocio)) {
    errores.push("La fecha del apartado no es válida.");
  }
  if (!Object.hasOwn(CATEGORIAS_DE_APARTADO, apartado.categoria ?? "")) {
    errores.push("El apartado debe ser de mantenimiento o de parqueadero.");
  }
  if (!esEnteroEnRango(apartado.monto, 0, MONTO_MAXIMO)) {
    errores.push("El apartado debe ser un número entero, 0 o mayor.");
  }
  return errores;
}

/**
 * RN-20 y HU-02, criterio 4: al cerrar un turno se registran los dos
 * apartados, aunque alguno sea 0. Copian el turno y su fecha de negocio.
 * @param {object} turno
 * @param {{ mantenimiento: number, parqueadero: number }} montos
 * @returns {{ valido: true, apartados: object[] } | { valido: false, error: string }}
 */
export function validarApartadosDelCierre(turno, montos) {
  const apartados = Object.keys(CATEGORIAS_DE_APARTADO).map((categoria) => ({
    turnoId: turno.id,
    fechaNegocio: turno.fechaNegocio,
    categoria,
    monto: montos?.[categoria],
  }));
  for (const apartado of apartados) {
    const errores = erroresDeApartado(apartado);
    if (errores.length > 0) return { valido: false, error: errores[0] };
  }
  return { valido: true, apartados };
}

/**
 * RN-21: fondo del carro = suma de todos los apartados − suma de todos los
 * gastos de fondo, desde el primer registro. No se reinicia por semana ni por
 * mes y puede quedar negativo.
 * @param {Array<object>} apartados
 * @param {Array<object>} gastos Todos los gastos; solo cuentan los de fondo.
 */
export function fondoDelCarro(apartados, gastos) {
  let fondo = 0;
  for (const apartado of apartados) fondo += apartado.monto;
  for (const gasto of gastos) if (esGastoDeFondo(gasto)) fondo -= gasto.monto;
  return fondo;
}

/**
 * RN-21 y HU-07, criterio 5: advertencia cuando el fondo del carro queda
 * negativo; null si no hace falta.
 * @param {number} fondo
 */
export function advertenciaDeFondo(fondo) {
  if (fondo >= 0) return null;
  return `El fondo del carro quedó en ${formatoCOP(fondo)}: gastaste más de lo que has apartado.`;
}

/**
 * HU-07: gastos del más reciente al más antiguo, por fecha y, en la misma
 * fecha, por el momento en que se registraron. No cambia la lista recibida.
 * @param {Array<object>} gastos
 */
export function ordenarGastosRecientes(gastos) {
  return [...gastos].sort(
    (a, b) => b.fechaNegocio.localeCompare(a.fechaNegocio) || String(b.creadoEn ?? "").localeCompare(String(a.creadoEn ?? "")),
  );
}
