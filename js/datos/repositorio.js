// Repositorio de Cuadre sobre IndexedDB (ADR-002, documento 04).
// Es la interfaz que usa la interfaz de usuario: en la fase 2 se puede
// reemplazar por otra implementación con los mismos métodos (RNF-17).
//
// Cada operación que escribe valida con las reglas de js/dominio y se hace en
// una sola transacción: se guarda completa o no se guarda (RNF-09).

import { ALMACENES, CLAVE_CONFIGURACION, abrirBase, solicitud, transaccion } from "./base.js";
import {
  ESTADOS_TURNO,
  erroresDeTurno,
  turnosConKmFueraDeTurnoNuevo,
  validarCierreTurno,
  validarInicioTurno,
} from "../dominio/turnos.js";
import { erroresDeCarrera, validarNuevaCarrera } from "../dominio/carreras.js";
import { erroresDeApartado, erroresDeGasto, validarApartadosDelCierre, validarNuevoGasto } from "../dominio/gastos.js";
import { normalizarConfiguracion } from "../dominio/configuracion.js";
import { fechaNegocio } from "../dominio/fechas.js";

/** Documento 04, sección 2: en la v1 todos los registros son del usuario local. */
export const USUARIO_LOCAL = "local";

/** Error con un mensaje que se le puede mostrar al conductor. */
export class ErrorDeDatos extends Error {
  constructor(mensaje) {
    super(mensaje);
    this.name = "ErrorDeDatos";
  }
}

const {
  turnos: TURNOS,
  carreras: CARRERAS,
  gastos: GASTOS,
  apartados: APARTADOS,
  conciliaciones: CONCILIACIONES,
  cortes: CORTES,
  configuracion: CONFIGURACION,
} = ALMACENES;

/** Campos que se pueden corregir en cada tipo de registro (HU-03, HU-06). */
const EDITABLES = {
  turnoAbierto: ["inicio", "kmInicial"],
  turno: ["inicio", "fin", "kmInicial", "kmFinal"],
  carrera: ["montoAnotado", "plataforma", "medioDePago"],
  gasto: ["turnoId", "fechaNegocio", "categoria", "monto", "nota"],
  apartado: ["monto"],
};

function ahoraISO() {
  return new Date().toISOString();
}

/** RN-31: id, usuario y fechas de creación y modificación. */
function registroNuevo(datos) {
  const ahora = ahoraISO();
  return { ...datos, id: crypto.randomUUID(), usuarioId: USUARIO_LOCAL, creadoEn: ahora, modificadoEn: ahora };
}

/** RN-31: conserva id, usuario y creación; actualiza la modificación. */
function registroCorregido(existente, cambios, editables) {
  const corregido = { ...existente };
  for (const [campo, valor] of Object.entries(cambios)) {
    if (!editables.includes(campo)) throw new ErrorDeDatos(`El campo "${campo}" no se puede cambiar.`);
    if (valor === undefined) delete corregido[campo];
    else corregido[campo] = valor;
  }
  corregido.modificadoEn = ahoraISO();
  return corregido;
}

function exigirSinErrores(errores) {
  if (errores.length > 0) throw new ErrorDeDatos(errores[0]);
}

function porInicioReciente(a, b) {
  return Date.parse(b.inicio) - Date.parse(a.inicio);
}

/**
 * Abre la base y devuelve el repositorio.
 * @param {{ nombreBase?: string }} [opciones] Las pruebas usan otra base.
 */
export async function abrirRepositorio({ nombreBase } = {}) {
  const base = await abrirBase(nombreBase ? { nombre: nombreBase } : {});

  const leer = (almacenes, trabajo) => transaccion(base, almacenes, "readonly", trabajo);
  const escribir = (almacenes, trabajo) => transaccion(base, almacenes, "readwrite", trabajo);

  async function obtener(tx, almacen, id) {
    const registro = await solicitud(tx.objectStore(almacen).get(id));
    if (!registro) throw new ErrorDeDatos("El registro ya no existe.");
    return registro;
  }

  async function turnosAbiertos(tx) {
    return solicitud(tx.objectStore(TURNOS).index("estado").getAll(ESTADOS_TURNO.abierto));
  }

  async function leerConfiguracionEn(tx) {
    return normalizarConfiguracion(await solicitud(tx.objectStore(CONFIGURACION).get(CLAVE_CONFIGURACION)));
  }

  async function guardarConfiguracionEn(tx, cambios) {
    const configuracion = { ...(await leerConfiguracionEn(tx)), ...cambios };
    await solicitud(tx.objectStore(CONFIGURACION).put(configuracion, CLAVE_CONFIGURACION));
  }

  /** RN-04 y RN-29: actualiza el km fuera de turno de los turnos afectados. */
  async function recalcularKmFueraDeTurno(tx) {
    const store = tx.objectStore(TURNOS);
    const ahora = ahoraISO();
    for (const turno of turnosConKmFueraDeTurnoNuevo(await solicitud(store.getAll()))) {
      await solicitud(store.put({ ...turno, modificadoEn: ahora }));
    }
  }

  /** HU-03: corrección de un turno dentro de una transacción ya abierta. */
  async function actualizarTurnoEn(tx, id, cambios) {
    const existente = await obtener(tx, TURNOS, id);
    const editables = existente.estado === ESTADOS_TURNO.abierto ? EDITABLES.turnoAbierto : EDITABLES.turno;
    const turno = registroCorregido(existente, cambios, editables);
    exigirSinErrores(erroresDeTurno(turno));
    turno.fechaNegocio = fechaNegocio(turno.inicio);
    await solicitud(tx.objectStore(TURNOS).put(turno));

    if (turno.fechaNegocio !== existente.fechaNegocio) {
      for (const almacen of [CARRERAS, APARTADOS]) {
        const store = tx.objectStore(almacen);
        const hijos = await solicitud(store.index("turnoId").getAll(id));
        for (const hijo of hijos) {
          await solicitud(store.put({ ...hijo, fechaNegocio: turno.fechaNegocio, modificadoEn: turno.modificadoEn }));
        }
      }
    }
    await recalcularKmFueraDeTurno(tx);
    return solicitud(tx.objectStore(TURNOS).get(id));
  }

  async function exigirTurno(tx, turnoId) {
    if (turnoId === null) return;
    const turno = await solicitud(tx.objectStore(TURNOS).get(turnoId));
    if (!turno) throw new ErrorDeDatos("El turno asociado ya no existe.");
  }

  return {
    cerrar() {
      base.close();
    },

    // --- Turnos (HU-01, HU-02, HU-03) ---

    /** Todos los turnos, del más reciente al más antiguo. */
    listarTurnos() {
      return leer([TURNOS], async (tx) => (await solicitud(tx.objectStore(TURNOS).getAll())).sort(porInicioReciente));
    },

    obtenerTurno(id) {
      return leer([TURNOS], async (tx) => (await solicitud(tx.objectStore(TURNOS).get(id))) ?? null);
    },

    /** RN-05: el turno abierto, o null. */
    obtenerTurnoAbierto() {
      return leer([TURNOS], async (tx) => (await turnosAbiertos(tx))[0] ?? null);
    },

    /**
     * HU-01: inicia un turno. La regla de un solo turno abierto (RN-05) se
     * revisa dentro de la misma transacción que lo guarda.
     * @param {{ inicio: string, kmInicial: number }} datos
     * @returns {Promise<{ turno: object, advertencias: string[] }>}
     */
    iniciarTurno({ inicio, kmInicial }) {
      return escribir([TURNOS], async (tx) => {
        const turnos = await solicitud(tx.objectStore(TURNOS).getAll());
        const resultado = validarInicioTurno({ inicio, kmInicial, turnos });
        if (!resultado.valido) throw new ErrorDeDatos(resultado.error);
        const turno = registroNuevo(resultado.turno);
        await solicitud(tx.objectStore(TURNOS).add(turno));
        return { turno, advertencias: resultado.advertencias };
      });
    },

    /**
     * HU-02: cierra el turno con sus gastos y sus dos apartados, y recuerda
     * los apartados para sugerirlos la próxima vez (RN-20). Todo o nada.
     * @param {string} id
     * @param {{ fin: string, kmFinal: number, gastos?: Array<object>, apartados: { mantenimiento: number, parqueadero: number } }} cierre
     */
    cerrarTurno(id, { fin, kmFinal, gastos = [], apartados }) {
      return escribir([TURNOS, GASTOS, APARTADOS, CONFIGURACION], async (tx) => {
        const abierto = await obtener(tx, TURNOS, id);
        const resultado = validarCierreTurno(abierto, { fin, kmFinal });
        if (!resultado.valido) throw new ErrorDeDatos(resultado.error);
        const turno = { ...resultado.turno, modificadoEn: ahoraISO() };

        const nuevosGastos = gastos.map((datos) => {
          const validado = validarNuevoGasto({ fechaNegocio: turno.fechaNegocio, ...datos, turnoId: turno.id });
          if (!validado.valido) throw new ErrorDeDatos(validado.error);
          return registroNuevo(validado.gasto);
        });

        const validados = validarApartadosDelCierre(turno, apartados);
        if (!validados.valido) throw new ErrorDeDatos(validados.error);
        const nuevosApartados = validados.apartados.map(registroNuevo);

        await solicitud(tx.objectStore(TURNOS).put(turno));
        for (const gasto of nuevosGastos) await solicitud(tx.objectStore(GASTOS).add(gasto));
        for (const apartado of nuevosApartados) await solicitud(tx.objectStore(APARTADOS).add(apartado));
        await guardarConfiguracionEn(tx, {
          ultimosApartados: { mantenimiento: apartados.mantenimiento, parqueadero: apartados.parqueadero },
        });
        return { turno, gastos: nuevosGastos, apartados: nuevosApartados };
      });
    },

    /**
     * HU-03: corrige un turno. Si cambia la hora de inicio, se recalcula la
     * fecha de negocio (RN-03) y se copia a sus carreras y apartados. El km
     * fuera de turno se recalcula en este y en los turnos siguientes (RN-04).
     * Un turno abierto solo corrige inicio y km inicial; el fin va al cerrarlo.
     * @param {string} id
     * @param {{ inicio?: string, fin?: string, kmInicial?: number, kmFinal?: number }} cambios
     */
    actualizarTurno(id, cambios) {
      return escribir([TURNOS, CARRERAS, APARTADOS], (tx) => actualizarTurnoEn(tx, id, cambios));
    },

    /**
     * HU-03, criterio 1: corrige un turno cerrado y sus dos apartados en una
     * sola transacción (RNF-09). Si al turno le falta un apartado, se crea.
     * @param {string} id
     * @param {{ inicio?: string, fin?: string, kmInicial?: number, kmFinal?: number }} cambios
     * @param {{ mantenimiento: number, parqueadero: number }} apartados
     */
    corregirTurnoCerrado(id, cambios, apartados) {
      return escribir([TURNOS, CARRERAS, APARTADOS], async (tx) => {
        const existente = await obtener(tx, TURNOS, id);
        if (existente.estado !== ESTADOS_TURNO.cerrado) throw new ErrorDeDatos("El turno todavía está abierto.");
        const turno = await actualizarTurnoEn(tx, id, cambios);
        const validados = validarApartadosDelCierre(turno, apartados);
        if (!validados.valido) throw new ErrorDeDatos(validados.error);

        const store = tx.objectStore(APARTADOS);
        const actuales = await solicitud(store.index("turnoId").getAll(id));
        const ahora = ahoraISO();
        for (const nuevo of validados.apartados) {
          const actual = actuales.find((apartado) => apartado.categoria === nuevo.categoria);
          if (!actual) await solicitud(store.add(registroNuevo(nuevo)));
          else if (actual.monto !== nuevo.monto) await solicitud(store.put({ ...actual, monto: nuevo.monto, modificadoEn: ahora }));
        }
        return turno;
      });
    },

    /** HU-03, criterio 2: cuántas carreras se eliminarían con el turno. */
    contarCarrerasDelTurno(id) {
      return leer([CARRERAS], (tx) => solicitud(tx.objectStore(CARRERAS).index("turnoId").count(id)));
    },

    /**
     * HU-03 y documento 04, sección 4: elimina el turno con sus carreras y sus
     * apartados. Sus gastos se conservan sin turno y se recalcula el km fuera
     * de turno del turno siguiente (RN-04). Todo en una transacción.
     */
    eliminarTurno(id) {
      return escribir([TURNOS, CARRERAS, APARTADOS, GASTOS], async (tx) => {
        await obtener(tx, TURNOS, id);
        const conteo = {};
        for (const [almacen, clave] of [[CARRERAS, "carrerasEliminadas"], [APARTADOS, "apartadosEliminados"]]) {
          const store = tx.objectStore(almacen);
          const ids = await solicitud(store.index("turnoId").getAllKeys(id));
          for (const idHijo of ids) await solicitud(store.delete(idHijo));
          conteo[clave] = ids.length;
        }
        const storeGastos = tx.objectStore(GASTOS);
        const gastos = await solicitud(storeGastos.index("turnoId").getAll(id));
        const ahora = ahoraISO();
        for (const gasto of gastos) await solicitud(storeGastos.put({ ...gasto, turnoId: null, modificadoEn: ahora }));
        conteo.gastosSinTurno = gastos.length;
        await solicitud(tx.objectStore(TURNOS).delete(id));
        await recalcularKmFueraDeTurno(tx);
        return conteo;
      });
    },

    // --- Carreras (HU-04, HU-06) ---

    /**
     * HU-04: registra una carrera en el turno abierto. El porcentaje de
     * comisión se copia de la configuración (documento 04, principio 2) y se
     * recuerda la selección para la próxima carrera (RN-07).
     * @param {{ montoAnotado: number, plataforma: string, medioDePago: string, registradaEn: string }} datos
     */
    registrarCarrera({ montoAnotado, plataforma, medioDePago, registradaEn }) {
      return escribir([TURNOS, CARRERAS, CONFIGURACION], async (tx) => {
        const [turno = null] = await turnosAbiertos(tx);
        const configuracion = await leerConfiguracionEn(tx);
        const porcentajeComision = configuracion.porcentajeComision[plataforma];
        const resultado = validarNuevaCarrera({ turno, montoAnotado, plataforma, medioDePago, porcentajeComision, registradaEn });
        if (!resultado.valido) throw new ErrorDeDatos(resultado.error);
        const carrera = registroNuevo(resultado.carrera);
        await solicitud(tx.objectStore(CARRERAS).add(carrera));
        await guardarConfiguracionEn(tx, { ultimaSeleccion: { plataforma, medioDePago } });
        return carrera;
      });
    },

    /** HU-06: corrige monto, plataforma o medio de pago de una carrera. */
    actualizarCarrera(id, cambios) {
      return escribir([CARRERAS], async (tx) => {
        const carrera = registroCorregido(await obtener(tx, CARRERAS, id), cambios, EDITABLES.carrera);
        exigirSinErrores(erroresDeCarrera(carrera));
        await solicitud(tx.objectStore(CARRERAS).put(carrera));
        return carrera;
      });
    },

    eliminarCarrera(id) {
      return escribir([CARRERAS], async (tx) => {
        await obtener(tx, CARRERAS, id);
        await solicitud(tx.objectStore(CARRERAS).delete(id));
      });
    },

    /**
     * HU-04, criterio 9: deshace una carrera recién registrada. La borra y
     * restaura la última selección que había antes de registrarla, en una
     * sola transacción (RNF-09).
     * @param {string} id
     * @param {{ plataforma: string, medioDePago: string }} seleccionAnterior
     */
    deshacerCarrera(id, seleccionAnterior) {
      return escribir([CARRERAS, CONFIGURACION], async (tx) => {
        await obtener(tx, CARRERAS, id);
        await solicitud(tx.objectStore(CARRERAS).delete(id));
        const { plataforma, medioDePago } = seleccionAnterior;
        await guardarConfiguracionEn(tx, { ultimaSeleccion: { plataforma, medioDePago } });
      });
    },

    carrerasDelTurno(turnoId) {
      return leer([CARRERAS], (tx) => solicitud(tx.objectStore(CARRERAS).index("turnoId").getAll(turnoId)));
    },

    listarCarreras() {
      return leer([CARRERAS], (tx) => solicitud(tx.objectStore(CARRERAS).getAll()));
    },

    // --- Gastos (HU-07) ---

    /**
     * HU-07: registra un gasto, con o sin turno (RN-18).
     * @param {{ turnoId?: string|null, fechaNegocio: string, categoria: string, monto: number, nota?: string }} datos
     */
    registrarGasto(datos) {
      return escribir([TURNOS, GASTOS], async (tx) => {
        const resultado = validarNuevoGasto(datos);
        if (!resultado.valido) throw new ErrorDeDatos(resultado.error);
        await exigirTurno(tx, resultado.gasto.turnoId);
        const gasto = registroNuevo(resultado.gasto);
        await solicitud(tx.objectStore(GASTOS).add(gasto));
        return gasto;
      });
    },

    actualizarGasto(id, cambios) {
      return escribir([TURNOS, GASTOS], async (tx) => {
        const limpios = typeof cambios.nota === "string" ? { ...cambios, nota: cambios.nota.trim() || undefined } : cambios;
        const gasto = registroCorregido(await obtener(tx, GASTOS, id), limpios, EDITABLES.gasto);
        exigirSinErrores(erroresDeGasto(gasto));
        await exigirTurno(tx, gasto.turnoId);
        await solicitud(tx.objectStore(GASTOS).put(gasto));
        return gasto;
      });
    },

    eliminarGasto(id) {
      return escribir([GASTOS], async (tx) => {
        await obtener(tx, GASTOS, id);
        await solicitud(tx.objectStore(GASTOS).delete(id));
      });
    },

    gastosDelTurno(turnoId) {
      return leer([GASTOS], (tx) => solicitud(tx.objectStore(GASTOS).index("turnoId").getAll(turnoId)));
    },

    listarGastos() {
      return leer([GASTOS], (tx) => solicitud(tx.objectStore(GASTOS).getAll()));
    },

    // --- Apartados (RN-20, RN-21) ---

    /** HU-03: corrige el monto de un apartado. */
    actualizarApartado(id, cambios) {
      return escribir([APARTADOS], async (tx) => {
        const apartado = registroCorregido(await obtener(tx, APARTADOS, id), cambios, EDITABLES.apartado);
        exigirSinErrores(erroresDeApartado(apartado));
        await solicitud(tx.objectStore(APARTADOS).put(apartado));
        return apartado;
      });
    },

    apartadosDelTurno(turnoId) {
      return leer([APARTADOS], (tx) => solicitud(tx.objectStore(APARTADOS).index("turnoId").getAll(turnoId)));
    },

    listarApartados() {
      return leer([APARTADOS], (tx) => solicitud(tx.objectStore(APARTADOS).getAll()));
    },

    // --- Respaldo y restauración (HU-15; documento 04, sección 6) ---

    /** Todos los almacenes y la configuración, leídos en una misma transacción. */
    exportarDatos() {
      const almacenes = [TURNOS, CARRERAS, GASTOS, APARTADOS, CONCILIACIONES, CORTES];
      return leer([...almacenes, CONFIGURACION], async (tx) => {
        const datos = { configuracion: await leerConfiguracionEn(tx) };
        for (const almacen of almacenes) datos[almacen] = await solicitud(tx.objectStore(almacen).getAll());
        return datos;
      });
    },

    /**
     * Reemplaza todos los datos por los de un respaldo ya validado con
     * validarRespaldo (js/dominio/respaldo.js), en una sola transacción: si
     * algo falla, los datos actuales quedan como estaban (RNF-09).
     */
    restaurarDatos(datos) {
      const almacenes = [TURNOS, CARRERAS, GASTOS, APARTADOS, CONCILIACIONES, CORTES];
      return escribir([...almacenes, CONFIGURACION], async (tx) => {
        for (const almacen of almacenes) {
          const store = tx.objectStore(almacen);
          await solicitud(store.clear());
          for (const registro of datos[almacen]) await solicitud(store.add(registro));
        }
        await solicitud(tx.objectStore(CONFIGURACION).put(normalizarConfiguracion(datos.configuracion), CLAVE_CONFIGURACION));
      });
    },

    /** HU-15, criterio 4: anota cuándo se hizo el último respaldo. */
    registrarRespaldo(instante) {
      return escribir([CONFIGURACION], (tx) => guardarConfiguracionEn(tx, { ultimoRespaldo: instante }));
    },

    // --- Configuración (documento 04, sección 3.7) ---

    /** La configuración completa; lo que falte o esté dañado toma su valor por defecto. */
    leerConfiguracion() {
      return leer([CONFIGURACION], leerConfiguracionEn);
    },
  };
}
