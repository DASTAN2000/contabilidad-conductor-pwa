import { test } from "node:test";
import assert from "node:assert/strict";
import { configuracionPorDefecto, normalizarConfiguracion } from "../../js/dominio/configuracion.js";

const POR_DEFECTO = {
  porcentajeComision: { uber: 20, didi: 20 },
  diaCorte: { uber: 2, didi: 2 },
  inicioSemana: 1,
  limiteVerificacion: 200000,
  ultimoRespaldo: null,
  ultimaSeleccion: { plataforma: "uber", medioDePago: "tarjeta" },
  ultimosApartados: { mantenimiento: 0, parqueadero: 0 },
};

test("configuracionPorDefecto sigue el documento 04 (sección 3.7)", () => {
  assert.deepEqual(configuracionPorDefecto(), POR_DEFECTO);
  // Cada llamada devuelve un objeto nuevo.
  configuracionPorDefecto().porcentajeComision.uber = 99;
  assert.equal(configuracionPorDefecto().porcentajeComision.uber, 20);
});

test("normalizarConfiguracion conserva lo válido", () => {
  const guardada = {
    porcentajeComision: { uber: 18, didi: 15 },
    diaCorte: { uber: 0, didi: 6 },
    inicioSemana: 0,
    limiteVerificacion: 150000,
    ultimoRespaldo: "2026-12-08T22:00:00.000Z",
    ultimaSeleccion: { plataforma: "didi", medioDePago: "nequi" },
    ultimosApartados: { mantenimiento: 30000, parqueadero: 10000 },
  };
  assert.deepEqual(normalizarConfiguracion(guardada), guardada);
});

test("normalizarConfiguracion reemplaza lo que falta o está dañado", () => {
  assert.deepEqual(normalizarConfiguracion(undefined), POR_DEFECTO);
  assert.deepEqual(
    normalizarConfiguracion({
      porcentajeComision: { uber: 120, didi: "15" },
      diaCorte: { uber: 7 },
      inicioSemana: 1.5,
      limiteVerificacion: 0,
      ultimoRespaldo: "ayer",
      ultimaSeleccion: { plataforma: "taxi", medioDePago: "nequi" },
      ultimosApartados: { mantenimiento: -1, parqueadero: 5000 },
      campoDesconocido: "<script>",
    }),
    {
      ...POR_DEFECTO,
      ultimaSeleccion: { plataforma: "uber", medioDePago: "nequi" },
      ultimosApartados: { mantenimiento: 0, parqueadero: 5000 },
    },
  );
});
