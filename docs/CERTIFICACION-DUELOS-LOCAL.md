# Certificación de duelos locales · PBrawl Apex Edition

3 de diciembre de 2026. 100 inicios de partida 3v3 reales y verificación de la jugada de cada escenario; no se dejaron correr los 180 segundos completos de cada ronda. Chromium en emulación de Pixel 7, WebGL por software, cuatro contextos al mismo tiempo, build de producción servido localmente. No se interpreta como el rendimiento de un Android físico.

## Lote final (con la lectura del mando desacoplada del dibujo)

| Escenario | Pruebas | Pasaron | Fallaron | Arranque p50 / p95, ms | Intervalo entre cuadros p50 / p95, ms |
|---|---:|---:|---:|---:|---:|
| Asistencia y relevo táctil | 20 | 20 | 0 | 3252 / 5007 | 16,7 / 116,7 |
| Cruceta, pausa y giro durante pulsación | 20 | 20 | 0 | 2929 / 4762 | 66,7 / 249,9 |
| Dos mandos, asistencia del J2 y pausa | 20 | 20 | 0 | 4022 / 5431 | 66,6 / 283,3 |
| Teclado personalizado después de pausa | 20 | 20 | 0 | 4154 / 5212 | 66,6 / 300 |
| Kennedy: arte normal, reintento, error persistente e imagen corrupta | 20 | 20 | 0 | 3453 / 4658 | 50 / 266,7 |
| **Total** | 100 | 100 | 0 | 3699 / 5212 | 50,1 / 266,7 |

- **Arranque:** «Empezar duelo» a lienzo visible. **Cuadros:** hasta 15 intervalos por ejecución aprobada, 1500 muestras en total, medidos con `requestAnimationFrame`. Excepciones JS no controladas: 0.
- **Fallos** (punto exacto del test, no todos son errores comprobados del juego):
  - Ningún fallo observado.

## Entrada, simulación y primer cuadro

Se correlacionaron 60 gestos aceptados con una presentación observada en el lote final. p50 / p95: **entrada → simulación 96,2 / 792,3 ms**, **simulación → primer cuadro enviado 4,5 / 11,3 ms**, **total 99,1 / 800,2 ms**. El reloj de entrada de la traza comienza cuando el juego reconoce el gesto (al soltar para asistir; al cumplir el umbral para relevar), no al tocar la pantalla. No mide latencia de pantalla física.

El arranque marca Wasm, importación del renderizador, inicialización WebGL, decodificación de la arena y peleadores, preparación y subida de texturas, y primer render. Estas fases se solapan y sus tiempos no se suman.
- `renderer-module`: p50 / p95 72,9 / 126,2 ms (n=100).
- `wasm-ready`: p50 / p95 113,9 / 234,9 ms (n=100).
- `webgl-init`: p50 / p95 1181,2 / 2445,6 ms (n=100).
- `arena-decode`: p50 / p95 2323,5 / 3897,7 ms (n=100).
- `fighters-decode`: p50 / p95 2362 / 3940,8 ms (n=100).
- `fighters-prepare`: p50 / p95 6,9 / 314,4 ms (n=100).
- `gpu-upload`: p50 / p95 196,6 / 1088,3 ms (n=100).
- `first-render`: p50 / p95 3280,1 / 5045,5 ms (n=100).
Cambios de nivel de partículas observados (separación de muestreo de efectos): 2: 8.

## Fallo reproducido del segundo mando

En el lote diagnóstico previo, 88/100 ejecuciones completas pasaron. La traza permitió separar el pulso no observado (no aparece «input») de un problema posterior del juego. En una prueba aislada se retrasaron los cuadros 260 ms y se pulsó el segundo mando 100 ms: **0/3 antes y 5/5 después**. La nueva lectura ligera fuera del bucle de dibujo puede recoger la entrada aunque WebGL se retrase. No garantiza ver un pulso si el hilo principal completo está bloqueado.

El juego inicia la descarga de los atlas y de la arena mientras abre WebGL; cuando cae la fluidez, reduce solo partículas cosméticas, sin alterar los personajes, el HUD ni la simulación.

## Repetición

Servir el build del juego y Wasm en la URL de prueba, instalar `playwright-core` en el entorno de pruebas y ejecutar:

```bash
PB_CHROME=/ruta/chromium PB_PLAYWRIGHT=/ruta/node_modules/playwright-core PB_URL=http://127.0.0.1:8311/presidential-brawl/ PB_WORKERS=4 PB_RUNS_PER_CASE=20 PB_REPORT=/tmp/pb-tag-local.json node scripts/stress-tag-browser.cjs
```

Para aislar el caso del mando: `PB_SCENARIOS=gamepad PB_PAD_STALL_MS=260 PB_WORKERS=1 PB_RUNS_PER_CASE=5`. La traza está disponible con `?perf=1&perfDetail=1` llamando `pbTagDiagnostics()` desde la consola durante un duelo. El detalle por intento está en [resultados](resultados/certificacion-local-2026-12-03.json).
