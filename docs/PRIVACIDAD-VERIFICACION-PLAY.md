# Verificación de privacidad antes de presentar en Google Play

Hoja interna de trabajo para la versión TWA sin cuentas. No es una política
pública ni una declaración de Data Safety. La TWA carga la web de Pages: si la
web o el servidor cambian, este inventario se debe verificar otra vez.

## Lo que hace el candidato

| Dato | Recorrido comprobado en código | Qué no está confirmado |
| --- | --- | --- |
| Identificador aleatorio de navegador y apodo libre | `frontend/src/network/playerIdentity.ts` los guarda localmente. `NetworkPanel.tsx` los envía al crear/unirse a una sala. El backend expone el apodo a los participantes, no en el listado público de salas. | La clasificación definitiva del identificador y apodo en el formulario, y si se mantendrá entrada libre para la edición Play. |
| Reanudación de sala | El token vive en `sessionStorage`; el servidor lo usa para decidir si restaura un puesto. No incluir tokens ni identificadores en ejemplos, incidencias o capturas de la ficha. | Caducidad efectiva de sesión en todos los caminos, tratamiento de respaldos y procedimiento de eliminación. |
| Salas, entradas y estado de partida | Datos funcionales de la partida circulan por WebSocket. `backend/internal/room/registry.go` mantiene salas y baneos en memoria. `Ban` agrega un identificador a un mapa de proceso sin caducidad explícita. Por tanto, el cierre de una sala no implica el borrado de todos sus datos. | Periodo real de retención y si algo termina en registros o herramientas de operadores. No marcar todo como efímero. |
| Preferencias, progreso y configuración de mandos | Guardado local observado. El resumen de rendimiento se copia cuando el jugador lo pide; el componente revisado no lo transmite automáticamente. | Verificar ausencia de servicios de analítica o transmisión adicional en el paquete lanzado y definir qué ocurre si se recibe un resumen por soporte. |
| Solicitudes a servicios | Pages sirve el juego; Render recibe las conexiones online. El HTML de referencia solicita CSS/fuentes de Google. Incluso sin login pueden existir metadatos de red, como IP. | Registros de CDN/proxy y proveedores, accesos, ubicación, retención, copias, terceros y plazos de eliminación. |

## Evidencia necesaria para cerrar

1. Capturar con un perfil de prueba el tráfico de un Android sin sesión:
   instalación/primera apertura, local, online, reconexión, copia de resumen
   y salida; repetir con una actualización. Registrar destinos y tipos de
   datos, no guardar mensajes con credenciales de sesión. Contrastar con lo
   observado en el código.
2. Revisar la configuración y registros reales de Pages/Render. Registrar
   quién administra el dato, por qué, qué se borra y cuándo. Confirmar con el
   responsable el canal público para solicitudes y cómo se tramitan.
3. Resolver apodos antes de la edición Play. Mi recomendación si no hay
   moderación preparada: usar en esa edición un alias asignado por el servidor
   (por ejemplo, `Jugador N`) basado en el puesto. Probar que también se
   respeta con un cliente antiguo, que no cambia al reanudar y no se filtra a
   la lista pública. Quitar el campo de texto sin validación en servidor no
   elimina el contenido de usuarios. No cambiar apodos en la web actual
   sin decidir el alcance.
4. Con la evidencia, cerrar Data Safety (por ejemplo, comprobar identificadores
   y actividad de juego, y apodos como nombre/contenido según su uso real).
   Redactar la política pública que coincida con el comportamiento, enlazarla
   dentro de la app y en Play Console y abrir los enlaces desde la versión
   instalada. No declarar «sin recopilación» porque no hay cuentas.

Fuentes oficiales: [Data Safety](https://support.google.com/googleplay/android-developer/answer/10787469?hl=es),
[datos y política de privacidad](https://support.google.com/googleplay/android-developer/answer/10144311?hl=es),
[contenido de usuarios](https://support.google.com/googleplay/android-developer/answer/9876937?hl=es).
