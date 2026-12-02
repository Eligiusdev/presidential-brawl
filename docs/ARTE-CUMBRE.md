# Arte de Cumbre

**Cumbre Mundial** (campaña) usa el mismo catálogo de luchadores y arenas que
Versus. La introducción de cada ronda muestra la arena programada y los atlas
animados de ambos contrincantes.

**Cumbre Ficticia** mantiene sus ocho personajes originales, los dos escenarios
originales (Archivo del Lucero y Faro de la Bruma) y sus reglas. Usa el mismo
cargador y dibujado de atlas que Versus. El atlas de cada personaje se hornea
proceduralmente a partir de su propia anatomía, atuendo y libro de movimientos;
no reutiliza los sprites de presidentes históricos. Los tiempos de inicio y fin
de contacto y de salida de proyectiles son los del motor. Las poses visuales no
alteran cajas de impacto, daño ni simulación.

Para regenerar las imágenes y el catálogo después de cambiar esa anatomía o
los compases de combate, desde la raíz con dependencias instaladas:

```sh
node --import tsx tools/build-cumbre-atlases.mjs
node frontend/scripts/art-catalog.mjs
npm test --prefix frontend -- tests/cumbreVisuals.test.ts
```
