// Reglas de los turnos (documento 02, RN-01 a RN-05). Funciones puras (ADR-001).
// Trabajan con los campos del almacén "turnos" del documento 04.

import { esEnteroEnRango } from "./monto.js";
import { esInstanteValido, fechaNegocio, duracionHoras } from "./fechas.js";

export const ESTADOS_TURNO = Object.freeze({ abierto: "abierto", cerrado: "cerrado" });

/** Validación de rango (RNF-11): un odómetro de hasta 7 dígitos. */
export const MAXIMO_KM = 9_999_999;

const formatoMilesKm = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });

/** Km con punto de miles: "45.320 km". */
export function formatoKm(km) {
  return `${formatoMilesKm.format(km)} km`;
}

/**
 * Interpreta el texto de un campo de km (RNF-11). Acepta solo dígitos;
 * ignora espacios y puntos de miles. A diferencia de un monto, puede ser 0.
 * @param {string} texto
 * @returns {{ valido: true, km: number } | { valido: false, error: string }}
 */
export function interpretarKm(texto) {
  const limpio = String(texto ?? "").replace(/[\s.]/g, "");
  if (limpio === "") return { valido: false, error: "Escribe el km que marca el carro." };
  if (!/^\d+$/.test(limpio)) return { valido: false, error: "El km solo puede tener números." };
  const km = Number(limpio);
  if (km > MAXIMO_KM) return { valido: false, error: "El km tiene demasiados dígitos." };
  return { valido: true, km };
}

/**
 * RN-05: el turno abierto, si hay uno.
 * @param {Array<{ estado: string }>} turnos
 */
export function turnoAbierto(turnos) {
  return turnos.find((t) => t.estado === ESTADOS_TURNO.abierto) ?? null;
}

/**
 * El último turno cerrado, por hora de inicio. Sirve para sugerir el km
 * inicial del turno siguiente (RN-04).
 * @param {Array<{ estado: string, inicio: string }>} turnos
 */
export function ultimoTurnoCerrado(turnos) {
  let ultimo = null;
  for (const turno of turnos) {
    if (turno.estado !== ESTADOS_TURNO.cerrado) continue;
    if (!ultimo || Date.parse(turno.inicio) > Date.parse(ultimo.inicio)) ultimo = turno;
  }
  return ultimo;
}

/** RN-04: km inicial sugerido = km final del turno anterior, o null si no hay. */
export function kmInicialSugerido(turnoAnterior) {
  return turnoAnterior?.kmFinal ?? null;
}

/**
 * RN-04: km fuera de turno = km inicial − km final del turno anterior.
 * Es 0 si no hay turno anterior o si el km inicial no es mayor.
 */
export function kmFueraDeTurno(kmInicial, turnoAnterior) {
  const kmFinalAnterior = kmInicialSugerido(turnoAnterior);
  if (kmFinalAnterior === null) return 0;
  return Math.max(0, kmInicial - kmFinalAnterior);
}

/**
 * Valida los datos para iniciar un turno (HU-01) y devuelve el turno a guardar.
 * @param {{ inicio: string, kmInicial: number, turnos: Array<object> }} datos
 * @returns {{ valido: true, turno: object, advertencias: string[] } | { valido: false, error: string }}
 */
export function validarInicioTurno({ inicio, kmInicial, turnos }) {
  if (turnoAbierto(turnos)) {
    return { valido: false, error: "Ya hay un turno abierto. Ciérralo antes de iniciar otro." };
  }
  if (!esInstanteValido(inicio)) {
    return { valido: false, error: "La hora de inicio no es válida." };
  }
  if (!esEnteroEnRango(kmInicial, 0, MAXIMO_KM)) {
    return { valido: false, error: "El km inicial debe ser un número entero de 0 en adelante." };
  }

  const anterior = ultimoTurnoCerrado(turnos);
  const advertencias = [];
  const kmFinalAnterior = kmInicialSugerido(anterior);
  if (kmFinalAnterior !== null && kmInicial < kmFinalAnterior) {
    advertencias.push(
      `El km inicial es menor que el km final del turno anterior (${formatoKm(kmFinalAnterior)}). Revisa que esté bien escrito.`,
    );
  }

  return {
    valido: true,
    advertencias,
    turno: {
      estado: ESTADOS_TURNO.abierto,
      inicio,
      fechaNegocio: fechaNegocio(inicio),
      kmInicial,
      kmFueraDeTurno: kmFueraDeTurno(kmInicial, anterior),
    },
  };
}

/**
 * Revisa las reglas de un turno completo (RN-01). Sirve para cerrar un turno
 * (HU-02) y para corregir uno cerrado (HU-03).
 * @param {object} turno
 * @returns {string[]} Errores; vacío si el turno es válido.
 */
export function erroresDeTurno(turno) {
  const errores = [];
  if (!Object.values(ESTADOS_TURNO).includes(turno.estado)) {
    errores.push("El estado del turno no es válido.");
  }
  if (!esInstanteValido(turno.inicio)) {
    errores.push("La hora de inicio no es válida.");
  }
  if (!esEnteroEnRango(turno.kmInicial, 0, MAXIMO_KM)) {
    errores.push("El km inicial debe ser un número entero de 0 en adelante.");
  }
  if (turno.estado === ESTADOS_TURNO.cerrado) {
    if (!esInstanteValido(turno.fin)) {
      errores.push("La hora de fin no es válida.");
    } else if (esInstanteValido(turno.inicio) && Date.parse(turno.fin) <= Date.parse(turno.inicio)) {
      errores.push("La hora de fin debe ser posterior a la hora de inicio.");
    }
    if (!esEnteroEnRango(turno.kmFinal, 0, MAXIMO_KM)) {
      errores.push("El km final debe ser un número entero de 0 en adelante.");
    } else if (Number.isSafeInteger(turno.kmInicial) && turno.kmFinal < turno.kmInicial) {
      errores.push(`El km final no puede ser menor que el km inicial (${formatoKm(turno.kmInicial)}).`);
    }
  }
  return errores;
}

/**
 * Valida el cierre de un turno abierto (HU-02, criterios 1 y 2) y devuelve el
 * turno cerrado. El km recorrido no se guarda: se calcula (RN-02).
 * @param {object} turno El turno abierto.
 * @param {{ fin: string, kmFinal: number }} cierre
 * @returns {{ valido: true, turno: object } | { valido: false, error: string }}
 */
export function validarCierreTurno(turno, { fin, kmFinal }) {
  if (turno.estado !== ESTADOS_TURNO.abierto) {
    return { valido: false, error: "El turno ya está cerrado." };
  }
  const cerrado = { ...turno, estado: ESTADOS_TURNO.cerrado, fin, kmFinal };
  const errores = erroresDeTurno(cerrado);
  if (errores.length > 0) return { valido: false, error: errores[0] };
  return { valido: true, turno: cerrado };
}

/** RN-02: km recorrido = km final − km inicial; null si el turno sigue abierto. */
export function kmRecorrido(turno) {
  if (turno.estado !== ESTADOS_TURNO.cerrado) return null;
  return turno.kmFinal - turno.kmInicial;
}

/** Horas del turno; null si sigue abierto. */
export function horasDelTurno(turno) {
  if (turno.estado !== ESTADOS_TURNO.cerrado) return null;
  return duracionHoras(turno.inicio, turno.fin);
}

/**
 * RN-04 y RN-29: al corregir o eliminar un turno cambia el km fuera de turno
 * de los turnos posteriores. Recalcula todos en orden de inicio y devuelve
 * solo los que cambian, ya con el valor nuevo.
 * @param {Array<object>} turnos
 * @returns {Array<object>}
 */
export function turnosConKmFueraDeTurnoNuevo(turnos) {
  const ordenados = [...turnos].sort((a, b) => Date.parse(a.inicio) - Date.parse(b.inicio));
  const cambiados = [];
  let anteriorCerrado = null;
  for (const turno of ordenados) {
    const valor = kmFueraDeTurno(turno.kmInicial, anteriorCerrado);
    if (valor !== turno.kmFueraDeTurno) cambiados.push({ ...turno, kmFueraDeTurno: valor });
    if (turno.estado === ESTADOS_TURNO.cerrado) anteriorCerrado = turno;
  }
  return cambiados;
}

/** RN-32: km recorrido a partir del cual se pide confirmar el km final. */
export const KM_RECORRIDO_PARA_VERIFICAR = 1000;

/**
 * RN-32: un km recorrido mayor que 1.000 km se confirma antes de guardar.
 * No se bloquea.
 * @param {number} kmInicial
 * @param {number} kmFinal
 */
export function requiereVerificacionDeKm(kmInicial, kmFinal) {
  return kmFinal - kmInicial > KM_RECORRIDO_PARA_VERIFICAR;
}

/** RN-33: horas sin carreras a partir de las cuales se avisa que el turno sigue abierto. */
export const HORAS_PARA_AVISO_DE_TURNO_ABIERTO = 5;

/**
 * RN-33: aviso de turno abierto olvidado. Devuelve null si no hace falta
 * avisar. Si avisa, sugiere como fin la hora de la última carrera; sin
 * carreras no hay sugerencia (null) y se usa la hora actual (RN-01).
 * El sistema nunca cierra el turno por su cuenta.
 * @param {object|null} turno El turno abierto.
 * @param {Array<{ turnoId: string, registradaEn: string }>} carreras
 * @param {string|Date} ahora
 * @returns {{ ultimaActividad: string, finSugerido: string|null } | null}
 */
export function avisoDeTurnoAbierto(turno, carreras, ahora) {
  if (!turno || turno.estado !== ESTADOS_TURNO.abierto) return null;
  let ultimaCarrera = null;
  for (const carrera of carreras) {
    if (carrera.turnoId !== turno.id) continue;
    if (!ultimaCarrera || Date.parse(carrera.registradaEn) > Date.parse(ultimaCarrera.registradaEn)) ultimaCarrera = carrera;
  }
  const ultimaActividad = ultimaCarrera?.registradaEn ?? turno.inicio;
  const horas = duracionHoras(ultimaActividad, ahora);
  if (horas <= HORAS_PARA_AVISO_DE_TURNO_ABIERTO) return null;
  return { ultimaActividad, finSugerido: ultimaCarrera?.registradaEn ?? null };
}

/**
 * HU-03: solo los campos que el conductor cambió al corregir un turno. Un
 * campo de instante sin cambios conserva su valor exacto (con segundos), por
 * eso quien llama pasa el instante original cuando la fecha y la hora que se
 * muestran no cambiaron. Si el objeto queda vacío, no hay nada que guardar.
 * @param {object} turno
 * @param {{ inicio: string, fin: string, kmInicial: number, kmFinal: number }} propuesto
 * @returns {object}
 */
export function cambiosDelTurno(turno, propuesto) {
  const cambios = {};
  for (const campo of ["inicio", "fin"]) {
    if (Date.parse(propuesto[campo]) !== Date.parse(turno[campo])) cambios[campo] = propuesto[campo];
  }
  for (const campo of ["kmInicial", "kmFinal"]) {
    if (propuesto[campo] !== turno[campo]) cambios[campo] = propuesto[campo];
  }
  return cambios;
}
