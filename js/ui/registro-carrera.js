// Registro y corrección de una carrera (HU-04, HU-06). Viene de la prueba de
// concepto: mientras el formulario está abierto se oculta todo lo demás para
// que quede completo encima del teclado numérico.

import { MEDIOS_DE_PAGO, PLATAFORMAS } from "../dominio/carreras.js";
import { formatoHora } from "../dominio/fechas.js";
import { formatoCOP, interpretarMonto, requiereVerificacion } from "../dominio/monto.js";
import { conectarCampoConMiles } from "./campo-con-miles.js";
import { grupoDeOpciones } from "./campos.js";
import { el } from "./dom.js";
import { crearEntradaDeHistorial } from "./historial.js";
import { obtenerRepositorio } from "./repositorio.js";

/** Cómo se dice cada medio de pago en una frase: "en Uber con tarjeta". */
export const MEDIO_EN_FRASE = Object.freeze({ tarjeta: "con tarjeta", efectivo: "en efectivo", nequi: "por Nequi" });

const CLASE_REGISTRANDO = "registrando";

/**
 * HU-04, criterio 10: vibración corta al guardar, si el celular lo permite.
 * Chrome la permite después de cualquier toque en la página (activación
 * persistente), así que llamarla tras guardar no la bloquea. 40 ms no se
 * sentía en la prueba en Android; algunos motores no arrancan con tan poco.
 */
const MS_VIBRACION = 100;

function vibrar() {
  try {
    navigator.vibrate?.(MS_VIBRACION);
  } catch {
    // Sin vibración la carrera se guarda igual.
  }
}

/**
 * Crea el formulario de carrera. Sirve para registrar una nueva (HU-04) y
 * para corregir o eliminar una ya guardada (HU-06).
 * @param {{ alGuardar: (carrera: object, accion: "registrada"|"corregida"|"eliminada") => void, alCerrar: () => void, senal?: AbortSignal }} acciones
 */
export function crearRegistroDeCarrera({ alGuardar, alCerrar, senal }) {
  const campo = el("input", {
    clase: "lectura-campo",
    atributos: {
      id: "monto-carrera",
      type: "text",
      inputmode: "numeric",
      pattern: "[0-9.]*",
      autocomplete: "off",
      enterkeyhint: "done",
      maxlength: "11",
      placeholder: "0",
      "aria-describedby": "aviso-carrera",
    },
  });
  const aviso = el("p", { clase: "aviso", atributos: { id: "aviso-carrera", role: "alert" } });
  const guardar = el("button", { clase: "boton boton-principal", texto: "Guardar", atributos: { type: "submit" } });
  const cancelar = el("button", { clase: "boton boton-secundario", texto: "Cancelar", atributos: { type: "button" } });
  const eliminar = el("button", { clase: "boton boton-peligro", texto: "Eliminar carrera", atributos: { type: "button" } });
  const nombreDelCampo = el("span", { clase: "lectura-nombre", texto: "Monto de la carrera" });
  const plataformas = grupoDeOpciones("Plataforma", "plataforma", PLATAFORMAS);
  const medios = grupoDeOpciones("Medio de pago", "medioDePago", MEDIOS_DE_PAGO);

  const formulario = el(
    "form",
    { clase: "registro", atributos: { novalidate: "", "aria-label": "Registrar carrera" } },
    el("label", { clase: "lectura", atributos: { for: "monto-carrera" } },
      nombreDelCampo,
      el("span", { clase: "lectura-ventana" }, el("span", { clase: "lectura-signo", texto: "$", atributos: { "aria-hidden": "true" } }), campo),
    ),
    plataformas,
    medios,
    aviso,
    el("div", { clase: "acciones" }, cancelar, guardar),
    eliminar,
  );
  formulario.hidden = true;

  const estado = {
    carrera: null, // La carrera que se corrige; null si es nueva.
    seleccion: { plataforma: "uber", medioDePago: "tarjeta" },
    limiteVerificacion: 0,
    montoPorConfirmar: null, // RN-09: monto alto que espera un segundo toque.
    eliminarPorConfirmar: false,
    guardando: false,
  };

  const formato = conectarCampoConMiles(campo, () => {
    estado.montoPorConfirmar = null;
    estado.eliminarPorConfirmar = false;
    mostrarAviso("");
  });

  function mostrarAviso(texto) {
    aviso.textContent = texto;
    const base = estado.carrera ? "Guardar cambios" : "Guardar";
    guardar.textContent = estado.montoPorConfirmar === null ? base : `Sí, guardar ${formatoCOP(estado.montoPorConfirmar)}`;
    eliminar.textContent = estado.eliminarPorConfirmar
      ? `Sí, eliminar la carrera de ${formatoCOP(estado.carrera.montoAnotado)}`
      : "Eliminar carrera";
  }

  function pintarOpciones() {
    for (const grupo of formulario.querySelectorAll(".opciones")) {
      const elegido = estado.seleccion[grupo.dataset.grupo];
      for (const boton of grupo.querySelectorAll("button[data-valor]")) {
        boton.setAttribute("aria-pressed", String(boton.dataset.valor === elegido));
      }
    }
  }

  // "Atrás" cierra el registro y deja al conductor en la pantalla de origen.
  const entrada = crearEntradaDeHistorial({ alVolver: () => cerrar(), senal });

  function salir() {
    document.body.classList.remove(CLASE_REGISTRANDO);
    formulario.hidden = true;
    entrada.cerrar();
  }

  function cerrar() {
    salir();
    alCerrar();
  }

  // HU-04, criterio 3: cada cambio de plataforma o medio de pago es un solo toque.
  formulario.addEventListener("click", (evento) => {
    const boton = evento.target.closest("button[data-valor]");
    if (!boton) return;
    estado.seleccion[boton.parentElement.dataset.grupo] = boton.dataset.valor;
    estado.eliminarPorConfirmar = false;
    mostrarAviso("");
    pintarOpciones();
    campo.focus({ preventScroll: true });
  });
  // Tocar una opción no le quita el foco al campo, así el teclado no se cierra.
  for (const grupo of formulario.querySelectorAll(".opciones")) {
    grupo.addEventListener("mousedown", (evento) => evento.preventDefault());
  }

  cancelar.addEventListener("click", cerrar);
  formulario.addEventListener("keydown", (evento) => {
    if (evento.key === "Escape") cerrar();
  });

  async function ejecutar(trabajo) {
    if (estado.guardando) return; // Evita guardar dos veces con un doble toque.
    estado.guardando = true;
    guardar.disabled = true;
    eliminar.disabled = true;
    try {
      await trabajo(await obtenerRepositorio());
    } catch (error) {
      mostrarAviso(error?.message ?? "No se pudo guardar. Intenta de nuevo.");
    } finally {
      estado.guardando = false;
      guardar.disabled = false;
      eliminar.disabled = false;
    }
  }

  formulario.addEventListener("submit", (evento) => {
    evento.preventDefault();
    if (estado.guardando) return;
    estado.eliminarPorConfirmar = false;

    // HU-04, criterio 6: ni vacío ni 0.
    const resultado = interpretarMonto(campo.value);
    if (!resultado.valido) {
      mostrarAviso(resultado.error);
      campo.focus();
      return;
    }

    // HU-04, criterio 5 y RN-09: un monto alto se confirma con un segundo toque.
    const monto = resultado.monto;
    if (requiereVerificacion(monto, estado.limiteVerificacion) && estado.montoPorConfirmar !== monto) {
      estado.montoPorConfirmar = monto;
      mostrarAviso(`${formatoCOP(monto)} es más de ${formatoCOP(estado.limiteVerificacion)}. Revisa que esté bien escrito.`);
      campo.focus({ preventScroll: true });
      return;
    }

    const { plataforma, medioDePago } = estado.seleccion;
    ejecutar(async (repositorio) => {
      if (estado.carrera) {
        const corregida = await repositorio.actualizarCarrera(estado.carrera.id, { montoAnotado: monto, plataforma, medioDePago });
        salir();
        alGuardar(corregida, "corregida");
      } else {
        const carrera = await repositorio.registrarCarrera({
          montoAnotado: monto,
          plataforma,
          medioDePago,
          registradaEn: new Date().toISOString(),
        });
        salir();
        vibrar();
        alGuardar(carrera, "registrada");
      }
    });
  });

  // HU-06, criterio 2: eliminar pide confirmación con un segundo toque (RN-29).
  eliminar.addEventListener("click", () => {
    if (!estado.carrera) return;
    if (!estado.eliminarPorConfirmar) {
      estado.eliminarPorConfirmar = true;
      estado.montoPorConfirmar = null;
      mostrarAviso("Toca otra vez para eliminarla. No se puede deshacer.");
      return;
    }
    const carrera = estado.carrera;
    ejecutar(async (repositorio) => {
      await repositorio.eliminarCarrera(carrera.id);
      salir();
      alGuardar(carrera, "eliminada");
    });
  });

  function mostrar({ titulo, carrera, seleccion, limiteVerificacion }) {
    estado.carrera = carrera;
    estado.seleccion = { ...seleccion };
    estado.limiteVerificacion = limiteVerificacion;
    estado.montoPorConfirmar = null;
    estado.eliminarPorConfirmar = false;
    formulario.setAttribute("aria-label", titulo);
    // Al corregir se dice cuál carrera es, para no confundirlo con una nueva.
    nombreDelCampo.textContent = carrera ? `Corregir la carrera de las ${formatoHora(carrera.registradaEn)}` : "Monto de la carrera";
    formato.poner(carrera ? carrera.montoAnotado : "");
    eliminar.hidden = !carrera;
    mostrarAviso("");
    pintarOpciones();
    formulario.hidden = false;
    document.body.classList.add(CLASE_REGISTRANDO);
    entrada.abrir();
    window.scrollTo(0, 0);
    // HU-04, criterio 1: el foco se da dentro del mismo toque para que Chrome
    // en Android abra el teclado numérico sin tocar el campo.
    campo.focus({ preventScroll: true });
  }

  return {
    elemento: formulario,

    /**
     * Abre el registro de una carrera nueva. Debe llamarse dentro del toque
     * del conductor.
     * @param {{ seleccion: { plataforma: string, medioDePago: string }, limiteVerificacion: number }} datos
     */
    abrir({ seleccion, limiteVerificacion }) {
      // HU-04, criterio 2 y RN-07: la selección de la última carrera.
      mostrar({ titulo: "Registrar carrera", carrera: null, seleccion, limiteVerificacion });
    },

    /**
     * Abre la corrección de una carrera guardada (HU-06, criterio 2).
     * @param {object} carrera
     * @param {{ limiteVerificacion: number }} datos
     */
    corregir(carrera, { limiteVerificacion }) {
      const seleccion = { plataforma: carrera.plataforma, medioDePago: carrera.medioDePago };
      mostrar({ titulo: "Corregir carrera", carrera, seleccion, limiteVerificacion });
    },
  };
}
