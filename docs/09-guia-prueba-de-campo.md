# 09 — Guía de la prueba de campo del incremento 1

| Campo | Valor |
|---|---|
| Proyecto | Cuadre: app de contabilidad para conductor de plataformas de transporte |
| Versión | 0.1 |
| Fecha | 2026-12-13 |
| Autor | Sergio Alexander Sepúlveda Alvarado |
| Estado | Borrador |
| Documentos base | [01](01-vision-y-alcance.md) v0.4 · [02](02-glosario-y-reglas-de-negocio.md) v0.5 · [03](03-historias-de-usuario.md) v0.5 |

## Historial de versiones

| Versión | Fecha | Cambios |
|---|---|---|
| 0.1 | 2026-12-13 | Guía mínima antes de empezar la prueba. Los resultados se agregan al terminar |

---

## 1. Objetivo

Comprobar que Cuadre sirve en el trabajo real del conductor durante 2 semanas, antes de construir el incremento 2. Se evalúan:

- OBJ-01 y OBJ-02 (documento 01): registrar una carrera en 10 s y cerrar un turno en 30 s;
- OBJ-04: saldo estimado por plataforma cercano al real;
- los supuestos S-03 a S-05 (documento 02), que se validan en esta prueba (R-06).

OBJ-05 (dejar el cuaderno) no se evalúa: exige 4 semanas de uso, y en esta prueba el cuaderno se lleva en paralelo a propósito.

## 2. Fechas

- **Inicio:** lunes 14 de diciembre de 2026. Así la primera semana de Cuadre coincide con la semana de la plataforma, de lunes a domingo (S-06). El domingo 13 el conductor sigue solo con el cuaderno.
- **Fin del uso:** domingo 27 de diciembre.
- **Revisiones:** los martes 22 y 29 de diciembre, después del corte. El martes 29 queda fuera de las 2 semanas, pero es el día en que la plataforma liquida la segunda semana.
- **Diciembre puede ser un mes atípico:** hay festivos, Navidad y más demanda. La cantidad de carreras, los horarios y los gastos pueden no parecerse a los de un mes normal. Los resultados se leen con eso en cuenta.

## 3. Instalación

El conductor instala Cuadre solo, con instrucciones que Sergio le envía por mensaje. Si se enreda, llama a Sergio.

Texto para enviarle el domingo 13:

> Hola, tío. Ya terminé el programa para llevar las cuentas de Uber y Didi. Se llama Cuadre.
>
> Para instalarlo:
> 1. Actualice Chrome desde la Play Store.
> 2. Abra este enlace en Chrome: https://dastan2000.github.io/contabilidad-conductor-pwa/
> 3. Toque los tres puntos de arriba a la derecha, luego "Instalar y crear acceso directo" y luego "Instalar". Le queda el ícono en la pantalla y funciona sin internet.
>
> Empiece a usarlo mañana lunes 14. Hoy siga solo con el cuaderno.
>
> Cómo se usa:
> - Al salir a trabajar: "Iniciar turno" con el kilometraje.
> - Por cada carrera: "Registrar carrera", escriba el monto y elija Uber o Didi y tarjeta, efectivo o Nequi. Si se equivoca, toque "Deshacer".
> - Al terminar: "Cerrar turno" con el km final, la gasolina y lo que aparta para mantenimiento y parqueadero.
> - Cuando pague parqueadero, lavado o mantenimiento: regístrelo en "Gastos".
> - Si sale "Hay una versión nueva de Cuadre", toque el botón para cargarla. Sus datos no cambian.
>
> Importante: los saldos de Uber y Didi empiezan en cero, así que solo cuentan lo que registre desde el lunes.
>
> Le pido esto durante las dos semanas:
> 1. Siga anotando en el cuaderno como siempre, para comparar.
> 2. Cada domingo, después de cerrar el último turno: anote en el cuaderno el saldo de Uber y el de Didi que muestra Cuadre en Inicio. Luego, en "Datos", toque "Respaldar" y guarde el archivo en su Drive. Esos datos son solo suyos.
> 3. Cada martes, después del corte: reste el saldo de ese domingo menos el del domingo anterior (la primera semana es el mismo número) y compárelo con lo que le liquidó cada plataforma. Dígame si cuadró o no y por cuánto se diferenció, con Uber, con Didi y con la utilidad del cuaderno.
>
> Si algo no funciona, mándeme una captura de pantalla normal por WhatsApp. Y si se enreda instalándolo, me llama y lo hacemos en un momento.

## 4. Qué se mide

### 4.1 Saldo estimado contra el saldo real (OBJ-04)

En el incremento 1 el saldo estimado de Cuadre empieza en $ 0 y suma todas las carreras desde el primer día. No vuelve a cero en el corte, porque registrar depósitos, consignaciones y conciliaciones llega en el incremento 2. Por eso, desde la segunda semana, el saldo que muestra Cuadre ya no se puede comparar directamente con el de la plataforma.

Para que la comparación sirva sin cambiar el código:

1. Cada domingo en la noche, al hacer el respaldo, el conductor anota en el cuaderno el saldo estimado de Uber y el de Didi que muestra Cuadre en Inicio.
2. El saldo de la semana es la diferencia entre ese domingo y el anterior. Para la primera semana se resta $ 0.
3. El martes, después del corte, lo compara con lo que la plataforma liquidó por esa semana: el depósito que le hizo o la consignación que le cobró.

Una vez por semana, después del corte del martes, el conductor le dice a Sergio:

- **Saldo de Uber:** "cuadró" o "no cuadró, por tanto".
- **Saldo de Didi:** "cuadró" o "no cuadró, por tanto".
- **Utilidad de cada turno** (pantalla Turnos) contra la del cuaderno: "cuadró" o "no cuadró, por tanto".

La comisión es variable, entre 15 % y 20 %, así que el saldo estimado nunca va a coincidir al peso. Lo que se busca es saber si la diferencia es pequeña y si se explica por la comisión.

### 4.2 Tiempo de registro y de cierre (OBJ-01 y OBJ-02)

En cada revisión se le pregunta al conductor cómo le fue al registrar las carreras y al cerrar el turno: si alcanza a registrar entre carrera y carrera, y si el cierre le toma más o menos de medio minuto.

En el documento 01, OBJ-01 y OBJ-02 se miden cronometrando. Esta prueba solo toma la percepción del conductor. Si dice que le toma más de lo esperado, se cronometra en una sesión aparte.

### 4.3 Supuestos S-03 a S-05

En la primera revisión se le pregunta una vez:

- si Uber y Didi le muestran el saldo acumulado en cualquier momento (S-03);
- si en un viaje en efectivo el valor principal de la lista es su ganancia neta (S-04);
- si Didi muestra lo mismo que Uber (S-05);
- "¿A qué hora cierra la semana Uber y a qué hora Didi?" (sección 5).

## 5. Limitaciones conocidas

- Los saldos de Uber y Didi y el fondo del carro empiezan en $ 0, porque la conciliación llega en el incremento 2. Lo que la plataforma ya le debía o lo que el conductor ya tenía apartado antes de la prueba no aparece en Cuadre.
- El saldo estimado no vuelve a cero en el corte (sección 4.1).
- Las carreras después de la medianoche del domingo probablemente la plataforma las cuenta en la semana siguiente, mientras Cuadre las deja en el turno del domingo. Además, no está confirmada la hora en que cada plataforma cierra la semana. Eso puede explicar un "no cuadró" (sección 4.3).
- La vibración al guardar una carrera no se pudo verificar en el celular de prueba. Si no vibra, no es un error que se deba reportar.

## 6. Errores

- El conductor los reporta a Sergio por WhatsApp, con una captura de pantalla normal (no la captura larga) y lo que estaba haciendo.
- Durante la prueba solo se escribe código para corregir errores que Sergio reporte (CLAUDE.md).
- Cada corrección se publica en su propio PR y sube `VERSION` en `sw.js`. Sin ese cambio, el celular sigue con la versión anterior.
- Cada error y su corrección se anotan en la sección 8.

## 7. Privacidad

- El respaldo se hace cada domingo, desde la pantalla Datos, y se guarda en el Google Drive del conductor. No se le envía a Sergio.
- Las capturas de los errores tienen datos reales: se usan solo para entender el error y no se suben al repositorio. Para reproducir un error se usan datos ficticios.
- Ningún dato real (montos, capturas, nombres, fotos del cuaderno) va al repositorio, tampoco en los resultados de la sección 8: ahí solo se anota si cuadró y el tamaño de la diferencia.

## 8. Resultados

Se completa al terminar la prueba.

| Revisión | Saldo de Uber | Saldo de Didi | Utilidad | Tiempos | Notas |
|---|---|---|---|---|---|
| Martes 22 de diciembre | | | | | |
| Martes 29 de diciembre | | | | | |

**Errores reportados:**

| Fecha | Error | Corrección (PR) |
|---|---|---|

**Conclusión:** pendiente.

## 9. Aprobación

| Rol | Nombre | Fecha | Medio |
|---|---|---|---|
| Desarrollador | | | |
