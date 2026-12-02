# Predicción en Versus online

Cada cliente simula sus propios controles sin esperar una confirmación. Render
mantiene la autoridad sobre el daño, las bajas y el resultado; el HUD y los
sonidos de impacto se basan en estados confirmados.

Al abrir un duelo, el cliente pide un estado inicial y negocia el envío
automático de controles confirmados. El servidor envía hasta seis fotogramas
consecutivos en cada paquete (unos 30 paquetes por segundo), incluso durante
hitstop. El cliente descarta lo repetido y solicita los fotogramas faltantes si
se pierde más historial del que cubre el paquete. Si tampoco puede recuperar
ese historial, vuelve temporalmente a los estados del servidor y pide un nuevo
punto de partida. El rollback conserva el límite de ocho fotogramas.

El modo anterior de solicitud/respuesta sigue funcionando con clientes o
servidores antiguos y se puede elegir con `?perf=1&rollbackSync=poll` para
diagnóstico. `?perf=1` muestra ping WebSocket, toque → confirmación, intervalo
entre estados, porcentaje de cuadros con predicción disponible y FPS. El
porcentaje no mide el ping ni asegura que no hubo correcciones.

## Prueba de regresión

- `frontend/tests/liveRollback.test.ts`: paquetes solapados, huecos, máximo
  de predicción y respuesta tardía.
- `frontend/tests/rooms.test.ts`: duelo real con un cliente suscrito y otro
  antiguo, más confirmación del input del rival.
- `bash scripts/check-rollback-network.sh`: paridad y corrección en Go/Wasm.

En una prueba corta con dos clientes WebSocket, el motor Go/Wasm real,
RTT simulados de 34 y 140 ms y variación de ±5 ms, la predicción estuvo
disponible en el 100% de los cuadros medidos después del arranque para
ambos jugadores (antes: 100% y 76%, respectivamente). Ambos clientes
recibieron confirmación de inputs y vieron daño emitido por el servidor.
Esta prueba no mide FPS ni sustituye una sesión en teléfonos físicos.
