// Pantalla Datos (HU-15): respaldar y restaurar. El respaldo es un archivo
// JSON que el conductor guarda fuera del celular; restaurar reemplaza todos
// los datos, solo después de validar el archivo completo y de confirmar.

import { fechaNegocio, formatoFecha, formatoHora } from "../dominio/fechas.js";
import {
  BYTES_MAXIMOS_DE_RESPALDO,
  armarRespaldo,
  nombreDeArchivoDeRespaldo,
  validarRespaldo,
} from "../dominio/respaldo.js";
import { el, reemplazar } from "./dom.js";
import { obtenerRepositorio } from "./repositorio.js";
import { frase } from "./textos.js";

const SEGUNDOS_CONFIRMACION = 8;

/** "lunes 7 de diciembre a las 8:00 p. m." */
function momento(instante) {
  return `${formatoFecha(fechaNegocio(instante), { referencia: fechaNegocio(new Date()) })} a las ${formatoHora(instante)}`;
}

/** "3 turnos, 1 carrera y 2 gastos" para la confirmación de restaurar. */
function resumenDeCantidades({ turnos, carreras, gastos }) {
  const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
  return `${plural(turnos, "turno", "turnos")}, ${plural(carreras, "carrera", "carreras")} y ${plural(gastos, "gasto", "gastos")}`;
}

/** Descarga un texto como archivo, sin servidor (HU-15, criterio 1). */
function descargar(nombre, texto) {
  const url = URL.createObjectURL(new Blob([texto], { type: "application/json" }));
  const enlace = el("a", { atributos: { href: url, download: nombre } });
  enlace.hidden = true;
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  // Se libera después, para no cortar la descarga.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export const pantallaDatos = {
  /** @param {{ senal: AbortSignal }} contexto */
  crear({ senal }) {
    const titulo = el("h1", { texto: "Datos" });
    const confirmacion = el("p", { clase: "confirmacion", atributos: { role: "status", "aria-live": "polite" } });
    confirmacion.hidden = true;
    const cuerpo = el("div", { clase: "datos-cuerpo" }, el("p", { clase: "nota", texto: "Cargando…" }));
    const seccion = el("section", { clase: "pantalla datos" }, titulo, confirmacion, cuerpo);

    let temporizador = null;
    senal.addEventListener("abort", () => clearTimeout(temporizador));

    function confirmar(texto) {
      confirmacion.textContent = texto;
      confirmacion.hidden = false;
      clearTimeout(temporizador);
      temporizador = setTimeout(() => {
        confirmacion.hidden = true;
      }, SEGUNDOS_CONFIRMACION * 1000);
    }

    async function pintar() {
      let configuracion;
      try {
        configuracion = await (await obtenerRepositorio()).leerConfiguracion();
      } catch (error) {
        console.error(error);
        reemplazar(cuerpo, el("p", { clase: "aviso", texto: "No se pudieron leer los datos guardados en este celular. Cierra Cuadre y vuelve a abrirlo." }));
        return;
      }
      if (senal.aborted) return;
      reemplazar(cuerpo, seccionRespaldo(configuracion), seccionRestaurar());
    }

    // --- Respaldar (criterio 1) ---

    function seccionRespaldo(configuracion) {
      const respaldar = el("button", { clase: "boton boton-principal boton-grande", texto: "Respaldar", atributos: { type: "button" } });
      const aviso = el("p", { clase: "aviso", atributos: { role: "alert" } });

      respaldar.addEventListener("click", async () => {
        if (respaldar.disabled) return;
        respaldar.disabled = true;
        aviso.textContent = "";
        try {
          const repositorio = await obtenerRepositorio();
          const ahora = new Date();
          const respaldo = armarRespaldo(await repositorio.exportarDatos(), ahora);
          const nombre = nombreDeArchivoDeRespaldo(ahora);
          descargar(nombre, JSON.stringify(respaldo, null, 1));
          await repositorio.registrarRespaldo(respaldo.exportadoEn);
          await pintar();
          confirmar(`Respaldo descargado: ${nombre}. Guárdalo fuera del celular.`);
        } catch (error) {
          console.error(error);
          aviso.textContent = "No se pudo crear el respaldo. Intenta de nuevo.";
          respaldar.disabled = false;
        }
      });

      return el(
        "section",
        { clase: "bloque-datos", atributos: { "aria-labelledby": "titulo-respaldo" } },
        el("h2", { texto: "Respaldo", atributos: { id: "titulo-respaldo" } }),
        el("p", {
          clase: "ultimo-respaldo",
          texto: configuracion.ultimoRespaldo
            ? frase(`Último respaldo: ${momento(configuracion.ultimoRespaldo)}`)
            : "Todavía no has hecho un respaldo.",
        }),
        el("p", {
          clase: "nota",
          texto: "Descarga un archivo con todos tus datos. Guárdalo fuera del celular, por ejemplo en Google Drive o en tu correo, para no perderlos si cambias o pierdes el celular.",
        }),
        respaldar,
        aviso,
      );
    }

    // --- Restaurar (criterios 2 y 3) ---

    function seccionRestaurar() {
      const campoArchivo = el("input", {
        clase: "campo-archivo",
        atributos: { id: "archivo-respaldo", type: "file", accept: ".json,application/json" },
      });
      const elegir = el("label", { clase: "boton boton-secundario", texto: "Elegir archivo de respaldo", atributos: { for: "archivo-respaldo" } });
      const zona = el("div", { clase: "restaurar-zona" });
      const bloque = el(
        "section",
        { clase: "bloque-datos", atributos: { "aria-labelledby": "titulo-restaurar" } },
        el("h2", { texto: "Restaurar", atributos: { id: "titulo-restaurar" } }),
        el("p", { clase: "nota", texto: "Reemplaza todos los datos de este celular por los de un respaldo. Antes de cambiar nada, te muestra qué trae el archivo." }),
        campoArchivo,
        elegir,
        zona,
      );

      campoArchivo.addEventListener("change", async () => {
        const archivo = campoArchivo.files?.[0];
        campoArchivo.value = ""; // Permite elegir el mismo archivo otra vez.
        if (!archivo) return;
        if (archivo.size > BYTES_MAXIMOS_DE_RESPALDO) {
          mostrarRechazo("El archivo es demasiado grande para ser un respaldo de Cuadre. Tus datos actuales no cambiaron.");
          return;
        }
        let texto;
        try {
          texto = await archivo.text();
        } catch {
          mostrarRechazo("No se pudo leer el archivo. Tus datos actuales no cambiaron.");
          return;
        }
        const resultado = validarRespaldo(texto);
        if (!resultado.valido) mostrarRechazo(resultado.error);
        else mostrarConfirmacion(resultado);
      });

      function mostrarRechazo(texto) {
        reemplazar(zona, el("p", { clase: "aviso", texto, atributos: { role: "alert" } }));
      }

      // Criterio 2: advierte que reemplazará los datos actuales y pide confirmación.
      function mostrarConfirmacion(respaldo) {
        const cancelar = el("button", { clase: "boton boton-secundario", texto: "Cancelar", atributos: { type: "button" } });
        const restaurar = el("button", { clase: "boton boton-peligro-lleno", texto: "Reemplazar mis datos", atributos: { type: "button" } });
        const aviso = el("p", { clase: "aviso", atributos: { role: "alert" } });

        cancelar.addEventListener("click", () => reemplazar(zona));
        restaurar.addEventListener("click", async () => {
          if (restaurar.disabled) return;
          restaurar.disabled = true;
          cancelar.disabled = true;
          try {
            await (await obtenerRepositorio()).restaurarDatos(respaldo.datos);
            await pintar();
            confirmar(frase(`Datos restaurados: ${resumenDeCantidades(respaldo.cantidades)} del respaldo del ${momento(respaldo.exportadoEn)}`));
            titulo.focus({ preventScroll: true });
          } catch (error) {
            console.error(error);
            aviso.textContent = "No se pudo restaurar. Tus datos actuales no cambiaron.";
            restaurar.disabled = false;
            cancelar.disabled = false;
          }
        });

        reemplazar(
          zona,
          el(
            "div",
            { clase: "confirmar-restaurar", atributos: { role: "group", "aria-label": "Confirmar la restauración" } },
            el("p", { clase: "confirmar-restaurar-titulo", texto: `Respaldo del ${momento(respaldo.exportadoEn)}` }),
            el("p", { texto: frase(`Trae ${resumenDeCantidades(respaldo.cantidades)}`) }),
            el("p", {
              clase: "aviso",
              texto: "Reemplazará todos los datos de este celular. Lo que no esté en el respaldo se perderá. Si quieres conservarlo, respalda primero.",
            }),
            aviso,
            el("div", { clase: "acciones" }, cancelar, restaurar),
          ),
        );
        restaurar.focus({ preventScroll: true });
        zona.scrollIntoView({ block: "nearest" });
      }

      return bloque;
    }

    pintar();
    return seccion;
  },
};
