// Pantalla Gastos (HU-07): fondo del carro, registrar un gasto y corregir o
// eliminar los registrados (RN-29). Los gastos se pueden registrar en
// cualquier momento, con o sin turno (RN-18).

import { formatoFecha, formatoHora, fechaNegocio } from "../dominio/fechas.js";
import {
  CATEGORIAS_DE_GASTO,
  MAXIMO_CARACTERES_NOTA,
  advertenciaDeFondo,
  asociacionInicialDeGasto,
  esGastoDeFondo,
  fondoDelCarro,
  ordenarGastosRecientes,
} from "../dominio/gastos.js";
import { formatoCOP, interpretarMonto, requiereVerificacion } from "../dominio/monto.js";
import { ESTADOS_TURNO } from "../dominio/turnos.js";
import { campoDeLectura, grupoDeOpciones } from "./campos.js";
import { el, reemplazar } from "./dom.js";
import { crearEntradaDeHistorial } from "./historial.js";
import { obtenerRepositorio } from "./repositorio.js";
import { frase } from "./textos.js";

const SEGUNDOS_CONFIRMACION = 6;

/** Nombres de las categorías para el grupo de opciones, más cortos para que quepan. */
const NOMBRES_CORTOS = Object.freeze({
  gasolina: "Gasolina",
  parqueadero: "Parqueadero",
  lavado: "Lavado",
  mantenimiento: "Mantenimiento",
});

/** "de lavado", "de mantenimiento realizado": para las confirmaciones. */
function categoriaEnFrase(categoria) {
  return `de ${CATEGORIAS_DE_GASTO[categoria].nombre.toLowerCase()}`;
}

export const pantallaGastos = {
  /** @param {{ senal: AbortSignal }} contexto */
  crear({ senal }) {
    const titulo = el("h1", { texto: "Gastos" });
    const confirmacion = el("p", { clase: "confirmacion", atributos: { role: "status", "aria-live": "polite" } });
    confirmacion.hidden = true;
    const cuerpo = el("div", { clase: "gastos-cuerpo" }, el("p", { clase: "nota", texto: "Cargando…" }));
    const seccion = el("section", { clase: "pantalla gastos" }, titulo, confirmacion, cuerpo);

    let datos = null;
    let temporizador = null;
    let gastoParaFoco = null;
    senal.addEventListener("abort", () => clearTimeout(temporizador));

    const entrada = crearEntradaDeHistorial({ senal, alVolver: () => pintarLista() });

    function confirmar(texto) {
      confirmacion.textContent = texto;
      confirmacion.hidden = false;
      clearTimeout(temporizador);
      temporizador = setTimeout(() => {
        confirmacion.hidden = true;
      }, SEGUNDOS_CONFIRMACION * 1000);
    }

    async function cargar() {
      try {
        const repositorio = await obtenerRepositorio();
        const [turnos, gastos, apartados, configuracion] = await Promise.all([
          repositorio.listarTurnos(),
          repositorio.listarGastos(),
          repositorio.listarApartados(),
          repositorio.leerConfiguracion(),
        ]);
        datos = { turnos, gastos, apartados, configuracion };
        return !senal.aborted;
      } catch (error) {
        console.error(error);
        reemplazar(
          cuerpo,
          el("p", { clase: "aviso", texto: "No se pudieron leer los datos guardados en este celular. Cierra Cuadre y vuelve a abrirlo." }),
        );
        return false;
      }
    }

    function turnoPorId(id) {
      return datos.turnos.find((turno) => turno.id === id) ?? null;
    }

    // --- Lista: fondo del carro y gastos registrados ---

    function pintarLista() {
      entrada.cerrar();
      titulo.textContent = "Gastos";
      const fondo = fondoDelCarro(datos.apartados, datos.gastos);
      const advertencia = advertenciaDeFondo(fondo);

      // RN-21: el fondo del carro se lee como una ventana del taxímetro. Si
      // queda negativo, cambia a color de deuda y lo advierte (HU-07, criterio 5).
      const panelFondo = el(
        "section",
        { clase: fondo < 0 ? "fondo fondo-negativo" : "fondo", atributos: { "aria-labelledby": "titulo-fondo" } },
        el("h2", { clase: "fondo-nombre", texto: "Fondo del carro", atributos: { id: "titulo-fondo" } }),
        el("p", { clase: "fondo-valor", texto: formatoCOP(fondo) }),
        el("p", { clase: "nota", texto: "Lo que has apartado al cerrar turnos, menos lo que has gastado en parqueadero, lavado y mantenimiento." }),
        advertencia ? el("p", { clase: "aviso", texto: advertencia }) : null,
      );

      const registrar = el("button", {
        clase: "boton boton-principal boton-grande",
        texto: "Registrar gasto",
        atributos: { type: "button", "data-accion": "registrar-gasto" },
      });
      registrar.addEventListener("click", () => pintarFormulario(null));

      const gastos = ordenarGastosRecientes(datos.gastos);
      const hoy = fechaNegocio(new Date());
      const lista =
        gastos.length === 0
          ? el("p", { clase: "nota", texto: "Todavía no hay gastos. Cuando registres uno, aparece aquí." })
          : el(
              "ul",
              { clase: "lista-carreras" },
              ...gastos.map((gasto) => {
                const turno = gasto.turnoId ? turnoPorId(gasto.turnoId) : null;
                const detalle = [formatoFecha(gasto.fechaNegocio, { referencia: hoy }), turno ? "en un turno" : "sin turno"];
                const boton = el(
                  "button",
                  {
                    clase: "carrera gasto-fila",
                    atributos: {
                      type: "button",
                      "data-id": gasto.id,
                      "aria-label": `${formatoCOP(gasto.monto)} ${categoriaEnFrase(gasto.categoria)}, ${detalle.join(", ")}. Tocar para corregir.`,
                    },
                  },
                  el("span", { clase: "carrera-monto", texto: formatoCOP(gasto.monto) }),
                  el("span", { clase: "carrera-hora", texto: CATEGORIAS_DE_GASTO[gasto.categoria].nombre }),
                  el("span", { clase: "carrera-detalle", texto: detalle.join(", ") }),
                  gasto.nota ? el("span", { clase: "carrera-detalle gasto-nota", texto: gasto.nota }) : null,
                );
                boton.addEventListener("click", () => pintarFormulario(gasto));
                return el("li", {}, boton);
              }),
            );

      reemplazar(
        cuerpo,
        panelFondo,
        registrar,
        el("h2", { texto: "Gastos registrados" }),
        gastos.length > 0 ? el("p", { clase: "nota", texto: "Toca un gasto para corregirlo o eliminarlo." }) : null,
        lista,
      );

      if (gastoParaFoco) {
        cuerpo.querySelector(`[data-id="${CSS.escape(gastoParaFoco)}"]`)?.focus({ preventScroll: true });
        gastoParaFoco = null;
      }
    }

    // --- Formulario: registrar o corregir un gasto ---

    /** @param {object|null} gasto null para registrar uno nuevo. */
    function pintarFormulario(gasto) {
      entrada.abrir();
      confirmacion.hidden = true;
      titulo.textContent = gasto ? "Corregir gasto" : "Registrar gasto";
      const turnoAbierto = datos.turnos.find((turno) => turno.estado === ESTADOS_TURNO.abierto) ?? null;

      // HU-07, criterios 2 y 3: con turno abierto se asocia a él; sin turno,
      // queda con la fecha de hoy. Al corregir se parte de lo guardado.
      const inicial = gasto
        ? { turnoId: gasto.turnoId, fechaNegocio: gasto.fechaNegocio }
        : asociacionInicialDeGasto(datos.turnos, new Date());
      const turnoAsociable = inicial.turnoId ? turnoPorId(inicial.turnoId) : null;
      const estado = {
        categoria: gasto?.categoria ?? null,
        asociado: turnoAsociable !== null,
        montoPorConfirmar: null,
        eliminarPorConfirmar: false,
        guardando: false,
      };

      const monto = campoDeLectura({ id: "gasto-monto", nombre: "Monto", signo: "$" });
      monto.formato.poner(gasto ? gasto.monto : "");
      monto.campo.setAttribute("enterkeyhint", "done");
      const categorias = grupoDeOpciones("Categoría", "categoria", NOMBRES_CORTOS);
      categorias.classList.add("grupo-categorias");

      // Asociación al turno: una casilla que se puede quitar (criterio 2).
      let bloqueTurno = null;
      const casilla = el("input", { atributos: { id: "gasto-en-turno", type: "checkbox" } });
      if (turnoAsociable) {
        casilla.checked = true;
        const textoTurno =
          turnoAsociable.estado === ESTADOS_TURNO.abierto
            ? `En el turno abierto, desde las ${formatoHora(turnoAsociable.inicio)}`
            : `En el turno del ${formatoFecha(turnoAsociable.fechaNegocio)}`;
        bloqueTurno = el("div", { clase: "casilla" }, casilla, el("label", { texto: textoTurno, atributos: { for: "gasto-en-turno" } }));
      }

      const campoFecha = el("input", {
        clase: "campo-hora",
        atributos: { id: "gasto-fecha", type: "date", value: inicial.fechaNegocio, max: fechaNegocio(new Date()) },
      });
      const bloqueFecha = el(
        "div",
        { clase: "campo-en-linea" },
        el("label", { texto: "Fecha", atributos: { for: "gasto-fecha" } }),
        campoFecha,
      );
      bloqueFecha.hidden = estado.asociado;

      const campoNota = el("input", {
        clase: "campo-texto",
        atributos: { id: "gasto-nota", type: "text", maxlength: String(MAXIMO_CARACTERES_NOTA), autocomplete: "off", enterkeyhint: "done" },
      });
      campoNota.value = gasto?.nota ?? "";
      const bloqueNota = el(
        "div",
        { clase: "campo-apilado" },
        el("label", { texto: "Nota (opcional)", atributos: { for: "gasto-nota" } }),
        campoNota,
      );

      // Los avisos van debajo del monto, donde el teclado no los tapa. La
      // confirmación de monto alto trae su propio botón.
      const aviso = el("div", { clase: "aviso-campo", atributos: { role: "alert" } });
      const cancelar = el("button", { clase: "boton boton-secundario", texto: "Cancelar", atributos: { type: "button" } });
      const guardar = el("button", { clase: "boton boton-principal", texto: "Guardar gasto", atributos: { type: "submit" } });
      const eliminar = el("button", { clase: "boton boton-peligro", texto: "Eliminar gasto", atributos: { type: "button" } });

      const formulario = el(
        "form",
        { clase: "formulario-gasto", atributos: { novalidate: "", "aria-label": titulo.textContent } },
        monto.bloque,
        aviso,
        categorias,
        bloqueTurno,
        bloqueFecha,
        bloqueNota,
        el("div", { clase: "acciones" }, cancelar, guardar),
        gasto ? eliminar : null,
      );

      function pintarEstado(textoAviso = "") {
        for (const boton of categorias.querySelectorAll("button[data-valor]")) {
          boton.setAttribute("aria-pressed", String(boton.dataset.valor === estado.categoria));
        }
        const hijos = textoAviso ? [el("p", { clase: "aviso", texto: textoAviso })] : [];
        if (textoAviso && estado.montoPorConfirmar !== null) {
          const confirmarMonto = el("button", {
            clase: "boton boton-secundario",
            texto: `Sí, guardar ${formatoCOP(estado.montoPorConfirmar)}`,
            atributos: { type: "button" },
          });
          confirmarMonto.addEventListener("click", () => formulario.requestSubmit());
          hijos.push(confirmarMonto);
        }
        aviso.replaceChildren(...hijos);
        aviso.hidden = hijos.length === 0;
        guardar.textContent = estado.montoPorConfirmar === null ? "Guardar gasto" : `Sí, guardar ${formatoCOP(estado.montoPorConfirmar)}`;
        eliminar.textContent = estado.eliminarPorConfirmar ? `Sí, eliminar el gasto de ${formatoCOP(gasto.monto)}` : "Eliminar gasto";
      }

      function reiniciarConfirmaciones() {
        estado.montoPorConfirmar = null;
        estado.eliminarPorConfirmar = false;
        pintarEstado("");
      }

      categorias.addEventListener("click", (evento) => {
        const boton = evento.target.closest("button[data-valor]");
        if (!boton) return;
        estado.categoria = boton.dataset.valor;
        reiniciarConfirmaciones();
      });
      casilla.addEventListener("change", () => {
        estado.asociado = casilla.checked;
        // Sin turno, la fecha se puede elegir; con turno, es la del turno.
        bloqueFecha.hidden = estado.asociado;
        reiniciarConfirmaciones();
      });
      for (const campo of [monto.campo, campoFecha, campoNota]) campo.addEventListener("input", reiniciarConfirmaciones);
      cancelar.addEventListener("click", () => pintarLista());

      async function ejecutar(trabajo) {
        if (estado.guardando) return; // Evita guardar dos veces con un doble toque.
        estado.guardando = true;
        for (const boton of [guardar, eliminar, cancelar]) boton.disabled = true;
        try {
          const repositorio = await obtenerRepositorio();
          await trabajo(repositorio);
        } catch (error) {
          pintarEstado(error?.message ?? "No se pudo guardar. Intenta de nuevo.");
        } finally {
          estado.guardando = false;
          for (const boton of [guardar, eliminar, cancelar]) boton.disabled = false;
        }
      }

      formulario.addEventListener("submit", (evento) => {
        evento.preventDefault();
        estado.eliminarPorConfirmar = false;

        const valor = interpretarMonto(monto.campo.value);
        if (!valor.valido) {
          pintarEstado(valor.error);
          monto.campo.focus();
          return;
        }
        if (!estado.categoria) {
          pintarEstado("Elige la categoría del gasto.");
          return;
        }
        const turnoId = estado.asociado ? turnoAsociable.id : null;
        const fecha = estado.asociado ? turnoAsociable.fechaNegocio : campoFecha.value;
        if (!fecha) {
          pintarEstado("Elige la fecha del gasto.");
          campoFecha.focus();
          return;
        }

        // RN-09: un monto alto se confirma con un segundo toque, como en las carreras.
        if (requiereVerificacion(valor.monto, datos.configuracion.limiteVerificacion) && estado.montoPorConfirmar !== valor.monto) {
          estado.montoPorConfirmar = valor.monto;
          pintarEstado(
            `${formatoCOP(valor.monto)} es más de ${formatoCOP(datos.configuracion.limiteVerificacion)}. Revisa que esté bien escrito.`,
          );
          monto.campo.focus({ preventScroll: true });
          return;
        }

        const cambios = { turnoId, fechaNegocio: fecha, categoria: estado.categoria, monto: valor.monto, nota: campoNota.value };
        ejecutar(async (repositorio) => {
          const guardado = gasto ? await repositorio.actualizarGasto(gasto.id, cambios) : await repositorio.registrarGasto(cambios);
          if (!(await cargar())) return;
          gastoParaFoco = guardado.id;
          pintarLista();
          // HU-07, criterio 5: si el fondo del carro queda negativo, se advierte al guardar.
          const advertencia = esGastoDeFondo(guardado) ? advertenciaDeFondo(fondoDelCarro(datos.apartados, datos.gastos)) : null;
          const texto = `${gasto ? "Gasto corregido" : "Gasto guardado"}: ${formatoCOP(guardado.monto)} ${categoriaEnFrase(guardado.categoria)}.`;
          confirmar(advertencia ? `${texto} ${frase(advertencia)}` : texto);
        });
      });

      // RN-29: eliminar pide confirmación con un segundo toque.
      eliminar.addEventListener("click", () => {
        if (!estado.eliminarPorConfirmar) {
          estado.eliminarPorConfirmar = true;
          estado.montoPorConfirmar = null;
          pintarEstado("Toca otra vez para eliminarlo. No se puede deshacer.");
          return;
        }
        ejecutar(async (repositorio) => {
          await repositorio.eliminarGasto(gasto.id);
          if (!(await cargar())) return;
          pintarLista();
          confirmar(`Gasto eliminado: ${formatoCOP(gasto.monto)} ${categoriaEnFrase(gasto.categoria)}.`);
          titulo.focus({ preventScroll: true });
        });
      });

      reemplazar(cuerpo, formulario);
      pintarEstado("");
      window.scrollTo(0, 0);
      monto.campo.focus({ preventScroll: true });
    }

    cargar().then((listo) => {
      if (listo) pintarLista();
    });
    return seccion;
  },
};
