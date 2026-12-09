// Registro de una carrera (HU-04). Viene de la prueba de concepto: mientras el
// registro está abierto se oculta todo lo demás para que el formulario quede
// completo encima del teclado numérico.

import { MEDIOS_DE_PAGO, PLATAFORMAS } from "../dominio/carreras.js";
import { formatoCOP, interpretarMonto, requiereVerificacion } from "../dominio/monto.js";
import { conectarCampoConMiles } from "./campo-con-miles.js";
import { el } from "./dom.js";
import { obtenerRepositorio } from "./repositorio.js";

/** Cómo se dice cada medio de pago en una frase: "en Uber con tarjeta". */
export const MEDIO_EN_FRASE = Object.freeze({ tarjeta: "con tarjeta", efectivo: "en efectivo", nequi: "por Nequi" });

const CLASE_REGISTRANDO = "registrando";

function grupoDeOpciones(leyenda, grupo, opciones) {
  const botones = Object.entries(opciones).map(([valor, nombre]) =>
    el("button", { clase: "opcion", texto: nombre, atributos: { type: "button", "data-valor": valor, "aria-pressed": "false" } }),
  );
  const contenedor = el("div", { clase: "opciones", atributos: { "data-grupo": grupo } }, ...botones);
  return el("fieldset", { clase: "grupo" }, el("legend", { texto: leyenda }), contenedor);
}

/**
 * Crea el formulario de registro de carrera.
 * @param {{ alGuardar: (carrera: object) => void, alCerrar: () => void }} acciones
 */
export function crearRegistroDeCarrera({ alGuardar, alCerrar }) {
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
  const plataformas = grupoDeOpciones("Plataforma", "plataforma", PLATAFORMAS);
  const medios = grupoDeOpciones("Medio de pago", "medioDePago", MEDIOS_DE_PAGO);

  const formulario = el(
    "form",
    { clase: "registro", atributos: { novalidate: "", "aria-label": "Registrar carrera" }, },
    el("label", { clase: "lectura", atributos: { for: "monto-carrera" } },
      el("span", { clase: "lectura-nombre", texto: "Monto de la carrera" }),
      el("span", { clase: "lectura-ventana" }, el("span", { clase: "lectura-signo", texto: "$", atributos: { "aria-hidden": "true" } }), campo),
    ),
    plataformas,
    medios,
    aviso,
    el("div", { clase: "acciones" }, cancelar, guardar),
  );
  formulario.hidden = true;

  const estado = {
    seleccion: { plataforma: "uber", medioDePago: "tarjeta" },
    limiteVerificacion: 0,
    montoPorConfirmar: null, // RN-09: monto alto que espera un segundo toque.
    guardando: false,
  };

  const formato = conectarCampoConMiles(campo, () => {
    estado.montoPorConfirmar = null;
    mostrarAviso("");
  });

  function mostrarAviso(texto) {
    aviso.textContent = texto;
    guardar.textContent = estado.montoPorConfirmar === null ? "Guardar" : `Sí, guardar ${formatoCOP(estado.montoPorConfirmar)}`;
  }

  function pintarOpciones() {
    for (const grupo of formulario.querySelectorAll(".opciones")) {
      const elegido = estado.seleccion[grupo.dataset.grupo];
      for (const boton of grupo.querySelectorAll("button[data-valor]")) {
        boton.setAttribute("aria-pressed", String(boton.dataset.valor === elegido));
      }
    }
  }

  function cerrar() {
    document.body.classList.remove(CLASE_REGISTRANDO);
    formulario.hidden = true;
    alCerrar();
  }

  // Criterio 3: cada cambio de plataforma o medio de pago es un solo toque.
  formulario.addEventListener("click", (evento) => {
    const boton = evento.target.closest("button[data-valor]");
    if (!boton) return;
    estado.seleccion[boton.parentElement.dataset.grupo] = boton.dataset.valor;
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

  formulario.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    if (estado.guardando) return; // Evita guardar dos veces con un doble toque.

    // Criterio 6: ni vacío ni 0.
    const resultado = interpretarMonto(campo.value);
    if (!resultado.valido) {
      mostrarAviso(resultado.error);
      campo.focus();
      return;
    }

    // Criterio 5 y RN-09: un monto alto se confirma con un segundo toque.
    const monto = resultado.monto;
    if (requiereVerificacion(monto, estado.limiteVerificacion) && estado.montoPorConfirmar !== monto) {
      estado.montoPorConfirmar = monto;
      mostrarAviso(`${formatoCOP(monto)} es más de ${formatoCOP(estado.limiteVerificacion)}. Revisa que esté bien escrito.`);
      campo.focus({ preventScroll: true });
      return;
    }

    estado.guardando = true;
    guardar.disabled = true;
    try {
      const repositorio = await obtenerRepositorio();
      const carrera = await repositorio.registrarCarrera({
        montoAnotado: monto,
        plataforma: estado.seleccion.plataforma,
        medioDePago: estado.seleccion.medioDePago,
        registradaEn: new Date().toISOString(),
      });
      document.body.classList.remove(CLASE_REGISTRANDO);
      formulario.hidden = true;
      alGuardar(carrera);
    } catch (error) {
      mostrarAviso(error?.message ?? "No se pudo guardar la carrera. Intenta de nuevo.");
    } finally {
      estado.guardando = false;
      guardar.disabled = false;
    }
  });

  return {
    elemento: formulario,

    /**
     * Abre el registro. Debe llamarse dentro del toque del conductor para que
     * Chrome en Android abra el teclado numérico sin tocar el campo (criterio 1).
     * @param {{ seleccion: { plataforma: string, medioDePago: string }, limiteVerificacion: number }} datos
     */
    abrir({ seleccion, limiteVerificacion }) {
      // Criterio 2 y RN-07: la selección de la última carrera.
      estado.seleccion = { ...seleccion };
      estado.limiteVerificacion = limiteVerificacion;
      estado.montoPorConfirmar = null;
      formato.poner("");
      mostrarAviso("");
      pintarOpciones();
      formulario.hidden = false;
      document.body.classList.add(CLASE_REGISTRANDO);
      window.scrollTo(0, 0);
      campo.focus({ preventScroll: true });
    },
  };
}
