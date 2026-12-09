import { test } from "node:test";
import assert from "node:assert/strict";
import {
  armarRespaldo,
  diasSinRespaldo,
  nombreDeArchivoDeRespaldo,
  validarRespaldo,
  VERSION_ESQUEMA_RESPALDO,
} from "../../js/dominio/respaldo.js";
import { VERSION_ESQUEMA } from "../../js/datos/base.js";
import { configuracionPorDefecto } from "../../js/dominio/configuracion.js";

// Datos ficticios: un turno cerrado del documento 02 con una carrera, un gasto y sus apartados.
const FECHAS = { creadoEn: "2026-12-07T13:00:00.000Z", modificadoEn: "2026-12-07T23:00:00.000Z", usuarioId: "local" };
function datosDePrueba() {
  return {
    configuracion: configuracionPorDefecto(),
    turnos: [
      {
        ...FECHAS,
        id: "t-1",
        estado: "cerrado",
        inicio: "2026-12-07T13:00:00.000Z",
        fin: "2026-12-07T23:00:00.000Z",
        fechaNegocio: "2026-12-07",
        kmInicial: 45000,
        kmFinal: 45150,
        kmFueraDeTurno: 0,
      },
    ],
    carreras: [
      {
        ...FECHAS,
        id: "c-1",
        turnoId: "t-1",
        fechaNegocio: "2026-12-07",
        registradaEn: "2026-12-07T15:00:00.000Z",
        plataforma: "uber",
        medioDePago: "efectivo",
        montoAnotado: 18000,
        porcentajeComision: 20,
      },
    ],
    gastos: [{ ...FECHAS, id: "g-1", turnoId: null, fechaNegocio: "2026-12-08", categoria: "lavado", monto: 15000, nota: "Lavado" }],
    apartados: [
      { ...FECHAS, id: "a-1", turnoId: "t-1", fechaNegocio: "2026-12-07", categoria: "mantenimiento", monto: 10000 },
      { ...FECHAS, id: "a-2", turnoId: "t-1", fechaNegocio: "2026-12-07", categoria: "parqueadero", monto: 0 },
    ],
    conciliaciones: [],
    cortes: [],
  };
}

const AHORA = "2026-12-09T22:00:00.000Z";
const texto = (respaldo) => JSON.stringify(respaldo);

function conCambio(cambio) {
  const respaldo = armarRespaldo(datosDePrueba(), AHORA);
  cambio(respaldo);
  return validarRespaldo(texto(respaldo));
}

test("la versión del respaldo es la del esquema de la base (documento 04, sección 7)", () => {
  assert.equal(VERSION_ESQUEMA_RESPALDO, VERSION_ESQUEMA);
});

test("nombreDeArchivoDeRespaldo usa la fecha de Colombia (HU-15, criterio 1)", () => {
  // 10:30 p. m. del 9 de diciembre en Colombia ya es 10 de diciembre en UTC.
  assert.equal(nombreDeArchivoDeRespaldo("2026-12-10T03:30:00.000Z"), "cuadre-respaldo-2026-12-09.json");
});

test("un respaldo armado se valida completo y conserva todos los datos", () => {
  const respaldo = armarRespaldo(datosDePrueba(), AHORA);
  assert.equal(respaldo.formato, "cuadre");
  assert.equal(respaldo.datos.configuracion.ultimoRespaldo, AHORA);
  const resultado = validarRespaldo(texto(respaldo));
  assert.equal(resultado.valido, true);
  assert.deepEqual(resultado.datos.turnos, datosDePrueba().turnos);
  assert.deepEqual(resultado.cantidades, { turnos: 1, carreras: 1, gastos: 1, apartados: 2, conciliaciones: 0, cortes: 0 });
  assert.equal(resultado.datos.configuracion.ultimoRespaldo, AHORA);
});

test("validarRespaldo rechaza archivos que no son respaldos de Cuadre (HU-15, criterio 3)", () => {
  for (const malo of ["", "no es JSON", "[]", "null", '{"formato":"otro","versionEsquema":1}']) {
    const resultado = validarRespaldo(malo);
    assert.equal(resultado.valido, false, malo);
    assert.match(resultado.error, /no cambiaron/);
  }
});

test("validarRespaldo rechaza una versión más nueva y datos dañados", () => {
  const casos = [
    [(r) => (r.versionEsquema = 2), /versión más nueva/],
    [(r) => (r.datos.carreras[0].montoAnotado = 0), /carrera 1/],
    [(r) => (r.datos.carreras[0].turnoId = "no-existe"), /turno que no está/],
    [(r) => (r.datos.turnos[0].kmFinal = 100), /turno 1/],
    [(r) => r.datos.apartados.push({ ...r.datos.apartados[0] }), /repite el identificador/],
    [(r) => r.datos.turnos.push({ ...r.datos.turnos[0], id: "t-2", estado: "abierto", fin: undefined, kmFinal: undefined }, { ...r.datos.turnos[0], id: "t-3", estado: "abierto", fin: undefined, kmFinal: undefined }), /más de un turno abierto/],
    [(r) => (r.datos.gastos = "nada"), /no es una lista/],
    [(r) => (r.datos.configuracion.limiteVerificacion = -5), /limiteVerificacion/],
    [(r) => (r.datos.carreras[0].creadoEn = "ayer"), /fechas de registro/],
  ];
  for (const [cambio, esperado] of casos) {
    const resultado = conCambio(cambio);
    assert.equal(resultado.valido, false, String(cambio));
    assert.match(resultado.error, esperado);
  }
});

test("validarRespaldo descarta campos desconocidos y acepta la configuración en otro orden", () => {
  const resultado = conCambio((r) => {
    r.datos.carreras[0].comentario = "<img src=x onerror=alert(1)>";
    r.datos.configuracion.porcentajeComision = { didi: 20, uber: 20 };
    r.datos.configuracion.campoViejo = true;
  });
  assert.equal(resultado.valido, true);
  assert.equal("comentario" in resultado.datos.carreras[0], false);
  assert.equal("campoViejo" in resultado.datos.configuracion, false);
});

test("diasSinRespaldo recuerda a los 7 días, también si nunca se ha respaldado (HU-15, criterio 4)", () => {
  assert.equal(diasSinRespaldo({ ultimoRespaldo: "2026-12-02T22:00:01.000Z", primerRegistro: null, ahora: AHORA }), null);
  assert.equal(diasSinRespaldo({ ultimoRespaldo: "2026-12-02T22:00:00.000Z", primerRegistro: null, ahora: AHORA }), 7);
  assert.equal(diasSinRespaldo({ ultimoRespaldo: null, primerRegistro: "2026-11-29T13:00:00.000Z", ahora: AHORA }), 10);
  assert.equal(diasSinRespaldo({ ultimoRespaldo: null, primerRegistro: null, ahora: AHORA }), null);
});
