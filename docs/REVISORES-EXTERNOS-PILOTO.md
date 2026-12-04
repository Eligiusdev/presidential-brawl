# Revisores externos para Presidential Brawl

Evaluación del 4 de diciembre de 2026 UTC. Son herramientas de desarrollo:
no son parte del juego, del AAB ni del servidor de partidas.

| Repositorio | Evaluación | Decisión |
| --- | --- | --- |
| [Aider 0.86.0](https://github.com/Aider-AI/aider/releases/tag/v0.86.0) | CLI, modo preguntas, proveedor local compatible; es una versión publicada hace tiempo con dependencias fijadas. [Código Apache-2.0](https://github.com/Aider-AI/aider). | Conservar solo una prueba de laboratorio con servidor simulado. No adoptar esta versión para revisar el juego ni para producción. |
| [OpenCode 2.4.4](https://github.com/anomalyco/opencode/releases/tag/v2.4.4) | Tiene permisos por herramienta y directorio. La configuración del agente no sustituye el aislamiento del sistema. [Permisos](https://github.com/anomalyco/opencode/blob/dev/services/site/src/docs/content/permissions.mdx). | Candidato posterior si se requiere revisión de parches, en una copia separada y con permisos explícitos. No integrado. |
| [OpenHands 1.48.0](https://github.com/OpenHands/OpenHands/releases/tag/v1.48.0) | Ejecución de agentes con infraestructura de sandbox. El CLI legado no es la opción mantenida para uso local. [Documentación de sandbox](https://docs.openhands.dev/openhands/usage/sandboxes/docker). | Útil para tareas más grandes; no agrega valor suficiente al camino crítico de esta entrega. No integrado. |
| [Continue](https://github.com/continuedev/continue) | El repositorio principal anuncia que ya no se mantiene activamente y es de solo lectura. | No adoptar como nueva dependencia. |
| [FreeLLMAPI](https://github.com/tashfeenahmed/freellmapi) | Intermediario de modelos, no equipo de agentes. Ya existe un cliente de diagnóstico sintético opcional en esta rama. | No usar cuentas ni cuotas externas para esta prueba. |

## Integración hecha

`tools/online-review-pilot/aider-local.mjs` ejecuta Aider en modo preguntas
con uno de tres roles (red, móvil o QA) y cinco trazas inventadas. No lleva
el checkout como directorio de trabajo, ni pasa archivos del proyecto.
Utiliza un entorno explícito y temporal, no hereda PAT, claves de proveedores
ni tokens de despliegue, deshabilita automatismos de Git, comandos sugeridos,
telemetría y comprobación de versión, y no ejecuta la salida del modelo.
El único endpoint configurable por este adaptador es HTTP en loopback con
un modelo nombrado. El ejecutable y el servidor local aún deben ser de
confianza: estas medidas no son una frontera del sistema operativo ni
controlan lo que haga el gateway con una consulta. Ejecutar fuera de un
equipo con secretos y sin salida remota para pruebas reales de modelos.

## Pruebas de contrato

Se instaló el CLI de Aider 0.86.0 en un entorno desechable y el test usó un
servidor local simulado, no un modelo generativo. Se observó una solicitud
al endpoint local con los cinco casos sintéticos y ninguna herramienta de
escritura. Además, el test de proceso comprobó que señales ficticias de
credenciales inyectadas en el entorno padre no se heredan. Pasaron once
pruebas. Esto no evalúa la precisión del modelo ni certifica dependencias.

```sh
node --test tools/online-review-pilot/*.test.mjs
PB_AIDER_BIN=/ruta/absoluta/a/aider node --test tools/online-review-pilot/*.test.mjs
```

## Resultado del filtro de seguridad

Consulté [OSV](https://osv.dev/) con las 117 versiones instaladas del
entorno desechable. La base devolvió avisos tanto para Aider como para
dependencias fijadas. Es un cotejo de versiones, no evidencia de una
explotación en este piloto. Por eso este adaptador se conserva solo como
prueba y no tiene un punto de entrada de uso normal. No instalar esta
versión en un equipo con acceso al repositorio, Play, Render o claves.

Si ya hay un modelo local bajo control, usar el cliente por roles del
proyecto en su lugar: no instala Aider y no carga archivos del juego.
El servidor local debe tener un modelo explícito y sin fallback remoto.
No se ha probado la calidad de sus respuestas contra un modelo real.

```sh
node tools/online-review-pilot/review-team.mjs MODELO_LOCAL http://127.0.0.1:11434/v1
```

Solo la dirección del proyecto incorpora diffs revisados. Si una tarea
futura necesita acceso de escritura, usar un permiso separado, limitado a
esa rama, operación y vigencia. No transmitir claves de firma, cuentas
Play, tokens de Render ni un PAT amplio a un modelo/agente. El piloto no
necesita ninguno.
