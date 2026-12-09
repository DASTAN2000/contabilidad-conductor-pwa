// Respaldo y restauración (HU-15; documento 04, sección 6). Funciones puras
// (ADR-001): arman el archivo y lo validan completo antes de tocar los datos
// actuales (ADR-005). Si algo falla se rechaza todo.

import { PLATAFORMAS, erroresDeCarrera } from "./carreras.js";
import { configuracionPorDefecto, normalizarConfiguracion } from "./configuracion.js";
import { duracionHoras, esFechaNegocioValida, esInstanteValido, fechaNegocio } from "./fechas.js";
import { erroresDeApartado, erroresDeGasto } from "./gastos.js";
import { MONTO_MAXIMO, esEnteroEnRango } from "./monto.js";
import { ESTADOS_TURNO, MAXIMO_KM, erroresDeTurno } from "./turnos.js";

/** Documento 04, sección 6. */
export const FORMATO_RESPALDO = "cuadre";

/** Versión del esquema que esta versión de Cuadre sabe leer (documento 04, sección 7). */
export const VERSION_ESQUEMA_RESPALDO = 1;

/** HU-15, criterio 4: días sin respaldo antes del recordatorio. */
export const DIAS_PARA_RECORDATORIO_DE_RESPALDO = 7;

/** Tamaño máximo del archivo que se intenta leer: unos diez años de uso caben de sobra. */
export const BYTES_MAXIMOS_DE_RESPALDO = 20 * 1024 * 1024;

/** Almacenes con registros, en el orden del archivo. */
export const ALMACENES_DEL_RESPALDO = Object.freeze(["turnos", "carreras", "gastos", "apartados", "conciliaciones", "cortes"]);

const COMUNES = ["id", "usuarioId", "creadoEn", "modificadoEn"];

/**
 * Campos de cada almacén (documento 04, secciones 2 y 3). Al restaurar solo se
 * conservan estos: un campo de más en el archivo no llega a la base.
 */
const CAMPOS = Object.freeze({
  turnos: [...COMUNES, "estado", "inicio", "fin", "fechaNegocio", "kmInicial", "kmFinal", "kmFueraDeTurno"],
  carreras: [...COMUNES, "turnoId", "fechaNegocio", "registradaEn", "plataforma", "medioDePago", "montoAnotado", "porcentajeComision"],
  gastos: [...COMUNES, "turnoId", "fechaNegocio", "categoria", "monto", "nota"],
  apartados: [...COMUNES, "turnoId", "fechaNegocio", "categoria", "monto"],
  conciliaciones: [...COMUNES, "plataforma", "fechaHora", "saldoReal", "saldoEstimado", "diferencia"],
  cortes: [...COMUNES, "plataforma", "fechaHora", "tipo", "monto"],
});

const NOMBRE_EN_SINGULAR = Object.freeze({
  turnos: "turno",
  carreras: "carrera",
  gastos: "gasto",
  apartados: "apartado",
  conciliaciones: "conciliación",
  cortes: "corte",
});

/** Nombre del archivo con la fecha de Colombia (HU-15, criterio 1): "cuadre-respaldo-2026-12-09.json". */
export function nombreDeArchivoDeRespaldo(ahora) {
  return `cuadre-respaldo-${fechaNegocio(ahora)}.json`;
}

/**
 * Arma el archivo de respaldo (documento 04, sección 6). La configuración del
 * archivo ya registra este respaldo, para que al restaurarlo no aparezca de
 * inmediato el recordatorio.
 * @param {{ configuracion: object, turnos: object[], carreras: object[], gastos: object[], apartados: object[], conciliaciones: object[], cortes: object[] }} datos
 * @param {string|Date} ahora
 */
export function armarRespaldo(datos, ahora) {
  const exportadoEn = new Date(ahora).toISOString();
  const contenido = { configuracion: { ...normalizarConfiguracion(datos.configuracion), ultimoRespaldo: exportadoEn } };
  for (const almacen of ALMACENES_DEL_RESPALDO) contenido[almacen] = datos[almacen] ?? [];
  return { formato: FORMATO_RESPALDO, versionEsquema: VERSION_ESQUEMA_RESPALDO, exportadoEn, datos: contenido };
}

/** JSON con las claves ordenadas, para comparar sin importar el orden. */
function canonico(valor) {
  if (Array.isArray(valor)) return `[${valor.map(canonico).join(",")}]`;
  if (esObjeto(valor)) {
    return `{${Object.keys(valor)
      .sort()
      .map((clave) => `${JSON.stringify(clave)}:${canonico(valor[clave])}`)
      .join(",")}}`;
  }
  return JSON.stringify(valor);
}

function esObjeto(valor) {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function soloCampos(registro, campos) {
  const limpio = {};
  for (const campo of campos) if (registro[campo] !== undefined) limpio[campo] = registro[campo];
  return limpio;
}

function erroresComunes(registro) {
  const errores = [];
  if (typeof registro.id !== "string" || registro.id === "") errores.push("no tiene identificador");
  if (typeof registro.usuarioId !== "string" || registro.usuarioId === "") errores.push("no tiene usuario");
  if (!esInstanteValido(registro.creadoEn) || !esInstanteValido(registro.modificadoEn)) errores.push("tiene fechas de registro no válidas");
  return errores;
}

const ENTERO_CON_SIGNO = (valor) => esEnteroEnRango(valor, -MONTO_MAXIMO, MONTO_MAXIMO);

/** Reglas propias de cada almacén, además de las comunes. */
const REGLAS = {
  turnos(turno) {
    const errores = erroresDeTurno(turno);
    if (!esFechaNegocioValida(turno.fechaNegocio)) errores.push("La fecha de negocio no es válida.");
    if (!esEnteroEnRango(turno.kmFueraDeTurno, 0, MAXIMO_KM)) errores.push("El km fuera de turno no es válido.");
    if (turno.estado === ESTADOS_TURNO.abierto && (turno.fin !== undefined || turno.kmFinal !== undefined)) {
      errores.push("Un turno abierto no puede tener fin.");
    }
    return errores;
  },
  carreras(carrera) {
    const errores = erroresDeCarrera(carrera);
    if (!esFechaNegocioValida(carrera.fechaNegocio)) errores.push("La fecha de negocio no es válida.");
    return errores;
  },
  gastos: erroresDeGasto,
  apartados: erroresDeApartado,
  conciliaciones(conciliacion) {
    const errores = [];
    if (!Object.hasOwn(PLATAFORMAS, conciliacion.plataforma ?? "")) errores.push("La plataforma no es válida.");
    if (!esInstanteValido(conciliacion.fechaHora)) errores.push("La fecha no es válida.");
    if (![conciliacion.saldoReal, conciliacion.saldoEstimado, conciliacion.diferencia].every(ENTERO_CON_SIGNO)) {
      errores.push("Los saldos deben ser números enteros.");
    } else if (conciliacion.diferencia !== conciliacion.saldoReal - conciliacion.saldoEstimado) {
      errores.push("La diferencia no coincide con los saldos (RN-14).");
    }
    return errores;
  },
  cortes(corte) {
    const errores = [];
    if (!Object.hasOwn(PLATAFORMAS, corte.plataforma ?? "")) errores.push("La plataforma no es válida.");
    if (!esInstanteValido(corte.fechaHora)) errores.push("La fecha no es válida.");
    if (!["deposito", "consignacion"].includes(corte.tipo)) errores.push("El tipo debe ser depósito o consignación.");
    if (!esEnteroEnRango(corte.monto, 1, MONTO_MAXIMO)) errores.push("El monto debe ser un número entero mayor que 0.");
    return errores;
  },
};

/**
 * Cada campo de la configuración que trae el archivo debe cumplir su regla
 * (documento 04, sección 3.7). Los que falten toman su valor por defecto.
 */
function erroresDeConfiguracion(configuracion) {
  if (!esObjeto(configuracion)) return ["la configuración no es válida"];
  const normalizada = normalizarConfiguracion(configuracion);
  const errores = [];
  for (const campo of Object.keys(configuracionPorDefecto())) {
    if (configuracion[campo] === undefined) continue;
    if (canonico(configuracion[campo]) !== canonico(normalizada[campo])) {
      errores.push(`el campo "${campo}" de la configuración no es válido`);
    }
  }
  return errores;
}

/**
 * HU-15, criterio 3, y documento 04, sección 6: valida el archivo completo.
 * Devuelve los datos limpios, listos para reemplazar los actuales, y un
 * resumen para pedir la confirmación (criterio 2).
 * @param {string} texto Contenido del archivo.
 * @returns {{ valido: true, datos: object, exportadoEn: string, cantidades: Record<string, number> } | { valido: false, error: string }}
 */
export function validarRespaldo(texto) {
  const rechazo = (detalle) => ({ valido: false, error: `El respaldo no se puede usar: ${detalle}. Tus datos actuales no cambiaron.` });

  let archivo;
  try {
    archivo = JSON.parse(texto);
  } catch {
    return { valido: false, error: "El archivo no es un respaldo de Cuadre o está dañado. Tus datos actuales no cambiaron." };
  }
  if (!esObjeto(archivo) || archivo.formato !== FORMATO_RESPALDO) {
    return { valido: false, error: "El archivo no es un respaldo de Cuadre. Tus datos actuales no cambiaron." };
  }
  if (!Number.isSafeInteger(archivo.versionEsquema) || archivo.versionEsquema < 1) return rechazo("no tiene una versión válida");
  // Documento 04, sección 7: uno de una versión posterior se rechaza.
  if (archivo.versionEsquema > VERSION_ESQUEMA_RESPALDO) return rechazo("es de una versión más nueva de Cuadre; actualiza la aplicación primero");
  if (!esInstanteValido(archivo.exportadoEn)) return rechazo("no tiene la fecha en que se hizo");
  if (!esObjeto(archivo.datos)) return rechazo("no tiene datos");

  const erroresConfiguracion = erroresDeConfiguracion(archivo.datos.configuracion ?? {});
  if (erroresConfiguracion.length > 0) return rechazo(erroresConfiguracion[0]);

  const datos = { configuracion: normalizarConfiguracion(archivo.datos.configuracion) };
  const cantidades = {};
  for (const almacen of ALMACENES_DEL_RESPALDO) {
    const lista = archivo.datos[almacen] ?? [];
    if (!Array.isArray(lista)) return rechazo(`la sección "${almacen}" no es una lista`);
    const ids = new Set();
    const limpios = [];
    for (const [indice, registro] of lista.entries()) {
      const nombre = `${NOMBRE_EN_SINGULAR[almacen]} ${indice + 1}`;
      if (!esObjeto(registro)) return rechazo(`el registro "${nombre}" no es válido`);
      const limpio = soloCampos(registro, CAMPOS[almacen]);
      const errores = [...erroresComunes(limpio), ...REGLAS[almacen](limpio)];
      if (errores.length > 0) return rechazo(`${nombre}: ${errores[0].replace(/\.$/, "").replace(/^./, (letra) => letra.toLowerCase())}`);
      if (ids.has(limpio.id)) return rechazo(`${nombre} repite el identificador de otro registro`);
      ids.add(limpio.id);
      limpios.push(limpio);
    }
    datos[almacen] = limpios;
    cantidades[almacen] = limpios.length;
  }

  // RN-05: un solo turno abierto. Cada turnoId debe existir (documento 04, sección 6).
  if (datos.turnos.filter((turno) => turno.estado === ESTADOS_TURNO.abierto).length > 1) {
    return rechazo("tiene más de un turno abierto");
  }
  const turnos = new Set(datos.turnos.map((turno) => turno.id));
  for (const almacen of ["carreras", "gastos", "apartados"]) {
    const huerfano = datos[almacen].findIndex((registro) => registro.turnoId !== null && !turnos.has(registro.turnoId));
    if (huerfano !== -1) return rechazo(`${NOMBRE_EN_SINGULAR[almacen]} ${huerfano + 1} pertenece a un turno que no está en el archivo`);
  }

  return { valido: true, datos, exportadoEn: archivo.exportadoEn, cantidades };
}

/**
 * HU-15, criterio 4: recordatorio si pasaron 7 días desde el último respaldo.
 * Si nunca se ha respaldado, se cuenta desde el primer turno registrado; sin
 * turnos no hay nada que respaldar.
 * @param {{ ultimoRespaldo: string|null, primerRegistro: string|null, ahora: string|Date }} datos
 * @returns {number|null} Días sin respaldo, o null si no hace falta recordar.
 */
export function diasSinRespaldo({ ultimoRespaldo, primerRegistro, ahora }) {
  const desde = ultimoRespaldo ?? primerRegistro;
  if (!desde) return null;
  const dias = Math.floor(duracionHoras(desde, ahora) / 24);
  return dias >= DIAS_PARA_RECORDATORIO_DE_RESPALDO ? dias : null;
}
