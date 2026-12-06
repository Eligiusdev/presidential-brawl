# Arte de Cumbre

**Cumbre Mundial** (campaña) usa el mismo catálogo de luchadores y arenas que
Versus. La introducción de cada ronda muestra la arena programada y los atlas
animados de ambos contrincantes.

**Cumbre Ficticia** mantiene sus ocho personajes originales, los dos escenarios
originales (Archivo del Lucero y Faro de la Bruma) y sus reglas. Usa el mismo
cargador y dibujado de atlas que Versus. Las ocho siluetas de Apex tienen
tres poses base ilustradas por personaje (guardia, paso y ataque), de las
que se derivan 19 poses de combate. Ninguna utiliza al plantel histórico
como base. El generador exporta también miniatura y retrato del mismo
diseño, para mantener la identidad entre selección y pelea. Los tiempos de
contacto y salida de proyectiles siguen siendo los del motor. Las poses
visuales no alteran reglas, cajas de impacto ni simulación.

Las cuatro hojas editables viven en `tools/sheets/cumbre/`: tres columnas
(guardia, paso, ataque) y dos filas (un personaje por fila). Usa fondos
transparentes, deja espacio entre celdas y no recortes pies ni armas.
Para regenerar las imágenes y el catálogo, con las dependencias instaladas:

```sh
node --import tsx tools/build-cumbre-atlases.mjs
node frontend/scripts/art-catalog.mjs
npm test --prefix frontend -- tests/cumbreVisuals.test.ts
```
