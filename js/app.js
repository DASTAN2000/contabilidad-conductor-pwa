// Punto de entrada de Cuadre (ADR-001).
// Capas: js/dominio (reglas puras), js/datos (IndexedDB) y js/ui (pantallas).

import { iniciarEnrutador } from "./ui/enrutador.js";
import { solicitarAlmacenamientoPersistente } from "./datos/almacenamiento.js";
import { registrarServiceWorker } from "./ui/actualizacion.js";

// ADR-002: al iniciar se pide almacenamiento persistente. No bloquea la carga.
solicitarAlmacenamientoPersistente();

iniciarEnrutador({
  contenedor: document.getElementById("contenido"),
  navegacion: document.getElementById("navegacion-lista"),
});

// HU-17: funciona sin conexión y se actualiza sin perder datos (ADR-004).
registrarServiceWorker();
