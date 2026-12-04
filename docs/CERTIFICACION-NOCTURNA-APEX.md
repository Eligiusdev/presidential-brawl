# Certificación nocturna de Apex Edition · 4 dic 2026 UTC

Candidato probado: `f1243051c84650b12cb55b8088a2de64ab073ae2`. En esta
corrida no se cambiaron ni se usaron Pages o Render para generar carga.
Los dos clientes de navegador tenían perfil Pixel 7 en Chromium 158,
no eran teléfonos. Go 1.26.8; compilación web para localhost; dos
trabajadores locales y seis de WebSocket; ver
[`certify-pilot.sh`](../scripts/certify-pilot.sh).

| Ensayo | Resultado | Evidencia |
| --- | --- | --- |
| Local 3v3: arranque y escenarios | **99/100** | Tacto 19/20; rotación y edición de cruceta, mando, teclado y contingencias de atlas, 20/20 cada uno. No son 100 rondas acabadas. |
| Online de dos jugadores | **100/100** | 90 con dos clientes WebSocket y 10 con dos Chromium; incluye espera artificial, variación de demoras, reanudación, revancha/selección. No mide dos teléfonos ni un duelo 3v3 online. |
| Cierre de navegador rival y copia de resumen | **2/2** | Se conservaron muestras; cierre a Posiciones: aproximadamente 24,4 y 25,2 s. El servidor conserva el puesto 20 s desde que detecta la desconexión; las cifras incluyen detección, gracia y transición. |
| Excepciones JavaScript capturadas | **0** | En los cuatro lotes. Esto no implica que se completaran todos los escenarios. |

### Medidas p50 / p95

- Online navegador, una muestra de toque por duelo (10): **20,2 / 38,3 ms**
  hasta confirmación del servidor y **33,9 / 47,4 ms** hasta la primera
  animación dibujada. Ping WebSocket local **0,6 / 4,1 ms** (percentiles
  de las medianas de las sesiones). No comparar con redes celulares.
- Online WebSocket: movimiento confirmado por ambos clientes
  **31,91 / 134,18 ms** (90, perfiles mezclados). RTT (15 por perfil):
  bucle directo **0,19 / 2,29 ms**, demora inyectada **60,28 / 67,69 ms**,
  variación inyectada **112,68 / 134,12 ms**. Reentrada en un puesto
  tras corte **32,14 / 32,95 ms** (15; no incluye tiempo en que el
  jugador decide volver ni detección de corte no limpio).
- Local: inicio **1.073 / 1.791 ms** (99) e intervalo entre cuadros
  **16,7 / 83,2 ms** (1.485 muestras de rAF). El arranque y cuadros se
  midieron con render por software y dos navegadores concurrentes;
  no extrapolar a FPS físicos.

### Falla que retuvo la publicación

Caso #66, variante 13, botón A2 (Aquiles): el ejecutor intentó un toque
rápido, pero Chromium entregó la liberación **unos 448 ms** después de la
presión. El gesto se clasificó como **relevo** (desde 300 ms) y el
cuadro mostró el relevo. La aserción de asistencia agotó sus 6 s.
No hay evidencia de que se haya perdido la entrada ni de que este sea
el fallo observado por el usuario en datos móviles. Conservar el fallo
del lote original: aislado y con un solo trabajador pasó **5/5**, sin
cambiar el juego. Instrumentar
duración del puntero y tiempos de entrega del navegador, y probar
toque corto durante un cuadro caro en Android físico antes de decidir
si conviene separar los botones o cambiar la clasificación del gesto.

## Aviso de reconexión

La [rama de aviso](https://github.com/Eligiusdev/presidential-brawl/tree/mejora/aviso-reconexion)
(`15abfe4`) informa durante el combate cuando el servidor detecta que el
rival se desconectó o cuando el cliente está recuperando su conexión. No
captura toques ni cambia la ventana de reconexión, las reglas o el protocolo.

- **2/2 cierres controlados:** aviso a 1,81 y 3,45 s desde el inicio del
  cierre del navegador rival; Posiciones a 25,87 y 25,49 s. El aviso se
  retiró al terminar el duelo y el resumen pudo copiarse.
- **1/1 corte recuperable:** ambos avisos se retiraron al reanudar sin salir
  de la arena. El build y la validación TypeScript pasaron.

Son ensayos locales de navegador, no mediciones en red celular. El aviso
no demuestra la causa de los tirones. Una segunda corrida completa en esta
rama se interrumpió por reinicio del entorno; no cuenta como aprobada.

## Otras entregas y decisión

- [Fuentes autoalojadas](https://github.com/Eligiusdev/presidential-brawl/tree/experiment/fuentes-locales)
  en `de2e12755b1df0c986e3d682d0c284f4e0f8ca1f`. Mismas familias,
  pesos y coberturas (archivos exactos, con OFL). Prueba corta de
  Chromium en ruta de Pages: cero peticiones externas de fuentes,
  10 estilos en español tras recargar offline y tres muestras no
  latinas online. Verificador de PWA: 56 entradas, 4/4 pruebas.
  Aumento del CSS principal: 1.294 B gzip. No se aplicó a Pages, ni
  está incluida en los resultados de los 200 duelos de arriba.
- [Hoja de privacidad](PRIVACIDAD-VERIFICACION-PLAY.md): apodos visibles
  a participantes, identificador estable y baneos de proceso sin
  caducidad explícita. Verificar registros y retención de infraestructura;
  decidir entre alias controlados/moderación para Play.
- Pages conservó la revisión pública `28e2230` en su manifiesto y el
  punto de salud de Render respondió 200; el enlace raíz de asociación
  Android todavía respondió 404. Eso no prueba estabilidad en
  datos móviles. No se hizo un despliegue ni se envió nada a Play.
- Siguiente puerta: repetir fallo táctil con dos Android físicos y
  medir por separado Wi‑Fi/datos, respuesta local, confirmación y RTT;
  validar launcher real y asociación `assetlinks.json` con firma Play.
  Mantener Go/Wasm/Pixi. No cambiar motor para tratar un problema de
  red que todavía no está aislado.
