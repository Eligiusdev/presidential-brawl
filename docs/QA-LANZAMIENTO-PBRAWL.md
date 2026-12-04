# Puerta de calidad de la beta web y Android

Estas comprobaciones no publican la aplicación ni sustituyen una prueba
en Android físico. Revisar el código de release únicamente en una rama de
candidato. Mantener versión/commit, navegador, controles y red en el informe.

## Validación del artefacto estático

Desde la raíz del repositorio, con Node:

```sh
node --test scripts/verify-pwa-artifact.test.mjs
# Build local sin prometer equivalencia con GitHub Pages:
node scripts/verify-pwa-artifact.mjs frontend/dist /
# Invoca después del build oficial versionado como el workflow Pages:
node scripts/verify-pwa-artifact.mjs frontend/dist /presidential-brawl/ "$GITHUB_SHA"
```

La segunda variante valida la revisión del shell, del worker y del Wasm;
comprueba el tamaño y SHA-256 del Wasm, sus URLs versionadas y que portada
e icono instalado apunten al mismo bundle compilado. El gate también valida
ámbito, archivos del shell, marcador HTML, cabeceras/dimensiones de iconos,
revisión de arte precargado y que el Wasm sea estructuralmente válido. No
ejecuta JavaScript web ni demuestra que el service worker haya tomado el
control. Si falla, no subir ese artefacto. El script existente
`verify-pages-wasm.sh` comprueba además la publicación y el MIME real cuando
el responsable decide desplegar.

## Matriz de salida

| Área | Evidencia automatizada disponible | Verificación pendiente del candidato |
| --- | --- | --- |
| Portada e instalación | Gate de artefacto, tests de service worker, identidad y URL de arranque | Video a 60 FPS o traza equivalente en Android físico: primer arranque, relanzar desde icono, volver del combate, actualización desde la versión anterior, arranque sin conexión y recuperación. No debe aparecer un cuadro de la arena en la portada. |
| 3v3 local | Certificación Playwright del piloto (mando, tacto, giro, cruceta, teclado, atlas) | Repetir en el candidato; probar pausa, orientación y un mando Bluetooth físico en Android. El 99/100 anterior y 3/3 aislado no certifican el mando en hardware. |
| Online | 90/90 WebSocket y 10/10 navegador en el piloto; 2/2 copias después de desconectar | Repetir en variante final; después, un duelo con dos Android físicos por Wi-Fi y otro con datos móviles. Guardar ping, intervalos de cuadros y confirmación, no sólo una captura. |
| Simulación e IA | Tests Go de estilos y checkpoint, CPU, colisión de escenario, paridad rollback y pruebas de combate Wasm | Terminar campaña/entrenamiento y probar distintos niveles de IA y escenarios en el candidato. Verificar que la IA no se quede inmóvil y que los peligros/KO/recuperación se reflejen también en el HUD. |
| Edición Android | Lo anterior verifica el contenido web, no el envoltorio | Abrir el APK de prueba generado del AAB; probar gesto atrás, barras del sistema, notificación de conectividad, reinicio y rotación. Una prueba Play cerrada/interna es distinta de publicarlo. |

Comandos de regresión ya disponibles: `go test ./...` dentro de `engine/` y
`backend/`, `bash scripts/check-rollback-parity.sh` y
`bash scripts/certify-pilot.sh` con los prerrequisitos en
[PILOTO-ONLINE-QA.md](PILOTO-ONLINE-QA.md). Registrar por separado fallos,
retest aislado y límites. Los teléfonos físicos y la tienda requieren
validación del titular y no se presuponen por recibir un OK del gate.
