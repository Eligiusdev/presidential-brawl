# Apex: guardar y recuperar partidas locales

La repetición de un combate local se guarda automáticamente al mostrar el
resultado. **Combate → Repeticiones** abre el historial de este navegador
(hasta ocho partidas, sujeto al espacio disponible), con opción de abrir un
JSON exportado. No requiere cuenta. El historial no se sincroniza entre
dispositivos; para llevar una partida a otro se puede descargar e importar
su JSON.

## Qué corrige

- La versión 12 reproduce en WebAssembly solo las partidas que se jugaron
  con ese motor. Las versiones anteriores conservan el reproductor anterior.
  Las partidas grabadas con el motor de respaldo siguen en formato 11.
- Cada cambio de entrada se registra por llamada al motor, incluso durante
  cuadros con hitstop o cinemática en que el tick del mundo no avanza. Guarda
  las reglas iniciales y los cambios de reglas aplicados en vivo al WASM.
- Al terminar la reproducción se compara la huella final, si está disponible.
  Si una actualización del motor cambia el resultado, se muestra un aviso:
  no se garantiza igualdad entre distintas versiones de las reglas del juego.
- Reabrir `/replay` recupera la última partida guardada. Una escritura que
  falla por cuota no borra el historial; la partida nueva queda en memoria
  durante esa sesión y se puede descargar antes de salir.
- El guardado de salas online y de Duelo 3v3 usa otros flujos y no está
  incluido en este cambio. No se toca el servidor ni el protocolo.

## Verificación reproducible

Con Wasm servido por Vite, ejecutar
`PB_URL=http://127.0.0.1:3000/ node scripts/verify-replay-browser.cjs`
desde la raíz (con Chromium y Playwright disponibles). El ensayo completa
un combate, verifica el archivo y el resultado, abre desde el historial,
recarga la URL, descarga el JSON y lo vuelve a importar en otro perfil de
navegador. `frontend/tests/replayHistory.test.ts` cubre además recuperación
de formatos anteriores, deduplicación, límite de ocho y rechazo de archivos
mal formados.
