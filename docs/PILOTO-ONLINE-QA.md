# Certificación del piloto de online

Usar solamente el servidor y el build local de la misma revisión. No se dirige tráfico de prueba a GitHub Pages ni Render.

## Qué cuenta cada suite

| Suite | Casos | Qué debe ocurrir |
|---|---:|---|
| Local 3v3 | 100 | Entrar a combate y ejecutar una jugada comprobada. 20 por escenario: tacto (asistencia/relevo), giro de pantalla y cruceta, mando, teclado, y atlas de Kennedy con fallos inducidos. No se espera el final de la ronda. |
| Online por WebSocket | 90 | Dos clientes contra el servidor Go: selección, inicio, movimiento y ataque confirmados, checkpoint y posiciones iguales al terminar por caída. 15 por escenario: directo, demoras fijas, jitter ordenado, reanudación, revancha o nueva selección. |
| Online por navegador | 10 | Dos contextos Chromium simulan Pixel 7, crean sala, combaten, confirman un toque, terminan por caída y acuerdan revancha o nueva selección. |
| Copia tras desconexión (opcional) | 2 | El invitado consigue un toque confirmado. Se cierra el contexto del anfitrión. El invitado espera Posiciones y debe copiar un resumen JSON que conserve confirmaciones y cuadros del duelo. |

Los 100 intentos online **incluyen** los 90 de WebSocket y 10 de navegador. La prueba de desconexión es adicional. Los perfiles de red son demoras de entrega ordenadas en aplicación, no pérdida TCP, ni una señal 4G real. Chromium con WebGL por software no mide FPS ni latencia de un teléfono físico. Las pruebas locales miden arranques jugados, no rondas completas.

## Ejecución

Requiere Go 1.26.8 para compilar, Node con npm, Chrome Headless Shell o Chromium y el módulo de Node `playwright-core`. Compilar con base `/`. El procedimiento normal es `bash scripts/build.sh`. Si el entorno no permite al binario `tsx` crear su socket IPC, después de instalar dependencias en raíz y frontend puede generarse sin ese proceso con `node --import tsx scripts/gen-sim-data.ts`; se siguen compilando Go, Wasm y frontend igual que en `scripts/build.sh`.

```bash
PB_CHROME=/ruta/a/chromium \
PB_PLAYWRIGHT=/ruta/a/node_modules/playwright-core \
PB_CERT_REPORT_DIR=/tmp/pb-candidato-01 \
PB_CERT_DISCONNECT_COPY=1 bash scripts/certify-pilot.sh
```

No actives `PB_CERT_DISCONNECT_COPY` en versiones anteriores sin el resumen de Posiciones. El script crea su propio proceso Go para servir el build, elige un puerto de loopback, espera a que responda `/health` y lo apaga al finalizar. El test de protocolo inicia su propio proceso Go. El número de workers local (por defecto 4) y de sockets (6) debe ser el mismo para comparar dos corridas; se pueden cambiar con `PB_CERT_LOCAL_WORKERS` y `PB_CERT_SOCKET_WORKERS`.

## Cómo leer los resultados

- `summary.json` exige el número exacto de casos terminados, identificadores distintos y código de salida correcto. Falla si un proceso no pudo empezar o se quedó a medias, aunque todas las filas existentes hayan pasado.
- `local.json`, `socket.json`, `browser.json` y, cuando se pide, `disconnect.json` contienen el detalle. Los `.log` permiten distinguir la etapa donde falló el test de la causa del problema. Se registra la revisión y los estados de salida por separado.
- p50/p95 por rango más cercano. Para socket, ping significa RTT por WebSocket bajo el perfil de aplicación simulado. Para navegador, las cifras con `SessionP50` resumen **medianas por sesión**, no la distribución de todas las muestras internas de todas las sesiones.
- Diferencias de software/hardware, carga del host y perfiles pueden alterar p95. No combinar tiempos de protocolo y de navegador en un solo «ping», ni comparar con una lectura puntual de datos móviles. Para verificar impacto en Android: mismo modelo, misma vista, mismos toques y misma región del servidor, alternando Wi‑Fi/datos.
