# Rust frente a Go en Presidential Brawl

**Decisión provisional: conservar Go como motor y servidor de producción.** Probar
Rust nivel 3 como candidato **solo** para compresión de snapshots si un perfil del
servidor demuestra presión de ancho de banda o costo de compresión. No hay
evidencia de que reescribir el juego mejore el ping móvil.

## Qué se portó

- Codec GZIP de snapshots de red (el protobuf autoritativo no cambia). Se conserva
  el umbral de 2.048 bytes, se usa el frame original si no conviene comprimir y
  cada frame comprimido se puede abrir sin el anterior.
- Decodificación de los inputs binarios de seis bytes del modo online.
- RNG determinista y proyección del estado visual de combate a los 64 valores
  float32 que consume Pixi, incluida la posición de las asistencias del 3v3.
- No se cambian los atlas, movimientos, definitivas, escenarios, controles, HUD
  ni reglas. Este código **no se conecta** al build desplegado y el combate de
  los fixtures sigue simulado por Go. Ni el motor completo ni WebSocket, salas,
  rollback, IA, HUD Tag o ciclo de vida de la PWA se han portado.

## Resultados

Mismos 3.000 protobuf generados por Go a partir de 100 partidas scripted
(25 por capacidad: 2, 4, 6 y 8). Una preparación y ocho vueltas medidas por
configuración en cada corrida, tres corridas intercaladas. CPU compartida
Linux x86-64, Go 1.26.8 y Rust 1.100.1. Go conserva su codec GZIP BestSpeed
con pool; Rust usa flate2/zlib-rs con un compresor reutilizado. Se mide cada
llamada de compresión, no el tick, el socket ni el RTT. Los percentiles de
la tabla son las medianas de los percentiles de las tres corridas.

| Jugadores | Go p50 / p95 µs | Rust nivel 3 p50 / p95 µs | Go bytes/frame | Rust nivel 3 bytes/frame |
|---:|---:|---:|---:|---:|
| 2 | 57,1 / 85,7 | 42,3 / 61,8 | 1.949 | 1.860 |
| 4 | 85,8 / 116,6 | 67,2 / 96,3 | 3.069 | 2.904 |
| 6 | 82,3 / 123,0 | 64,1 / 131,4 | 2.958 | 2.791 |
| 8 | 103,7 / 192,7 | 82,2 / 105,5 | 3.661 | 3.438 |

- Rust nivel 3: **5,5 % menos bytes** en el conjunto y menor mediana de tiempo
  en los cuatro tamaños. A 6 jugadores el p95 subió: no hay victoria uniforme.
  El corpus y la máquina son una sola observación controlada.
- Rust nivel 1: menor costo de CPU, pero **30,5 % más bytes** en total. No lo
  elegiría para probar con datos móviles. Nivel 6 comprimió más, pero el costo
  en la cola y el p50 con 8 jugadores fueron mayores que al nivel 3.
- Go recuperó byte por byte el protobuf original en los 9.000 resultados Rust
  (3.000 por nivel). En Wasm, 25.600 salidas RNG y 2.400 buffers visuales
  coincidieron con Go, con 240 filas de asistencia activa. El decodificador
  incluye pruebas para los 65.536 masks y secuencias límite.
- En el duelo anterior el teléfono mostró 377 ms puntuales en datos móviles.
  No es el p95 del teléfono. La diferencia de compresión en estas pruebas es
  de centésimas de milisegundo; no identifica la causa de ese atraso. Menor
  tráfico podría ayudar si hay congestión, pero falta comprobarlo en el socket.

Las cifras crudas por corrida, incluyendo p99, están en [mediciones.csv](mediciones.csv).

## Cómo reproducir

Desde la raíz, con Go 1.26.8, Node y Rust estable con el target
`wasm32-unknown-unknown` disponible:

```sh
rustup target add wasm32-unknown-unknown
bash experiments/rust-vs-go/run.sh
```

Las pruebas normales de Go omiten los exportadores si no se define
`PB_EXPERIMENT_DIR`. El script prepara y borra sus fixtures temporales. El
Wasm experimental no reemplaza el Wasm jugable ni sería válido comparar
el tamaño de este módulo parcial con el del motor completo.

## Condiciones para decidir sobre una migración completa

1. Misma fuente de roster, movimientos y escenarios. Replays con hash en
   cada frame: golpes, definitivas de los 73 personajes, IA, hazards,
   checkpoints, rollbacks, asistencias, relevos y desconexión/reconexión.
2. Motor Rust nativo y Wasm con paridad antes de sustituir el motor Go en el
   backend o en el cliente. Mantener idénticos atlas, Pixi, HUD y controles,
   y visualizar los replays de ambos motores para detectar diferencias.
3. Sustituir el servidor en un entorno de prueba con el mismo protocolo,
   máquina, región, frecuencia, compresión y perfiles de red. Comparar al
   menos 100 duelos locales y 100 en línea por candidato, incluidos dos
   móviles con Wi-Fi/datos, latencia inducida, jitter y pérdida. Separar
   RTT, toque → primer cuadro, confirmación, FPS/intervalo de cuadro, tick
   60 Hz, desconexiones, CPU y RSS por salas concurrentes, tráfico y Wasm
   transferido al arrancar. Usar percentiles p50/p95/p99, no solo medias.
4. No adoptar una reescritura si la paridad falla, empeoran colas o arranque
   móvil, o la mejora observable no justifica mantener y operar el cambio.
   Si el cuello de botella es la red, priorizar el intervalo de snapshots,
   las colas del servidor y la respuesta local a los controles.
