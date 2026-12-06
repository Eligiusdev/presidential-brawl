# Fase 5 · Candidato de publicación coordinada

Integra el diagnóstico de revisión del servidor (fase 3) y los ocho atlas de
Cumbre Ficticia (fase 4). No incorpora la rama experimental de memoización ni
cambia el protocolo online. Cumbre Ficticia sigue siendo local.

## Antes de publicar

1. Compila y ejecuta el lint, las pruebas de Go y las del frontend.
2. En un navegador con la versión anterior guardada, verifica que se actualicen
   portada, selector y atlas. Abre `Combate → Cumbre Ficticia` y usa las dos arenas.
3. Haz un duelo privado y corta/restablece la conexión de un cliente.
   Confirma que vuelve al mismo puesto y que el rival sigue en el duelo.

## Después de publicar Pages y Render desde el mismo commit

Ejecuta, con Node 24:

```sh
node scripts/verify-release-hosts.mjs SHA_COMPLETO
```

El verificador solo lee `pwa-shell.json` de Pages y `/health` de Render. Exige
que los dos reporten el SHA indicado; no cambia el despliegue. Un servidor
que responde `status: "ok"` pero no informa revisión sigue disponible, pero
no se puede certificar como la versión objetivo. Si el par no coincide,
espera a que terminen ambos despliegues y verifica de nuevo antes de medir en
Android. Esta comprobación no reemplaza las pruebas de juego.

Para repetir el control con un entorno de prueba se pueden pasar dos URLs
después del SHA, primero la base del sitio y luego la del API.
