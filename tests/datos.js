// Pruebas de js/datos en el navegador real (RNF-09). Sin dependencias: se abre
// tests/datos.html desde un servidor local y el resultado queda en la página.
// Cada prueba usa una base propia que se elimina al terminar. Datos ficticios.

import { ALMACENES, abrirBase, eliminarBase, solicitud, transaccion } from "../js/datos/base.js";
import { ErrorDeDatos, abrirRepositorio } from "../js/datos/repositorio.js";
import { resumenDelTurno } from "../js/dominio/resumen.js";
import { fondoDelCarro } from "../js/dominio/gastos.js";
import { armarRespaldo, validarRespaldo } from "../js/dominio/respaldo.js";

const pruebas = [];
function prueba(nombre, fn) {
  pruebas.push({ nombre, fn });
}

function afirmar(condicion, mensaje) {
  if (!condicion) throw new Error(mensaje);
}

function ordenarClaves(valor) {
  if (Array.isArray(valor)) return valor.map(ordenarClaves);
  if (valor && typeof valor === "object") {
    return Object.fromEntries(Object.keys(valor).sort().map((clave) => [clave, ordenarClaves(valor[clave])]));
  }
  return valor;
}

function igual(obtenido, esperado, mensaje) {
  const a = JSON.stringify(ordenarClaves(obtenido));
  const b = JSON.stringify(ordenarClaves(esperado));
  if (a !== b) throw new Error(`${mensaje}\n  obtenido: ${a}\n  esperado: ${b}`);
}

async function rechaza(promesa, mensaje) {
  try {
    await promesa;
  } catch (error) {
    return error;
  }
  throw new Error(`${mensaje}: se esperaba un error`);
}

const esperar = (ms) => new Promise((resolver) => setTimeout(resolver, ms));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

// 8:00 a. m. del 7 de diciembre de 2026 en Colombia.
const INICIO = "2026-12-07T13:00:00.000Z";
const FIN = "2026-12-07T23:00:00.000Z";

// --- Esquema ---

prueba("abre la base versión 1 con los almacenes e índices del documento 04", async ({ nombreBase }) => {
  const base = await abrirBase({ nombre: nombreBase });
  try {
    afirmar(base.version === 1, `versión ${base.version}`);
    igual([...base.objectStoreNames].sort(), Object.values(ALMACENES).sort(), "almacenes");
    const tx = base.transaction([...base.objectStoreNames], "readonly");
    const indices = Object.fromEntries([...base.objectStoreNames].map((n) => [n, [...tx.objectStore(n).indexNames].sort()]));
    igual(
      indices,
      {
        apartados: ["fechaNegocio", "turnoId"],
        carreras: ["fechaNegocio", "plataforma+registradaEn", "turnoId"],
        conciliaciones: ["plataforma+fechaHora"],
        configuracion: [],
        cortes: ["plataforma+fechaHora"],
        gastos: ["fechaNegocio", "turnoId"],
        turnos: ["estado", "fechaNegocio"],
      },
      "índices",
    );
  } finally {
    base.close();
  }
});

prueba("una transacción que falla a mitad no guarda nada (RNF-09)", async ({ nombreBase }) => {
  const base = await abrirBase({ nombre: nombreBase });
  try {
    await solicitud(base.transaction([ALMACENES.cortes], "readwrite").objectStore(ALMACENES.cortes).add({ id: "existente" }));
    await rechaza(
      transaccion(base, [ALMACENES.cortes], "readwrite", async (tx) => {
        const store = tx.objectStore(ALMACENES.cortes);
        await solicitud(store.add({ id: "nuevo" }));
        await solicitud(store.add({ id: "existente" })); // Clave repetida: falla.
      }),
      "clave repetida",
    );
    await rechaza(
      transaccion(base, [ALMACENES.cortes], "readwrite", async (tx) => {
        await solicitud(tx.objectStore(ALMACENES.cortes).add({ id: "otro" }));
        throw new Error("falla de una regla");
      }),
      "error lanzado",
    );
    const ids = await transaccion(base, [ALMACENES.cortes], "readonly", (tx) => solicitud(tx.objectStore(ALMACENES.cortes).getAllKeys()));
    igual(ids, ["existente"], "solo queda el registro previo");
  } finally {
    base.close();
  }
});

// --- Turnos ---

prueba("iniciarTurno agrega id, usuario y fechas (RN-31) y respeta un solo turno abierto (RN-05)", async ({ repo }) => {
  const { turno, advertencias } = await repo.iniciarTurno({ inicio: INICIO, kmInicial: 1000 });
  afirmar(UUID.test(turno.id), `id ${turno.id}`);
  afirmar(turno.usuarioId === "local", "usuarioId");
  afirmar(turno.creadoEn === turno.modificadoEn, "creadoEn = modificadoEn");
  igual(
    { estado: turno.estado, fechaNegocio: turno.fechaNegocio, kmFueraDeTurno: turno.kmFueraDeTurno, advertencias },
    { estado: "abierto", fechaNegocio: "2026-12-07", kmFueraDeTurno: 0, advertencias: [] },
    "turno",
  );
  const error = await rechaza(repo.iniciarTurno({ inicio: FIN, kmInicial: 1100 }), "segundo turno abierto");
  afirmar(error instanceof ErrorDeDatos, "ErrorDeDatos");
  afirmar((await repo.listarTurnos()).length === 1, "solo un turno guardado");
  afirmar((await repo.obtenerTurnoAbierto()).id === turno.id, "turno abierto");
});

prueba("cerrarTurno guarda todo o nada y el resumen da el ejemplo del documento 02", async ({ repo }) => {
  const { turno } = await repo.iniciarTurno({ inicio: INICIO, kmInicial: 1000 });
  const hora = "2026-12-07T15:00:00.000Z";
  await repo.registrarCarrera({ montoAnotado: 60000, plataforma: "uber", medioDePago: "tarjeta", registradaEn: hora });
  await repo.registrarCarrera({ montoAnotado: 40000, plataforma: "uber", medioDePago: "efectivo", registradaEn: hora });
  await repo.registrarCarrera({ montoAnotado: 30000, plataforma: "didi", medioDePago: "tarjeta", registradaEn: hora });
  await repo.registrarCarrera({ montoAnotado: 20000, plataforma: "didi", medioDePago: "nequi", registradaEn: hora });

  // Un apartado inválido: no se guarda nada, ni el cierre ni la gasolina.
  await rechaza(
    repo.cerrarTurno(turno.id, {
      fin: FIN,
      kmFinal: 1150,
      gastos: [{ categoria: "gasolina", monto: 30000 }],
      apartados: { mantenimiento: -1, parqueadero: 10000 },
    }),
    "apartado negativo",
  );
  afirmar((await repo.obtenerTurno(turno.id)).estado === "abierto", "el turno sigue abierto");
  afirmar((await repo.listarGastos()).length === 0, "sin gastos");
  afirmar((await repo.listarApartados()).length === 0, "sin apartados");

  const cierre = await repo.cerrarTurno(turno.id, {
    fin: FIN,
    kmFinal: 1150,
    gastos: [{ categoria: "gasolina", monto: 30000 }],
    apartados: { mantenimiento: 30000, parqueadero: 10000 },
  });
  afirmar(cierre.turno.estado === "cerrado", "cerrado");
  const [gasolina] = await repo.gastosDelTurno(turno.id);
  igual(
    { turnoId: gasolina.turnoId, fechaNegocio: gasolina.fechaNegocio, categoria: gasolina.categoria, monto: gasolina.monto },
    { turnoId: turno.id, fechaNegocio: "2026-12-07", categoria: "gasolina", monto: 30000 },
    "gasolina asociada al turno",
  );
  igual((await repo.leerConfiguracion()).ultimosApartados, { mantenimiento: 30000, parqueadero: 10000 }, "últimos apartados (RN-20)");

  const resumen = resumenDelTurno(await repo.obtenerTurno(turno.id), {
    carreras: await repo.listarCarreras(),
    gastos: await repo.listarGastos(),
    apartados: await repo.listarApartados(),
  });
  igual(
    { ingresoNeto: resumen.ingresoNeto, utilidad: resumen.utilidad, horas: resumen.horas, km: resumen.km },
    { ingresoNeto: 138000, utilidad: 68000, horas: 10, km: 150 },
    "resumen",
  );
});

prueba("actualizarTurno recalcula la fecha de negocio de sus carreras y conserva la creación", async ({ repo }) => {
  const { turno } = await repo.iniciarTurno({ inicio: INICIO, kmInicial: 1000 });
  const carrera = await repo.registrarCarrera({ montoAnotado: 15000, plataforma: "uber", medioDePago: "tarjeta", registradaEn: INICIO });
  await rechaza(repo.actualizarTurno(turno.id, { fin: FIN }), "fin en un turno abierto");
  await esperar(5);
  // 11:30 p. m. del 6 de diciembre en Colombia.
  const corregido = await repo.actualizarTurno(turno.id, { inicio: "2026-12-07T04:30:00.000Z" });
  afirmar(corregido.fechaNegocio === "2026-12-06", `fecha ${corregido.fechaNegocio}`);
  afirmar(corregido.creadoEn === turno.creadoEn, "creadoEn se conserva");
  afirmar(corregido.modificadoEn > turno.modificadoEn, "modificadoEn cambia");
  const [guardada] = await repo.carrerasDelTurno(turno.id);
  afirmar(guardada.id === carrera.id && guardada.fechaNegocio === "2026-12-06", "la carrera copia la fecha nueva");
});

prueba("eliminarTurno borra carreras y apartados, deja los gastos sin turno y recalcula el km (RN-04)", async ({ repo }) => {
  const { turno: primero } = await repo.iniciarTurno({ inicio: INICIO, kmInicial: 1000 });
  await repo.registrarCarrera({ montoAnotado: 15000, plataforma: "didi", medioDePago: "efectivo", registradaEn: INICIO });
  await repo.cerrarTurno(primero.id, {
    fin: FIN,
    kmFinal: 1150,
    gastos: [{ categoria: "gasolina", monto: 30000 }],
    apartados: { mantenimiento: 30000, parqueadero: 10000 },
  });
  const { turno: segundo } = await repo.iniciarTurno({ inicio: "2026-12-08T13:00:00.000Z", kmInicial: 1160 });
  afirmar(segundo.kmFueraDeTurno === 10, "km fuera de turno inicial");
  afirmar((await repo.contarCarrerasDelTurno(primero.id)) === 1, "una carrera para confirmar (HU-03)");

  const conteo = await repo.eliminarTurno(primero.id);
  igual(conteo, { carrerasEliminadas: 1, apartadosEliminados: 2, gastosSinTurno: 1 }, "conteo");
  afirmar((await repo.obtenerTurno(primero.id)) === null, "turno eliminado");
  afirmar((await repo.listarCarreras()).length === 0, "carreras eliminadas");
  afirmar((await repo.listarApartados()).length === 0, "apartados eliminados");
  const [gasto] = await repo.listarGastos();
  afirmar(gasto.turnoId === null && gasto.monto === 30000, "el gasto se conserva sin turno");
  afirmar((await repo.obtenerTurno(segundo.id)).kmFueraDeTurno === 0, "km fuera de turno recalculado");
});

prueba("corregirTurnoCerrado cambia el turno y sus apartados juntos, o nada (HU-03, RNF-09)", async ({ repo }) => {
  const { turno } = await repo.iniciarTurno({ inicio: INICIO, kmInicial: 1000 });
  await repo.cerrarTurno(turno.id, { fin: FIN, kmFinal: 1100, apartados: { mantenimiento: 5000, parqueadero: 5000 } });
  const corregido = await repo.corregirTurnoCerrado(turno.id, { kmFinal: 1150 }, { mantenimiento: 8000, parqueadero: 0 });
  afirmar(corregido.kmFinal === 1150, "km final corregido");
  const montos = Object.fromEntries((await repo.apartadosDelTurno(turno.id)).map((a) => [a.categoria, a.monto]));
  igual(montos, { mantenimiento: 8000, parqueadero: 0 }, "apartados corregidos");

  // Un apartado inválido no deja el km a medias.
  await rechaza(repo.corregirTurnoCerrado(turno.id, { kmFinal: 1200 }, { mantenimiento: -1, parqueadero: 0 }), "apartado negativo");
  afirmar((await repo.obtenerTurno(turno.id)).kmFinal === 1150, "km intacto");
  await rechaza(repo.corregirTurnoCerrado(turno.id, { kmFinal: 900 }, { mantenimiento: 0, parqueadero: 0 }), "km final menor");
});

// --- Carreras ---

prueba("registrarCarrera exige turno abierto, congela la comisión y recuerda la selección (RN-05, RN-07)", async ({ repo }) => {
  const datos = { montoAnotado: 18000, plataforma: "didi", medioDePago: "nequi", registradaEn: INICIO };
  await rechaza(repo.registrarCarrera(datos), "sin turno abierto");
  const { turno } = await repo.iniciarTurno({ inicio: INICIO, kmInicial: 1000 });
  const carrera = await repo.registrarCarrera(datos);
  afirmar(carrera.turnoId === turno.id && carrera.porcentajeComision === 20, "carrera");
  igual((await repo.leerConfiguracion()).ultimaSeleccion, { plataforma: "didi", medioDePago: "nequi" }, "última selección");

  // Una carrera inválida no cambia nada (RNF-09).
  await rechaza(repo.registrarCarrera({ ...datos, montoAnotado: 0, plataforma: "uber" }), "monto 0");
  afirmar((await repo.listarCarreras()).length === 1, "una sola carrera");
  igual((await repo.leerConfiguracion()).ultimaSeleccion, { plataforma: "didi", medioDePago: "nequi" }, "selección intacta");

  const corregida = await repo.actualizarCarrera(carrera.id, { montoAnotado: 21000 });
  afirmar(corregida.montoAnotado === 21000 && corregida.porcentajeComision === 20, "corrección");
  await rechaza(repo.actualizarCarrera(carrera.id, { porcentajeComision: 10 }), "la comisión congelada no se edita");
  await repo.eliminarCarrera(carrera.id);
  await rechaza(repo.eliminarCarrera(carrera.id), "ya no existe");
});

prueba("deshacerCarrera borra la carrera y restaura la selección anterior (HU-04, criterio 9)", async ({ repo }) => {
  await repo.iniciarTurno({ inicio: INICIO, kmInicial: 1000 });
  const anterior = (await repo.leerConfiguracion()).ultimaSeleccion;
  const carrera = await repo.registrarCarrera({ montoAnotado: 18000, plataforma: "didi", medioDePago: "efectivo", registradaEn: INICIO });
  igual((await repo.leerConfiguracion()).ultimaSeleccion, { plataforma: "didi", medioDePago: "efectivo" }, "selección nueva");
  await repo.deshacerCarrera(carrera.id, anterior);
  afirmar((await repo.listarCarreras()).length === 0, "carrera borrada");
  igual((await repo.leerConfiguracion()).ultimaSeleccion, anterior, "selección restaurada");
  // Si la carrera ya no existe, no cambia la selección (RNF-09).
  await rechaza(repo.deshacerCarrera(carrera.id, { plataforma: "didi", medioDePago: "nequi" }), "ya no existe");
  igual((await repo.leerConfiguracion()).ultimaSeleccion, anterior, "selección intacta");
});

// --- Gastos y apartados ---

prueba("registrarGasto valida, limpia la nota y alimenta el fondo del carro (RN-18, RN-21)", async ({ repo }) => {
  await rechaza(
    repo.registrarGasto({ turnoId: "no-existe", fechaNegocio: "2026-12-07", categoria: "lavado", monto: 15000 }),
    "turno inexistente",
  );
  const lavado = await repo.registrarGasto({ fechaNegocio: "2026-12-07", categoria: "lavado", monto: 15000, nota: "  lavado completo " });
  afirmar(lavado.turnoId === null && lavado.nota === "lavado completo", "gasto sin turno");
  const sinNota = await repo.actualizarGasto(lavado.id, { nota: "   ", monto: 16000 });
  afirmar(!("nota" in sinNota) && sinNota.monto === 16000, "nota vacía se quita");
  await rechaza(repo.actualizarGasto(lavado.id, { id: "otro" }), "el id no se edita");
  await rechaza(repo.actualizarGasto(lavado.id, { monto: -5 }), "monto negativo");

  const { turno } = await repo.iniciarTurno({ inicio: INICIO, kmInicial: 1000 });
  await repo.cerrarTurno(turno.id, { fin: FIN, kmFinal: 1100, apartados: { mantenimiento: 5000, parqueadero: 5000 } });
  const [apartado] = await repo.apartadosDelTurno(turno.id);
  await repo.actualizarApartado(apartado.id, { monto: apartado.monto + 1000 });
  // 5.000 + 5.000 + 1.000 − 16.000
  afirmar(fondoDelCarro(await repo.listarApartados(), await repo.listarGastos()) === -5000, "fondo del carro negativo");
});

// --- Respaldo ---

prueba("exportar y restaurar dan los mismos datos; una restauración que falla no cambia nada (HU-15, RNF-09)", async ({ repo }) => {
  const { turno } = await repo.iniciarTurno({ inicio: INICIO, kmInicial: 1000 });
  await repo.registrarCarrera({ montoAnotado: 18000, plataforma: "didi", medioDePago: "efectivo", registradaEn: INICIO });
  await repo.cerrarTurno(turno.id, { fin: FIN, kmFinal: 1100, gastos: [{ categoria: "gasolina", monto: 20000 }], apartados: { mantenimiento: 5000, parqueadero: 0 } });
  const exportado = await repo.exportarDatos();
  const respaldo = validarRespaldo(JSON.stringify(armarRespaldo(exportado, FIN)));
  afirmar(respaldo.valido, respaldo.error);

  // Se cambian los datos y luego se restaura el respaldo.
  await repo.registrarGasto({ fechaNegocio: "2026-12-07", categoria: "lavado", monto: 15000 });
  await repo.restaurarDatos(respaldo.datos);
  const restaurado = await repo.exportarDatos();
  igual(restaurado.gastos, exportado.gastos, "gastos como en el respaldo");
  igual(restaurado.carreras, exportado.carreras, "carreras");
  afirmar(restaurado.configuracion.ultimoRespaldo === FIN, "el respaldo queda registrado");

  // Un registro que IndexedDB rechaza (sin id) hace fallar todo: nada cambia.
  const malo = { ...respaldo.datos, gastos: [...respaldo.datos.gastos, { monto: 1 }] };
  await rechaza(repo.restaurarDatos(malo), "registro sin id");
  igual((await repo.exportarDatos()).gastos, exportado.gastos, "datos intactos");

  await repo.registrarRespaldo(INICIO);
  afirmar((await repo.leerConfiguracion()).ultimoRespaldo === INICIO, "último respaldo");
});

// --- Configuración ---

prueba("leerConfiguracion da los valores por defecto y sanea un registro dañado", async ({ repo, nombreBase }) => {
  igual((await repo.leerConfiguracion()).porcentajeComision, { uber: 20, didi: 20 }, "por defecto");
  repo.cerrar();
  const base = await abrirBase({ nombre: nombreBase });
  await transaccion(base, [ALMACENES.configuracion], "readwrite", (tx) =>
    solicitud(tx.objectStore(ALMACENES.configuracion).put({ porcentajeComision: { uber: 500, didi: 15 } }, "configuracion")),
  );
  base.close();
  const reabierto = await abrirRepositorio({ nombreBase });
  try {
    igual((await reabierto.leerConfiguracion()).porcentajeComision, { uber: 20, didi: 15 }, "saneada");
  } finally {
    reabierto.cerrar();
  }
});

// --- Ejecución ---

async function ejecutar() {
  const lista = document.getElementById("resultados");
  let fallidas = 0;
  for (const [indice, { nombre, fn }] of pruebas.entries()) {
    const nombreBase = `cuadre-pruebas-${indice}`;
    const item = document.createElement("li");
    let repo = null;
    try {
      await eliminarBase(nombreBase);
      repo = await abrirRepositorio({ nombreBase });
      await fn({ repo, nombreBase });
      item.textContent = `✔ ${nombre}`;
      item.dataset.resultado = "ok";
    } catch (error) {
      fallidas += 1;
      item.textContent = `✖ ${nombre}\n  ${error?.message ?? error}`;
      item.dataset.resultado = "fallo";
      item.style.whiteSpace = "pre-wrap";
      console.error(nombre, error);
    } finally {
      repo?.cerrar();
      await eliminarBase(nombreBase).catch(() => {});
    }
    lista.append(item);
  }
  const resumen = document.getElementById("resumen");
  resumen.textContent = `${pruebas.length - fallidas} de ${pruebas.length} pruebas pasan.`;
  document.body.dataset.estado = fallidas === 0 ? "ok" : "fallo";
}

ejecutar();
