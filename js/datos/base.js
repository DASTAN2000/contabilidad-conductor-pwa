// Base de datos IndexedDB "cuadre", esquema versión 1 (documento 04, ADR-002).
// Es el único archivo que abre IndexedDB; el resto de la aplicación usa el
// repositorio (repositorio.js).

export const NOMBRE_BASE = "cuadre";
export const VERSION_ESQUEMA = 1;

/** Almacenes del documento 04, sección 3. */
export const ALMACENES = Object.freeze({
  turnos: "turnos",
  carreras: "carreras",
  gastos: "gastos",
  apartados: "apartados",
  conciliaciones: "conciliaciones",
  cortes: "cortes",
  configuracion: "configuracion",
});

/** Clave del único registro del almacén de configuración (documento 04, 3.7). */
export const CLAVE_CONFIGURACION = "configuracion";

/**
 * Índices de cada almacén (documento 04, sección 3). El nombre del índice es
 * su ruta de clave; los compuestos unen las rutas con "+".
 */
const INDICES = {
  turnos: [["estado"], ["fechaNegocio"]],
  carreras: [["turnoId"], ["fechaNegocio"], [["plataforma", "registradaEn"]]],
  gastos: [["fechaNegocio"], ["turnoId"]],
  apartados: [["turnoId"], ["fechaNegocio"]],
  conciliaciones: [[["plataforma", "fechaHora"]]],
  cortes: [[["plataforma", "fechaHora"]]],
};

/** Nombre de un índice a partir de su ruta de clave. */
export function nombreDeIndice(ruta) {
  return Array.isArray(ruta) ? ruta.join("+") : ruta;
}

/**
 * Migraciones por versión (documento 04, sección 7). Cada versión nueva
 * agrega su función; nunca se cambia una que ya se publicó.
 */
const MIGRACIONES = {
  1(base) {
    for (const [almacen, indices] of Object.entries(INDICES)) {
      const store = base.createObjectStore(almacen, { keyPath: "id" });
      for (const [ruta] of indices) store.createIndex(nombreDeIndice(ruta), ruta, { unique: false });
    }
    // Un solo registro con clave fuera de línea.
    base.createObjectStore(ALMACENES.configuracion);
  },
};

/** Convierte una solicitud de IndexedDB en promesa. */
export function solicitud(peticion) {
  return new Promise((resolver, rechazar) => {
    peticion.onsuccess = () => resolver(peticion.result);
    peticion.onerror = () => rechazar(peticion.error);
  });
}

/**
 * Abre la base y aplica las migraciones pendientes.
 * @param {{ nombre?: string }} [opciones] Las pruebas usan otro nombre para no
 *   tocar los datos reales.
 * @returns {Promise<IDBDatabase>}
 */
export function abrirBase({ nombre = NOMBRE_BASE } = {}) {
  return new Promise((resolver, rechazar) => {
    if (!globalThis.indexedDB) {
      rechazar(new Error("Este navegador no permite guardar datos en el dispositivo."));
      return;
    }
    const peticion = indexedDB.open(nombre, VERSION_ESQUEMA);
    peticion.onupgradeneeded = (evento) => {
      const base = peticion.result;
      for (let version = evento.oldVersion + 1; version <= VERSION_ESQUEMA; version += 1) {
        MIGRACIONES[version](base, peticion.transaction);
      }
    };
    peticion.onsuccess = () => {
      const base = peticion.result;
      // Si otra pestaña abre una versión más nueva, se cierra esta conexión.
      base.onversionchange = () => base.close();
      resolver(base);
    };
    peticion.onerror = () => rechazar(peticion.error);
    peticion.onblocked = () => rechazar(new Error("Cierra las otras pestañas de Cuadre y vuelve a intentarlo."));
  });
}

/** Elimina una base completa. Solo lo usan las pruebas. */
export function eliminarBase(nombre) {
  return new Promise((resolver, rechazar) => {
    const peticion = indexedDB.deleteDatabase(nombre);
    peticion.onsuccess = () => resolver();
    peticion.onerror = () => rechazar(peticion.error);
    peticion.onblocked = () => rechazar(new Error(`La base "${nombre}" sigue abierta.`));
  });
}

/**
 * Ejecuta un trabajo dentro de una transacción (RNF-09): o se guarda todo o no
 * se guarda nada. Si el trabajo lanza un error, la transacción se cancela y
 * la promesa se rechaza con ese error. La promesa se cumple cuando la
 * transacción termina, no antes.
 *
 * Dentro del trabajo solo se debe esperar (await) a solicitudes de IndexedDB;
 * esperar otra cosa cierra la transacción antes de tiempo.
 * @param {IDBDatabase} base
 * @param {string[]} almacenes
 * @param {"readonly"|"readwrite"} modo
 * @param {(transaccion: IDBTransaction) => Promise<any>} trabajo
 */
export function transaccion(base, almacenes, modo, trabajo) {
  return new Promise((resolver, rechazar) => {
    const tx = base.transaction(almacenes, modo);
    let resultado;
    let fallo = null;
    tx.oncomplete = () => resolver(resultado);
    tx.onabort = () => rechazar(fallo ?? tx.error ?? new Error("No se pudo guardar. Intenta de nuevo."));
    let pendiente;
    try {
      pendiente = Promise.resolve(trabajo(tx));
    } catch (error) {
      pendiente = Promise.reject(error);
    }
    pendiente.then(
      (valor) => {
        resultado = valor;
      },
      (error) => {
        fallo = error;
        try {
          tx.abort();
        } catch {
          // La transacción ya se había cancelado sola por el error.
        }
      },
    );
  });
}
