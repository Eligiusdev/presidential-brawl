# Duelos online: batería de 100 intentos

- **Socket real contra Go:** 90/90; 15 por uno de los seis escenarios de abajo.
- **Navegador de punta a punta:** 10/10, dos contextos Chromium con emulación Pixel 7; cinco revancha y cinco volver a selección.

Pruebas contra el servidor Go del proyecto en loopback, sin consultar ni cargar Render. El cliente de navegador fue el build candidato de producción, con el base path de Pages. El backend no cambió respecto al punto de partida de esta rama. No se midieron un teléfono físico, Wi‑Fi/datos, la latencia de Render, WebSocket sobre WAN ni pérdidas reales de paquetes. La demora de la prueba de protocolo se aplica a la entrega de mensajes de aplicación de forma ordenada, sin simular pérdida TCP.

## 90 duelos a nivel WebSocket

Cada intento crea una sala privada nueva, conecta dos clientes reales, selecciona combatientes, marca ambos listos, arranca con una vida y comprueba en ambos snapshots la confirmación de movimiento y ataque binarios. Pedimos un checkpoint, verificamos el flujo de entradas confirmadas y dejamos terminar el duelo por caída. Los dos clientes deben ver los mismos puestos; quién gana no es una condición del test.

| Escenario | Pasaron | Inicio p50 / p95 (ms) | Ping p50 / p95 (ms) | Movimiento confirmado a ambos p50 / p95 (ms) |
|---|---:|---:|---:|---:|
| Directo (loopback) | 15/15 | 36,8 / 48,6 (n=15) | 0,4 / 7,6 (n=15) | 31,2 / 37,8 (n=15) |
| Demora fija de 30 ms por sentido | 15/15 | 99,8 / 104,8 (n=15) | 61,2 / 74,0 (n=15) | 67,5 / 91,9 (n=15) |
| Demora de 40–70 ms por sentido | 15/15 | 160,3 / 213,8 (n=15) | 111,9 / 128,5 (n=15) | 120,1 / 150,9 (n=15) |
| Desconexión y reanudación | 15/15 | 38,9 / 88,4 (n=15) | 0,4 / 23,6 (n=15) | 31,0 / 35,8 (n=15) |
| Revancha por acuerdo | 15/15 | 38,2 / 54,5 (n=15) | 0,7 / 5,0 (n=15) | 31,0 / 32,4 (n=15) |
| Volver a la selección por acuerdo | 15/15 | 37,4 / 45,0 (n=15) | 0,3 / 7,6 (n=15) | 31,4 / 36,5 (n=15) |

Todos los percentiles son por rango más cercano. Una confirmación de movimiento empieza al emitir el input y termina cuando ambos clientes verifican el ACK y un cambio congruente de posición/velocidad. Inicio se mide desde la orden de arranque hasta el primer snapshot de ambos clientes.

- Ataque visible a ambos, p50/p95: **32,4 / 138,7 (n=90) ms**.
- Primera respuesta de checkpoint: **1,2 / 118,8 (n=90) ms**. Confirmación enviada por el canal continuo: **31,7 / 147,7 (n=90) ms**.
- Reconectar, recuperar el asiento y volver a confirmar movimiento: **32,5 / 46,3 (n=15) ms**. Revancha acordada: **0,7 / 3,5 (n=15) ms**. Nueva selección acordada: **1,6 / 7,5 (n=15) ms**.

## 10 duelos en dos navegadores

Dos contextos separados abren la interfaz, crean/entran con código, eligen luchadores y comienzan. El invitado toca el botón de ataque y comprobamos la confirmación que registra el propio cliente. El anfitrión camina fuera del mapa para terminar normalmente; se verifican posiciones iguales y la decisión posterior en las dos pantallas.

- Sala y unión desde los botones de la interfaz p50/p95: **845,5 / 3258,1 (n=10) ms**. De «¡Pelear!» al canvas visible en ambos: **121,4 / 200,0 (n=10) ms**.
- Toque a confirmación del servidor: **27,9 / 49,8 (n=10) ms**. Toque a primera animación observada por el cliente: **51,8 / 83,0 (n=10) ms**.
- Intervalo de render: mediana de las medianas de cada sesión **16,7 ms**. Los cuadros individuales no se exportan; los p95 de cada sesión están en JSON.
- Excepciones JS registradas durante los 10 intentos: **0**.

El navegador empleó WebGL por software y tocó desde una emulación. El tiempo mostrado por el panel de diagnóstico solo aparece cuando se actualiza la UI; el JSON conserva también esa espera, pero no debe confundirse con la latencia real de entrada. Las muestras de toque son una por duelo.


## Repetición

```bash
# Servidor Go ya compilado; el test de protocolo arranca su propio proceso.
cd frontend
PB_ONLINE_RUNS=90 PB_ONLINE_WORKERS=6 SERVER_BIN=/ruta/al/server-bin \
  PB_ONLINE_REPORT=/tmp/pb-online-protocol.json npm test -- tests/online.cert.test.ts
cd ..
# Servir el build y la API en el mismo origen de loopback (nada en producción).
PB_BROWSER_RUNS=10 PB_ONLINE_URL=http://127.0.0.1:18625/presidential-brawl/ \
  PB_PLAYWRIGHT=/ruta/a/playwright-core PB_CHROME=/ruta/al/chromium \
  PB_BROWSER_REPORT=/tmp/pb-online-browser.json node scripts/stress-online-browser.cjs
```

Datos: [90 duelos por WebSocket](resultados/online-protocolo-2026-12-03.json) y [10 duelos en Chromium](resultados/online-navegador-2026-12-03.json).
