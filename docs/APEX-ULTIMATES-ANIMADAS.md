# Apex · animación de las definitivas

Esta rama cambia la representación, no la simulación. Conserva daño,
colisiones, controles, recursos y ventanas de impacto. No modifica Go,
el catálogo de técnicas ni el protocolo.

- Los 71 atlas WebP existentes conservan sus doce celdas. Horizonte de
  Jade y Trueno de Paektu completan el plantel con dos atlas vectoriales
  originales de doce celdas, con la misma cuadrícula. Se reconstruyen con
  `node frontend/scripts/build-east-asia-ultimate-art.mjs`.
- La preparación usa las celdas 0–3, la ejecución enlaza a 4–7 y la
  disipación termina en 11. Canvas y Pixi comparten esa línea de tiempo,
  con una mezcla de celdas vecinas que mantiene la opacidad en la zona
  común. Se reutilizan dos sprites por efecto en Pixi; no se añaden
  texturas por cada cuadro interpolado.
- La animación toma su edad del combate. Si el efecto continúa entre dos
  estados online cercanos, intercala su posición y edad sin extrapolar.
  Si el golpe inicia una nueva fase, llega una corrección de rollback o
  cambia el stock, se muestra el estado recibido, no un cuadro inventado.
- Si falla un atlas, se intenta el arte estático existente y en su defecto
  se conserva la señal geométrica. El combate no requiere ese recurso
  visual para funcionar.

Validación: ejecutar `npm run lint` y `npm test` desde `frontend`.
`ultimateMotion.test.ts` comprueba que los 73 tienen doce celdas, la
continuidad al pasar de preparación a impacto, la opacidad de la mezcla y
los límites de interpolación. El ensayo reproducible
`scripts/verify-ultimate-motion-browser.cjs` se ejecuta apuntando
`PB_URL` al servidor Vite local con Wasm preparado. Activa seis definitivas
en la simulación y verifica los cels en Pixi/WebGL, el dibujo Canvas y una
muestra fraccionaria de la interpolación de red. Ajustar la cadencia artística en dispositivo
físico sigue siendo una prueba distinta de la verificación automatizada.
