// Fechas y horas. Los instantes se guardan en ISO 8601 UTC y la fecha de
// negocio se calcula en la zona horaria de Colombia (RN-03, documento 04).
// Funciones puras (ADR-001).

export const ZONA_HORARIA = "America/Bogota";

// Colombia usa UTC−5 todo el año, sin horario de verano.
const DESFASE_COLOMBIA = "-05:00";

const partesDeFecha = new Intl.DateTimeFormat("en-US", {
  timeZone: ZONA_HORARIA,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const formatoHoraVisible = new Intl.DateTimeFormat("es-CO", {
  timeZone: ZONA_HORARIA,
  hour: "numeric",
  minute: "2-digit",
});

function partes(instante) {
  const fecha = aFecha(instante);
  const valores = {};
  for (const { type, value } of partesDeFecha.formatToParts(fecha)) valores[type] = value;
  return valores;
}

function aFecha(instante) {
  const fecha = instante instanceof Date ? instante : new Date(instante);
  if (Number.isNaN(fecha.getTime())) throw new RangeError(`Instante no válido: ${instante}`);
  return fecha;
}

/** true si el texto es un instante ISO 8601 que se puede interpretar. */
export function esInstanteValido(texto) {
  return typeof texto === "string" && /^\d{4}-\d{2}-\d{2}T/.test(texto) && !Number.isNaN(Date.parse(texto));
}

/** true si el texto tiene la forma AAAA-MM-DD y es una fecha real. */
export function esFechaNegocioValida(texto) {
  if (typeof texto !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const fecha = new Date(`${texto}T12:00:00Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === texto;
}

/**
 * Fecha de negocio (AAAA-MM-DD) de un instante, en hora de Colombia (RN-03).
 * Un turno que empieza a las 11:30 p. m. pertenece a ese día aunque termine
 * al día siguiente.
 * @param {string|Date} instante
 * @returns {string}
 */
export function fechaNegocio(instante) {
  const p = partes(instante);
  return `${p.year}-${p.month}-${p.day}`;
}

/** Hora de un instante en Colombia en formato HH:MM, para campos de hora. */
export function horaLocal(instante) {
  const p = partes(instante);
  return `${p.hour}:${p.minute}`;
}

/** Hora visible para el conductor: "10:42 p. m.". */
export function formatoHora(instante) {
  return formatoHoraVisible.format(aFecha(instante));
}

/**
 * Instante ISO 8601 UTC a partir de una fecha y una hora de Colombia.
 * Sirve para corregir la hora de inicio o de fin de un turno (HU-01, HU-02).
 * @param {string} fecha AAAA-MM-DD
 * @param {string} hora HH:MM
 * @returns {string}
 */
export function instanteDesdeFechaYHora(fecha, hora) {
  if (!esFechaNegocioValida(fecha) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(hora))) {
    throw new RangeError(`Fecha u hora no válida: ${fecha} ${hora}`);
  }
  return new Date(`${fecha}T${hora}:00${DESFASE_COLOMBIA}`).toISOString();
}

/** Horas entre dos instantes, con decimales. */
export function duracionHoras(inicio, fin) {
  return (aFecha(fin).getTime() - aFecha(inicio).getTime()) / 3_600_000;
}

/**
 * HU-01, criterio 5: el conductor corrige la hora de inicio escribiendo solo
 * la hora. Se toma el día de hoy en Colombia; si esa hora todavía no ha
 * llegado, es de ayer (por ejemplo, a las 12:30 a. m. escribe 11:00 p. m.).
 * @param {string} hora HH:MM
 * @param {string|Date} ahora
 * @returns {string} Instante ISO 8601 UTC.
 */
export function instanteDesdeHoraReciente(hora, ahora) {
  const hoy = fechaNegocio(ahora);
  const instante = instanteDesdeFechaYHora(hoy, hora);
  if (Date.parse(instante) <= aFecha(ahora).getTime()) return instante;
  return new Date(Date.parse(instante) - 86_400_000).toISOString();
}

/**
 * Duración legible para el resumen del turno (HU-02, criterio 5):
 * 10,5 → "10 h 30 min"; 0,25 → "15 min"; 8 → "8 h".
 * @param {number} horas
 */
export function formatoDuracion(horas) {
  const minutosTotales = Math.max(0, Math.round(horas * 60));
  const h = Math.floor(minutosTotales / 60);
  const min = minutosTotales % 60;
  if (h === 0) return `${min} min`;
  return min === 0 ? `${h} h` : `${h} h ${min} min`;
}

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/**
 * Fecha de negocio legible para listas (HU-03, HU-07): "2026-12-07" →
 * "lunes 7 de diciembre". Si se da una fecha de referencia de otro año, se
 * agrega el año: "lunes 7 de diciembre de 2026".
 * @param {string} fecha AAAA-MM-DD
 * @param {{ referencia?: string }} [opciones] Otra fecha AAAA-MM-DD, por ejemplo hoy.
 */
export function formatoFecha(fecha, { referencia } = {}) {
  if (!esFechaNegocioValida(fecha)) throw new RangeError(`Fecha no válida: ${fecha}`);
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const diaDeLaSemana = DIAS[new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay()];
  const texto = `${diaDeLaSemana} ${dia} de ${MESES[mes - 1]}`;
  return referencia && referencia.slice(0, 4) !== fecha.slice(0, 4) ? `${texto} de ${anio}` : texto;
}
