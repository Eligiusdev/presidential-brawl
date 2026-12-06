# Prueba de combate en dos teléfonos

**Antes de medir:** verifica la versión de Pages en [pwa-shell.json](https://eligiusdev.github.io/presidential-brawl/pwa-shell.json) (campo `version`) y la del servidor en [Render /health](https://presidential-brawl-api.onrender.com/health) (campo `revision`). Anota ambas en el registro de prueba. Un `status: "ok"` sin `revision` no identifica la versión ni indica una caída. Cuando el despliegue se planificó sobre el mismo commit en ambos hosts, espera a que coincidan. Si no aparece el campo en Render, verifica el commit activo en su panel antes de atribuir las métricas a una versión.

1. Abrir el mismo despliegue en ambos teléfonos agregando `?perf=1&perfDetail=1` a la dirección. Abrir una sala privada **Versus de 2** y compartir su código. Usar el código desde la pantalla online del segundo teléfono para conservar el diagnóstico.
2. Jugar 3 rondas con Wi‑Fi en ambos equipos; luego jugar 3 con el teléfono 2 en datos móviles. Mantener escenario, luchadores y ajustes gráficos. Anotar teléfono, tipo de red y si hubo tirones. Probar revancha directa y cambiar luchador sin salir de la sala.
3. En cada ronda dejar que carguen escena y luchadores. **Reiniciar medición**, jugar y hacer 10 toques separados de L en reposo (sin otras teclas, fuera de alcance del rival para que no interrumpa). Después de la última muestra, pulsar **Copiar resumen** en cada teléfono antes de iniciar otra ronda.
4. Comparar **FPS/cuadro p95** (fluidez; 16.7 ms equivale a ~60 FPS), **ping WebSocket** (ida y vuelta), **toque L a primera animación dibujada** (respuesta visual aproximada, hasta el envío del cuadro al navegador; no mide pantalla física ni daño) y **toque a confirmación** (hasta observar confirmación del servidor). p95 resume el extremo lento sin tomar un pico aislado como típico. Los contadores conservan hasta 240 muestras por métrica; anotar resultados antes de pasar a la revancha.

Si solo se alarga el cuadro con ping estable, revisar carga local. Si suben ping y confirmación con FPS estables, investigar la ruta al servidor. Una animación rápida con confirmación lenta indica que la presentación local responde antes que el servidor. La velocidad contratada (Mbps) por sí sola no predice estos valores.

## Duelo 3v3 táctil (local)

1. Abrir **Combate → Duelo 3v3**, elegir **Jugador local** como rival y empezar. Con los equipos iniciales, mantener **Derecha** y tocar **A1**: Lincoln debe aparecer como asistencia sin reemplazar a Bolívar.
2. Cuando se retire la asistencia, mantener **A2** hasta que la barra se llene (~300 ms): Aquiles debe quedar activo. Al soltar A2 no debe aparecer otra asistencia.
3. En **Pausa → Editar cruceta** ajustar posición y tamaño, y continuar. Girar el teléfono en los dos sentidos y recargar: la cruceta debe conservar su posición relativa y tamaño elegido, ajustándose a los bordes si hay poco espacio.
4. Girar durante una pulsación de A1 sin llegar al final de la barra: al soltar no debe dispararse una asistencia ni un relevo. Confirmar que la cruceta tampoco se queda pulsada.
