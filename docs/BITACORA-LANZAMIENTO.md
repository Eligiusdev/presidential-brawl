# Bitácora de lanzamiento de Presidential Brawl

## Dirección del equipo

| Frente | Entrega | Límite |
| --- | --- | --- |
| Arranque y PWA | Portada sin destello aunque tarde o falle la imagen; validar acceso instalado. | No alterar arte, reglas ni controles del combate. |
| Android | AAB de prueba a partir de una revisión fija, permisos mínimos y asociación web verificable. | Usar únicamente credenciales de prueba si hicieran falta. |
| Google Play | Lista de requisitos, ficha de prueba y decisiones pendientes. | No afirmar datos, licencias ni clasificación sin evidencia. |
| QA | Repetición local/online; comprobar arranque, tacto, mando y desconexión. | No generar carga contra Pages ni Render. |
| Motores | Diseñar una prueba aislada de render nativo. | Go/Wasm, Pixi y el netcode siguen siendo la base de lanzamiento. |

Solo la dirección integra las ramas, controla credenciales y decide si un
despliegue está listo. Los revisores internos no reciben claves. El piloto
de gateway externo no se usó para trabajar con el repositorio.

## Línea base verificada, antes de cambios de lanzamiento

La rama web de piloto en `caffe906148e711e3af4c868d0c467f3c94b0825` conserva la
simulación Go de 60 Hz sin modificar protocolo ni reglas. Quitó del bucle
compartido dos esperas por conexiones lentas. Las regresiones controladas
fallaban con espera de ≥250 ms en la base y pasaron 100/100 cada una en el
candidato; p95 del tick observado 0,127 ms y 0,023 ms, no RTT del jugador.

- 99/100 arranques jugados del 3v3 local. Sin excepciones JS. La única falla
  fue esperar la animación del mando en el lote concurrente; el mismo caso
  pasó 3/3 aislado. Mantener ambas cifras en el informe.
- 100/100 duelos online contra servidor local (90 dos clientes WebSocket + 10
  parejas Chromium emulando Pixel 7); copia de resumen tras desconexión 2/2.
- En los 10 duelos de navegador, p50/p95 toque a confirmación 21,7/83,0 ms
  y toque al primer cuadro 33,5/74,7 ms. Una muestra por duelo; el host de pruebas
  tuvo contención en parte del lote. No son medidas de un Android físico.
- Reproducción: [plan QA](PILOTO-ONLINE-QA.md). Ninguno de esos ensayos usó producción.

## Puertas mínimas de lanzamiento

1. Validar arranque frío, caliente y tras actualización, volver de un duelo,
   instalación real Android, giro, controles y reconexión. Probar que red,
   cuadros y confirmación se registran separado usando Wi-Fi y datos.
2. Revisar ficha, logotipos, audio, arenas, nombre y arte/parecido de personas.
   La única licencia de recursos encontrada por nombre de archivo en esta
   revisión rápida es la de banderas; esto no demuestra que falten derechos
   para otros recursos, pero falta documentar su procedencia y permisos.
3. Verificar el AAB, asociación del origen si es TWA, política de privacidad
   pública, inventario de datos y ficha. El cliente genera un identificador
   estable, guarda un apodo y transmite datos de sala y juego; no declarar
   «no se recogen datos» sin comprobar circuito completo, incluidos hosts.
4. Confirmar acceso de producción de Play Console. Una cuenta personal nueva
   que no haya pasado la prueba cerrada puede quedar limitada a pruebas, no
   a lanzamiento público esta semana. No registrar ni publicar declaraciones
   de cumplimiento sin confirmación del titular.
5. Usar un candidato íntegro y una vía de reversión antes de desplegar la web.
   Login, skins, cobros y cambio de motor quedan fuera del candidato; diseñar
   sus permisos y la política de pagos/eliminación por separado.

Fuentes para el calendario: [API de destino](https://support.google.com/googleplay/android-developer/answer/11926878?hl=es),
[pruebas para cuentas nuevas](https://support.google.com/googleplay/android-developer/answer/14151465?hl=es),
[contenido de la aplicación](https://support.google.com/googleplay/android-developer/answer/9859455?hl=es).

## Segunda verificación nocturna del candidato

- [Certificación nocturna](CERTIFICACION-NOCTURNA-APEX.md): 99/100
  escenarios de 3v3 local, 100/100 online de dos jugadores y 2/2
  copias tras cierre del rival. El fallo táctil se mantuvo en el lote
  aunque pasó aislado. No se desplegó.
- [Privacidad y evidencias para Play](PRIVACIDAD-VERIFICACION-PLAY.md):
  inventario verificado en código y campos que aún requieren información
  de los proveedores y del responsable.
