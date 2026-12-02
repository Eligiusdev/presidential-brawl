# Pruebas de regresión · Versus

El entorno de pruebas usa la compilación del frontend y el servidor de salas Go. No requiere cuenta. No tomes los números del emulador como resultados de un teléfono físico.

Con Node.js 24 y Go 1.26.8 (Linux o WSL), desde la raíz:

```sh
npm run build
(cd frontend && ../server-bin)
```

Abre `http://localhost:3000/?perf=1`. Para validar el modo online entre dos dispositivos de la misma red, usa la dirección de red que imprime el servidor. Puerto y orígenes pueden ajustarse con `PORT` y `ALLOWED_ORIGINS` cuando el frontend y el servidor se ejecuten por separado.

1. **Mismo duelo.** Selecciona los mismos dos luchadores, escenario, regla de luz y calidad de video en local y en una sala privada de dos. Compara cámara, posición del suelo, escala al acercarse/separarse, etapas de golpe, destellos y definitiva. No exijas igualdad exacta cuadro a cuadro: el estado online lo confirma el servidor.
2. **HUD.** Reproduce daño, caída, pérdida de una vida, carga de definitiva, recuperación de conexión y fin de partida. El HUD debe mostrar los cambios confirmados, no conjeturar el daño o las vidas mientras espera al servidor. Verifica 2, 4 y 8 jugadores en horizontal y al rotar.
3. **Fluidez.** Abre `?perf=1`. Usa `?perf=1&perfDetail=1` para ver la vista detallada de CPU y tráfico en vez del recuadro compacto. Anota p50 y p95 de ping, toque → confirmación, llegada de estados y cuadro. Toma 60 s por variante con el mismo teléfono, red y calidad. Objetivos iniciales: cerca de 60 FPS, p95 de cuadro ≲20 ms en el duelo de referencia y llegada típica de estados cercana a 33 ms. Mide aparte los picos en las campales y nunca confundas FPS con latencia.
4. **Controles.** Mueve y golpea con dos dedos, suelta en distinto orden, cambia de aplicación y vuelve. No deben quedar direcciones pegadas. Compara Canvas predeterminado con `?perf=1&pixi=1` solo si también quieres evaluar el modo experimental.
5. **Entrada.** Desde un invitado sin almacenamiento previo, abre un enlace de sala, elige, confirma, pelea y vuelve al lobby. Repite sin `perf` para verificar el HUD normal.

El [boceto de acceso](ACCESO-BORRADOR.md) no se activa en esta beta. No se envían credenciales ni se añaden cuentas.

## Cumbre Ficticia

Abre **Combate → Cumbre Ficticia** para probar ocho personajes inventados y dos arenas nuevas. Alterna CPU y dos jugadores locales; prueba una victoria, revancha y vuelta al selector. Prueba los especiales y definitivas con cada personaje y registra movimientos que se lean o se esquiven igual. El plantel ficticio no se mezcla con las salas de prueba actuales: todavía no está registrado en el servidor Go.

El Entrenamiento del plantel principal incluye una tabla de cuadros de ataque y sus controles. La grabación/reproducción de acciones del contrincante y un modo en línea para el plantel ficticio son pasos posteriores.
