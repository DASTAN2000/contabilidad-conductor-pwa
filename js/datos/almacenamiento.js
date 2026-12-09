// Almacenamiento persistente (ADR-002): se le pide al navegador que no borre
// los datos cuando le falte espacio. No está garantizado; el respaldo (HU-15)
// sigue siendo la protección principal (R-01).

/**
 * Pide almacenamiento persistente si el navegador lo permite.
 * @returns {Promise<boolean>} true si los datos quedaron protegidos.
 */
export async function solicitarAlmacenamientoPersistente() {
  const storage = globalThis.navigator?.storage;
  if (!storage?.persist) return false;
  try {
    if (await storage.persisted()) return true;
    return await storage.persist();
  } catch {
    return false;
  }
}
