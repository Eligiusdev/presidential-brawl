# Contrato visual de combate

El arte no pertenece a un modo de juego. Versus, Entrenamiento, Campaña, Tag y En línea resuelven los mismos luchadores por ID y el mismo escenario por ID. Cumbre Ficticia conserva su propio reparto y geografías; no reutiliza retratos de los presidentes para representar a sus delegados.

| Capa | Fuente de verdad | Qué puede variar por modo |
| --- | --- | --- |
| Luchador | `frontend/public/assets/fighters/<id>/atlas.json`, imagen, poses y anclas | Luchador activo, asistentes, reservas y color del equipo |
| Animación | `fighterSprites.ts`: pose resuelta del estado y del tick de combate | Si la red predice un cuadro sin pose rica, se usa otra pose del mismo atlas. No un modelo distinto |
| Escenario | `frontend/public/assets/stages/<id>-day.*` y `<id>-night.*` | Encuadre y geometría según número real de participantes; día, noche o ciclo según configuración |
| Simulación | Go/Wasm o la simulación local que ya usa el modo | Reglas de partida, no nombres de clips ni rutas de arte |

### Cambiar o agregar arte

- Conserva el ID del luchador, la escala y el ancla de los pies. Las poses no definen las colisiones. Para un personaje nuevo exporta un atlas, su manifiesto, un retrato y una miniatura. Si el personaje aparece en el selector, agrega también portada y variante HD.
- Conserva el ID existente de la arena al retocar su imagen. Para una arena nueva, crea sus dos luces con la misma composición y punto de fuga. Los escenarios de PBrawl ponen la silueta arquitectónica al fondo, dejan despejado el plano del combate y usan plataformas con material y acento del lugar. Una arena nueva también necesita incluirse en los datos del modo que la usa; subir imágenes por sí solo no cambia mapas o peligros.
- Ejecuta `npm run art:sync --prefix frontend` y guarda el catálogo junto a los recursos. La compilación verifica que esté al día y comprueba poses, duraciones, referencias y cobertura de luchadores y arenas oficiales. Las URLs llevan una huella: cada imagen de arena es independiente, y el atlas de combate y su manifiesto se actualizan juntos.
- Usa el mismo atlas para movimientos y retratos donde corresponda. Si falla un recurso, el modo debe mantener controles y reglas, con recuperación de carga, sin sustituir de manera permanente a un luchador por otro.

### Antes de publicar

Ejecuta `npm run lint --prefix frontend`, `npm test --prefix frontend` y `npm run build --prefix frontend`. Verifica además estas entradas reales:

1. Local y Entrenamiento: compara a dos luchadores con movimientos y cuerpos distintos en la misma arena. Haz un golpe, salto, esquiva y un cambio de escenario día/noche.
2. Tag: valida los retratos de las reservas, una asistencia y un relevo. Un golpe debe cambiar de pose durante la animación, incluso en un luchador distinto de los primeros pilotos.
3. En línea: sala privada 2v2, 4v4 y todos contra todos de 8. Comprueba los atlas de los participantes, el dibujo de plataformas, que nadie quede fuera de encuadre y que el HUD preserve los compañeros y rivales. En Champion, revisa el encuadre de los dos luchadores activos aunque la sala tenga más plazas.
4. Cumbre Ficticia y campaña: comprueba que sus identidades, reglas y escenarios siguen siendo propios. Repite en horizontal en un móvil físico. Con `?perf=1&perfDetail=1` puedes contrastar el costo de render y el intervalo entre cuadros con la versión anterior.

No mezcles el arte, las reglas de combate y el protocolo de red en el mismo cambio si puedes verificarlos por separado. No hace falta publicar para probar el diseño.
