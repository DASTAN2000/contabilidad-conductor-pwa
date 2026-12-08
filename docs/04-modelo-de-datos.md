# 04 — Modelo de datos

| Campo | Valor |
|---|---|
| Proyecto | Cuadre: app de contabilidad para conductor de plataformas de transporte |
| Versión | 0.2 |
| Fecha | 2026-12-08 |
| Autor | Sergio Alexander Sepúlveda Alvarado |
| Estado | Aprobada |
| Documentos base | [02](02-glosario-y-reglas-de-negocio.md) v0.4 · [03](03-historias-de-usuario.md) v0.3 · [06](06-decisiones-de-arquitectura.md) v0.2 |

## Historial de versiones

| Versión | Fecha | Cambios |
|---|---|---|
| 0.1 | 2026-12-03 | Primer borrador: esquema versión 1 |
| 0.2 | 2026-12-08 | Nombre técnico `cuadre` para la base de datos y el formato del respaldo. Aprobación del desarrollador |

---

## 1. Principios

1. **Se guardan hechos, no resultados.** Se guarda lo que el conductor registra (carreras, gastos, apartados, conciliaciones, cortes). Los resultados (km recorrido, comisiones, saldos, utilidad, sobres, fondo del carro) se calculan en `js/dominio` cada vez que se necesitan. Así, editar o eliminar un registro recalcula todo sin inconsistencias (RN-29).
2. **Excepción: el porcentaje de comisión se congela** en cada carrera al registrarla, para que cambiar la configuración no reescriba el pasado (HU-16, criterio 3).
3. **Dinero en enteros COP.** Nunca decimales (ADR-002).
4. **Fechas:** los instantes se guardan en ISO 8601 UTC. La *fecha de negocio* (`AAAA-MM-DD`) se calcula en la zona horaria de Colombia y se guarda para poder filtrar por día, semana y mes sin recalcular zonas horarias (RN-03).
5. **Preparado para la fase 2:** todo registro tiene `id` (`crypto.randomUUID()`) y `usuarioId` (en la v1 siempre `"local"`).

Volumen estimado: 20 carreras por turno, unos 300 turnos al año, es decir, alrededor de 6.000 carreras anuales. IndexedDB lo maneja sin problema y no se necesita guardar totales precalculados.

## 2. Campos comunes

Todos los almacenes, excepto `configuracion`, tienen:

| Campo | Tipo | Regla |
|---|---|---|
| `id` | texto (UUID) | Clave primaria |
| `usuarioId` | texto | `"local"` en la v1 |
| `creadoEn` | texto ISO 8601 | Al crear (RN-31) |
| `modificadoEn` | texto ISO 8601 | Al crear y en cada edición (RN-31) |

## 3. Almacenes (esquema versión 1)

### 3.1 `turnos`

| Campo | Tipo | Obligatorio | Regla |
|---|---|---|---|
| `estado` | `"abierto"` \| `"cerrado"` | Sí | Solo un turno abierto a la vez (RN-05) |
| `inicio` | ISO 8601 | Sí | Editable (HU-01, criterio 5) |
| `fin` | ISO 8601 | Al cerrar | Posterior a `inicio` (RN-01) |
| `fechaNegocio` | `AAAA-MM-DD` | Sí | Fecha de `inicio` en Colombia (RN-03) |
| `kmInicial` | entero ≥ 0 | Sí | Sugerido con el `kmFinal` del turno anterior (RN-04) |
| `kmFinal` | entero | Al cerrar | ≥ `kmInicial` (RN-01) |
| `kmFueraDeTurno` | entero ≥ 0 | Sí | `kmInicial` − `kmFinal` del turno anterior, o 0 (RN-04) |

Índices: `estado`, `fechaNegocio`.

### 3.2 `carreras`

| Campo | Tipo | Obligatorio | Regla |
|---|---|---|---|
| `turnoId` | UUID | Sí | Turno al que pertenece (RN-05) |
| `fechaNegocio` | `AAAA-MM-DD` | Sí | Copia la del turno |
| `registradaEn` | ISO 8601 | Sí | Momento del registro |
| `plataforma` | `"uber"` \| `"didi"` | Sí | RN-06 |
| `medioDePago` | `"tarjeta"` \| `"efectivo"` \| `"nequi"` | Sí | RN-06 |
| `montoAnotado` | entero > 0 | Sí | RN-06, RN-08 |
| `porcentajeComision` | entero 0–100 | Sí | Copia de la configuración al registrar (principio 2) |

Índices: `turnoId`, `fechaNegocio`, `[plataforma, registradaEn]`.

### 3.3 `gastos`

| Campo | Tipo | Obligatorio | Regla |
|---|---|---|---|
| `turnoId` | UUID o `null` | No | Asociación opcional (RN-18) |
| `fechaNegocio` | `AAAA-MM-DD` | Sí | Editable |
| `categoria` | `"gasolina"` \| `"parqueadero"` \| `"lavado"` \| `"mantenimiento"` | Sí | El tipo (operativo o de fondo) se deriva de la categoría (RN-19); no se guarda |
| `monto` | entero > 0 | Sí | RN-18 |
| `nota` | texto ≤ 100 caracteres | No | Por ejemplo, "cambio de aceite" |

Índices: `fechaNegocio`, `turnoId`.

### 3.4 `apartados`

| Campo | Tipo | Obligatorio | Regla |
|---|---|---|---|
| `turnoId` | UUID | Sí | Se registran al cerrar el turno (RN-20) |
| `fechaNegocio` | `AAAA-MM-DD` | Sí | Copia la del turno |
| `categoria` | `"mantenimiento"` \| `"parqueadero"` | Sí | RN-20 |
| `monto` | entero ≥ 0 | Sí | Puede ser 0 (RN-20) |

Índices: `turnoId`, `fechaNegocio`.

### 3.5 `conciliaciones`

Inmutables: no se editan ni se eliminan (RN-30).

| Campo | Tipo | Obligatorio | Regla |
|---|---|---|---|
| `plataforma` | `"uber"` \| `"didi"` | Sí | |
| `fechaHora` | ISO 8601 | Sí | RN-14 |
| `saldoReal` | entero (puede ser negativo) | Sí | El que muestra la plataforma |
| `saldoEstimado` | entero | Sí | Calculado en ese momento; se guarda como evidencia (RN-14) |
| `diferencia` | entero | Sí | `saldoReal − saldoEstimado` (RN-14) |

Índice: `[plataforma, fechaHora]`.

### 3.6 `cortes`

| Campo | Tipo | Obligatorio | Regla |
|---|---|---|---|
| `plataforma` | `"uber"` \| `"didi"` | Sí | |
| `fechaHora` | ISO 8601 | Sí | |
| `tipo` | `"deposito"` \| `"consignacion"` | Sí | RN-16 |
| `monto` | entero > 0 | Sí | RN-16 |

Índice: `[plataforma, fechaHora]`.

### 3.7 `configuracion`

Un solo registro con clave `"configuracion"`.

| Campo | Tipo | Valor por defecto | Regla |
|---|---|---|---|
| `porcentajeComision` | `{ uber, didi }` enteros 0–100 | `{ uber: 20, didi: 20 }` | RN-10 |
| `diaCorte` | `{ uber, didi }` enteros 0–6 (0 = domingo) | `{ uber: 2, didi: 2 }` (martes) | RN-17 |
| `inicioSemana` | entero 0–6 | `1` (lunes) | RN-24 |
| `limiteVerificacion` | entero > 0 | `200000` | RN-09 |
| `ultimoRespaldo` | ISO 8601 o `null` | `null` | HU-15, criterio 4 |
| `ultimaSeleccion` | `{ plataforma, medioDePago }` | `{ "uber", "tarjeta" }` | RN-07 |
| `ultimosApartados` | `{ mantenimiento, parqueadero }` | `{ 0, 0 }` | RN-20 |

## 4. Relaciones y eliminación

```
turnos 1 ──< carreras
turnos 1 ──< apartados
turnos 1 ──< gastos (opcional)
conciliaciones y cortes: independientes, por plataforma
```

Al eliminar un turno (HU-03), en una sola transacción:
- se eliminan sus carreras y sus apartados;
- sus gastos **no** se eliminan: quedan sin turno (`turnoId = null`), porque son dinero que sí se gastó.

## 5. Valores derivados (no se guardan)

| Valor | Regla | Se calcula a partir de |
|---|---|---|
| Km recorrido | RN-02 | `turnos` |
| Comisión estimada | RN-11 | `carreras` |
| Total trabajado, ingreso neto | Glosario | `carreras` |
| Saldo estimado | RN-12, RN-13 | `carreras`, `conciliaciones`, `cortes` |
| Utilidad e indicadores | RN-22, RN-23 | `carreras`, `gastos`, `apartados`, `turnos` |
| Sobres y sobrante | RN-25 a RN-27 | `carreras`, `gastos`, `apartados` |
| Fondo del carro | RN-21 | `apartados`, `gastos` |

## 6. Respaldo y restauración

El archivo de respaldo (HU-15) es un JSON con esta forma:

```json
{
  "formato": "cuadre",
  "versionEsquema": 1,
  "exportadoEn": "2026-12-03T22:00:00.000Z",
  "datos": {
    "configuracion": {},
    "turnos": [],
    "carreras": [],
    "gastos": [],
    "apartados": [],
    "conciliaciones": [],
    "cortes": []
  }
}
```

Al restaurar, el archivo se valida **completo** antes de tocar los datos actuales (ADR-005): formato, versión, tipos y reglas de cada campo de las secciones 2 y 3, y que cada `turnoId` exista. Si algo falla, se rechaza todo y los datos actuales no cambian. Si es válido, se reemplazan todos los almacenes en una sola transacción.

## 7. Versiones del esquema

- La base de datos se llama `cuadre` y empieza en la versión 1.
- Cada cambio de esquema sube la versión y agrega una migración en el evento `upgradeneeded` (ADR-002), sin perder datos.
- Un respaldo de una versión anterior se migra al restaurarlo; uno de una versión posterior se rechaza.

## 8. Aprobación

| Rol | Nombre | Fecha | Medio |
|---|---|---|---|
| Desarrollador | Sergio Alexander Sepúlveda Alvarado | 2026-12-08 | Revisión del documento |
