# Presidential Brawl · Lista de verificación para Google Play

Revisión estática y de políticas al **4 de diciembre de 2026 (UTC)**, sobre
`caffe906148e711e3af4c868d0c467f3c94b0825`. No es una aprobación de Google
ni una revisión jurídica. No se entró a Play Console, no se firmó un bundle
y no se cambió el código, la ficha pública ni el despliegue.

**Recomendación:** preservar el motor actual y preparar Android con el mismo
juego. Para esta semana, apuntar a un candidato instalable y a pruebas de Play;
no prometer producción sin verificar acceso de la cuenta, procedencia de arte,
privacidad y revisión de Google. Si la pasada legal de personajes reales no
está lista, **Cumbre Ficticia** es una candidata para un lanzamiento limitado
solo si el paquete y su ficha exponen de verdad únicamente el modo aprobado.
No sustituir el juego a última hora y no mencionar funcionalidades que queden
fuera del paquete.

## Requisitos y evidencias

| Requisito | Evidencia y próximo paso | Estado |
|---|---|---|
| [Android objetivo](https://support.google.com/googleplay/android-developer/answer/11926878?hl=es) | Nuevas apps/actualizaciones para teléfonos: **Android 16/API 36 o superior** desde el 31 de agosto de 2026. Verificar `targetSdkVersion` en el manifiesto del AAB final, no inferirlo de `compileSdk`. | Bloqueante hasta comprobar artefacto. |
| [Android App Bundle y registro](https://support.google.com/googleplay/android-developer/answer/9859152?hl=en) · [Firma](https://developer.android.com/studio/publish/app-signing) | No había proyecto Android nativo ni AAB rastreado en esta revisión. Empaquetar el build exacto en AAB con `versionCode` creciente. Confirmar identificador definitivo (es único y permanente) y Play App Signing; custodiar la clave de subida fuera del repo y de los agentes. El AAB de debug/local no es el candidato firmado para Play. | Bloqueante; equipo de empaquetado en paralelo. |
| [Verificación del desarrollador](https://support.google.com/googleplay/android-developer/answer/10788890?hl=en) · [Dispositivo](https://support.google.com/googleplay/android-developer/answer/14316361?hl=en) | El titular confirma identidad, datos de contacto y perfiles que solicite Play Console. Si aplica a su cuenta personal nueva, **el titular** verifica un Android físico en la app de Play Console. No pedir contraseñas, documentos ni código de verificación por chat. | Sin verificar en la cuenta. |
| [Prueba cerrada para cuentas personales nuevas](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en) · [Revisión](https://support.google.com/googleplay/android-developer/answer/9859751?hl=en) | Cuenta personal creada después del 13 de noviembre de 2023, si no cumple el acceso requerido: al menos **12 probadores inscritos 14 días continuos** en prueba cerrada y luego solicitar acceso a producción. Las pruebas internas y automatizadas no sustituyen el requisito. Google indica hasta 7 días o más en casos excepcionales para ciertas revisiones. | Condicional a cuenta; si debe empezar hoy, producción esta semana no es viable. |
| [Tamaño de página de 16 KB](https://developer.android.com/guide/practices/page-sizes) | La guía exige compatibilidad en 64 bits para apps orientadas a API 35+. Su texto actual indica bloqueo de **actualizaciones** no compatibles desde 1/2/2027; no inferir un período de gracia para un alta nueva. Revisar si el AAB/APK contiene `.so`; en ese caso verificar alineación ELF, empaquetado y dependencias. La guía considera compatible el código exclusivamente Java/Kotlin, incluidas sus dependencias. Nuestro Wasm de navegador no es una biblioteca Android ELF. Probar en imagen/dispositivo de 16 KB antes de entregar. | Verificación técnica pendiente del artefacto. |
| [Experiencia mínima](https://support.google.com/googleplay/android-developer/answer/9898783?hl=en) · [TWA](https://developer.chrome.com/docs/android/trusted-web-activity/integration-guide/) | La web ya tiene partidas, entrenamiento y controles: empaquetarla no garantiza aprobación. Test de primera apertura, reapertura, restauración, rotación, controles, invitaciones, conexión perdida, enlaces externos, offline y reanudación. Con TWA, un origen HTTPS controlado debe publicar `/.well-known/assetlinks.json` **en la raíz del host**, no en `/presidential-brawl/`; usar el SHA-256 del certificado que firma Play y verificar el flujo instalado. Preferir dominio propio si Pages de proyecto no permite controlar la raíz. | Bloqueante para TWA a pantalla completa. |
| [App content](https://support.google.com/googleplay/android-developer/answer/9859455?hl=en) · [IARC](https://support.google.com/googleplay/android-developer/answer/9898843?hl=en) | Responder por el candidato real: violencia de fantasía/estilizada, armas si se ven, interacciones en línea y UGC si quedan expuestos, idioma, audiencia, anuncios y acceso del revisor. No inventar PEGI/ESRB ni marcar «para niños» para ganar alcance. Si no hay login ni bloqueo, revisor puede jugar entrenamiento/local y recibir instrucciones de salas. | Declaraciones pendientes del titular y revisión de cada modo/escena. |
| [Privacidad](https://support.google.com/googleplay/android-developer/answer/10144311?hl=en) · [Data Safety](https://support.google.com/googleplay/android-developer/answer/10787469?hl=es) | Política pública, accesible, no PDF, enlazada en ficha y dentro del juego; incluye responsable/contacto, datos/finalidades, destinatarios, protección, retención y eliminación. Declarar el comportamiento real de app y servicios/SDK, incluida la web que controla el juego. Data Safety aplica a cerrada, abierta y producción; una app activa solo en pista interna está exenta del formulario. No encontré política versionada en este checkout. | Bloqueante; validar inventario infra antes de marcar casillas. |
| [Apodos y UGC](https://support.google.com/googleplay/android-developer/answer/9876937?hl=en) | El nombre libre se publica a otros jugadores de la sala. La definición de UGC cubre contenido visible incluso a un subconjunto. Expulsar/banear como anfitrión no acredita política aceptada, reporte, bloqueo ni moderación real. Ruta corta de menor riesgo: alias de un catálogo controlado y numeración asignada en servidor, sin entrada libre en el candidato, o no incluir online hasta cerrar este punto. Si se conserva, evaluar y probar medidas de moderación proporcionadas al flujo y contestar honestamente el formulario. | Riesgo de revisión; resolver por diseño antes de pasar a producción. |
| [Contenido](https://support.google.com/googleplay/android-developer/answer/9878810?hl=en) · [PI](https://support.google.com/googleplay/android-developer/answer/9888072?hl=en) · [Suplantación](https://support.google.com/googleplay/android-developer/answer/9888374?hl=en) | Google admite en general violencia ficticia en juegos, no autoriza automáticamente retratos de personas reales, símbolos, marcas ni material de terceros. Hay personajes identificables como Trump y Putin, escenarios institucionales, iconografía y banderas en el catálogo. Inventariar imágenes, fuentes, audio, logos, modelos y sus derechos/pruebas de origen; revisar legalmente imagen/personalidad, uso comercial y territorios antes de vender skins de figuras reales. Una atribución o «sin afiliación» no concede licencias. Usar en la ficha arte original, sin apariencia gubernamental oficial ni escenas gráficas o amenazas a personas reales. | Puerta interna de publicación; no es un rechazo ni infracción confirmada. |
| [Ficha y materiales](https://support.google.com/googleplay/android-developer/answer/9859152?hl=en) · [Recursos](https://support.google.com/googleplay/android-developer/answer/9866151?hl=en) | Nombre ≤30, breve ≤80 y larga ≤4.000 caracteres. Propuesta: **Presidential Brawl: Apex**. Ícono 512×512, gráfica destacada 1024×500, al menos dos capturas reales y correo público de soporte, previa aprobación. Indicar claramente ficción y ausencia de afiliación institucional; evitar marcas ajenas y promesas de latencia/rendimiento no medidas. | Borrador y capturas del candidato pendientes. |

## Inventario preliminar de datos para validar

| Flujo | Observado en esta revisión | Pregunta para cerrar |
|---|---|---|
| Preferencias, progreso, replay reciente | `frontend/src/config/defaultConfig.ts` y `frontend/src/training/challenges.ts` guardan datos en almacenamiento local. | Verificar que no se sincronizan en el paquete final ni con futuras cuentas. |
| Salas y reanudación | `frontend/src/network/playerIdentity.ts` guarda UUID de navegador y apodo. `NetworkPanel.tsx` transmite el identificador y el apodo a Go; la credencial de sesión se guarda en `sessionStorage`. `backend/internal/room/registry.go` mantiene jugadores/salas/ban en memoria y publica el apodo a compañeros. | Validar finalidad, retención real, acceso, respuesta a solicitudes y si se eliminan apodos libres. No extrapolar la retención de una sala a todos los datos. |
| Redes y activos | `frontend/index.html` conecta con Google Fonts; `render.yaml` y la configuración web separan publicación GitHub Pages y backend Render. No se verificaron los registros ni contratos de estos servicios. | Confirmar logs, IP y metadatos de red en hosting/proxy, retención, países/proveedores y si fuentes serán autoalojadas (con licencia). No declarar «sin recopilación» por falta de login. |
| Diagnóstico del piloto | `OnlinePerformanceReport.tsx` ofrece copia iniciada por el usuario con datos de rendimiento, no un envío automático en el componente revisado. | Confirmar que el paquete final y SDK no transmitan telemetría adicional; separar uso/soporte voluntario del tráfico automático. |

## Login y skins: siguientes versiones

- No añadir cuentas, pagos ni anuncios al candidato sin cerrar primero
  privacidad y acceso del revisor. Si la app permite crear cuentas, Play exige
  una vía de solicitud de borrado **dentro y fuera de la app**, y borrar datos
  asociados salvo retención legítima divulgada.
  [Política de eliminación](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en).
- Skins y moneda digital pagadas dentro de la versión Play usan Play Billing
  salvo una excepción/programa aplicable comprobado. No usar checkout externo
  por defecto. Empezar con cosméticos gratuitos/desbloqueables y sin ventaja,
  y diseñar validación de compras, restauración y pruebas con la tienda de
  prueba antes de monetizar. Si alguna vez se venden recompensas aleatorias,
  revisar obligación de mostrar probabilidades antes de la compra.
  [Pagos](https://support.google.com/googleplay/android-developer/answer/9858738?hl=en).
- Unity u otro motor no reduce el tiempo de verificación de Play y no promete
  mejor FPS o ping. Si se prueba, hacerlo fuera de la rama de lanzamiento y
  comparar paridad de combate, entrada→cuadro, FPS, peso, energía y tiempos
  de carga en los mismos dispositivos.

## Lo único que necesitamos del titular inicialmente

1. Confirmar **tipo de cuenta, fecha de creación aproximada y si Play Console
   muestra acceso a Producción** (basta un «sí/no» por campo).
2. Confirmar mercados iniciales, identidad comercial y correo de soporte
   destinado a publicación. No enviar credenciales ni datos privados ahora.
3. Confirmar si existe y dónde se conserva el expediente de origen/licencia
   de los recursos clave, y decidir alcance si falta: personajes reales
   auditados o candidato de Cumbre Ficticia sin recursos cuestionados.

Con eso se decide pista interna o cerrada y fecha realista. Antes de marcar
la entrega lista: instalar el candidato generado desde el AAB en dos Android
físicos, comprobar el informe previo al lanzamiento de Play si está disponible,
validar fichas/políticas y esperar la decisión de Google.
