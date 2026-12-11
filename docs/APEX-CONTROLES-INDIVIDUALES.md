# Apex · mover botones táctiles por separado

Ve a **Configuración → Controles → Editar pantalla completa**. Arrastra
las flechas y los ataques donde los necesites, o selecciona un botón en
«Control a editar» y ajusta su posición o tamaño con los deslizadores.
**Vista L · M · H · S** muestra Ataque medio y Pulso, que se usan en los
modos con técnicas. El centro ✥ mueve la cruceta como grupo; las flechas
ya separadas conservan su propia posición.

**Guardar** aplica el borrador y conserva el ajuste en este navegador.
**Cancelar** no cambia lo guardado. Puedes restablecer un solo control o
todo el diseño. En el Duelo 3v3, la pausa también abre el editor sin salir
de la partida. El diseño se usa en versus local, online, 3v3 y Cumbre
Ficticia; el joystick sigue siendo una opción separada.

Las posiciones se guardan como porcentaje del área disponible y se acotan
al girar la pantalla. Los perfiles anteriores conservan sus ajustes de
cruceta agrupada y joystick. Si no mueves un control, conserva su posición
de origen. Evita solapar botones si quieres pulsarlos simultáneamente.

Para reproducir la prueba móvil automatizada, ejecuta
`PB_URL=http://127.0.0.1:38591/ node scripts/verify-individual-touch-browser.cjs`
con el build local servido y Chromium/Playwright disponibles.
