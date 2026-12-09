// Pantallas de Cuadre. Las que todavía son provisionales se reemplazan por
// su pantalla real, en su propio archivo dentro de js/ui/.

import { pantallaInicio } from "./inicio.js";

/**
 * Crea una pantalla provisional con título y una nota.
 * @param {string} titulo
 * @param {string} nota
 */
function pantallaProvisional(titulo, nota) {
  return {
    crear() {
      const seccion = document.createElement("section");
      const h1 = document.createElement("h1");
      h1.textContent = titulo;
      const p = document.createElement("p");
      p.className = "nota";
      p.textContent = nota;
      seccion.append(h1, p);
      return seccion;
    },
  };
}

export const pantallas = Object.freeze({
  inicio: pantallaInicio,
  turno: pantallaProvisional("Turno", "Aquí se verán las carreras del turno abierto y se cerrará el turno."),
  gastos: pantallaProvisional("Gastos", "Aquí se registrarán los gastos y se verá el fondo del carro."),
  turnos: pantallaProvisional("Turnos", "Aquí se verán los turnos cerrados para corregirlos o eliminarlos."),
  datos: pantallaProvisional("Datos", "Aquí se hará el respaldo y la restauración de los datos."),
});

export const pantallaNoEncontrada = {
  crear() {
    const seccion = document.createElement("section");
    const h1 = document.createElement("h1");
    h1.textContent = "Pantalla no encontrada";
    const p = document.createElement("p");
    p.className = "nota";
    const enlace = document.createElement("a");
    enlace.href = "#/";
    enlace.textContent = "Volver al inicio";
    p.append(enlace);
    seccion.append(h1, p);
    return seccion;
  },
};
