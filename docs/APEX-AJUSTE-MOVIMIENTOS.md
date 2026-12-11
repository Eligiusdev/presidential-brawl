# Apex · ajuste de movimientos por bloques

Esta rama continúa el piloto de Aquiles. Se afinan **288 movimientos de los
72 luchadores restantes**. Los cuatro nombres, secuencias de golpes y
entradas de cada luchador se conservan, al igual que las 73 definitivas,
el arte, la física global y los controles. Aquiles permanece intacto:
su rebote de pared no se copia a otros personajes.

Los valores se editan en los 12 archivos de `frontend/src/combat/moveBlocks`.
Cada tupla define **preparación, ventana activa, recuperación y daño
nominal**. La ventana activa puede incluir pausas. El daño nominal es la
suma de las fases, no una promesa de que todas conecten. También se afinaron,
donde correspondía, alcance, avance y 17 trayectorias del especial aéreo.
El catálogo de entrenamiento y los datos generados para Go/WebAssembly
usan la misma especificación.

| Bloque | Luchadores ajustados | Ejemplo de identidad conservada |
| --- | ---: | --- |
| 01 | 6 | Bolívar: la Cresta alcanza más en diagonal, con más recuperación. |
| 02 | 6 | Alejandro: la punta es menos dominante; su salida aérea se mueve más en diagonal. |
| 03 | 6 | Nkrumah: más margen en sus proyectiles, con más tiempo para anticiparlos. |
| 04 | 6 | Bukele: Parpadeo sigue rápido al salir, pero se expone más si falla. |
| 05 | 6 | FDR: Faroles activa antes; su recuperación es más castigable. |
| 06 | 6 | Chirac: Cruce de bulevares abre la ventana activa, pero pierde daño y tarda más en recuperarse. |
| 07 | 6 | Vargas: la Caldera separa mejor sus tiempos y paga tres cuadros de recuperación. |
| 08 | 6 | Atatürk: Compás cambia alcance por más ventana activa y recuperación más larga. |
| 09 | 6 | Obama: su toque se recupera antes a cambio de alcance y daño. |
| 10 | 5 | Policarpa: el ascenso activa antes, a cambio de una salida más castigable. Aquiles ya estaba ajustado. |
| 11 | 6 | Simo: su ligero gana un cuadro de salida; pierde daño y queda expuesto más tiempo. |
| 12 | 7 | Xi gana un poco de altura con más compromiso; Kim reduce el avance de su especial neutro. |

## Validación y publicación

- Regenerar: `node --import tsx scripts/gen-sim-data.ts` desde la raíz.
- `frontend/tests/regularMoves.test.ts` comprueba fichas de entrenamiento,
  tiempos activos, daño y datos de simulación.
- `engine/match_regular_moves_test.go` ejercita las cuatro entradas de
  los 73 luchadores en el motor compartido.
- Los ajustes son una primera ronda de balance. No certifican combos
  verdaderos, ventaja contra cada personaje ni latencia en Android físico.
  Si se publica, cliente y servidor deben llevar el mismo catálogo.
