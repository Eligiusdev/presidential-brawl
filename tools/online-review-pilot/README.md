# Piloto de revisores para PBrawl

Tres órdenes distintas, cinco casos **inventados** y los mismos datos para
todos: revisar red y rollback, revisar cuadros y respuesta local, y diseñar
pruebas. Se pueden emitir las tarjetas sin Internet ni credenciales:

```sh
node --test tools/online-review-pilot/*.test.mjs
node tools/online-review-pilot/packet.mjs red   # también: movil, qa
```

## Criterio para juzgar una revisión

- A: aumenta el tiempo de ida y vuelta y de confirmación, con cuadros
  estables. B: aumentan intervalos de cuadro y demora visual, con RTT estable.
- C: empeoran red y cuadros. D: una lectura no permite estimar percentiles ni
  atribuir causas. E: demora el primer cuadro del toque sin empeorar RTT ni
  cadencia. E no demuestra cuál parte del cliente introduce la demora.
- Cada hallazgo debe indicar métrica, valor en ms y una prueba que podría
  invalidarlo. No cuentan las sugerencias genéricas ni la conclusión de que
  el proveedor, el teléfono, Render o el lenguaje causaron el atraso sin
  evidencia. Las etiquetas son expectativas del ejercicio sintético, no
  diagnósticos medidos.

## Ruta opcional a un gateway propio

`ask-local.mjs` usa únicamente HTTP directo a `127.0.0.1`, sin redirecciones,
con un modelo explícito. El paquete es fijo: no lee el proyecto, archivos de
usuario, trazas reales ni da herramientas de escritura al revisor. La clave
unificada se obtiene de `PB_REVIEW_GATEWAY_KEY`; no se imprime ni se incorpora
a los mensajes. El comando usa Node 20+ y un gateway compatible ya configurado:

```sh
node tools/online-review-pilot/ask-local.mjs red NOMBRE_DEL_MODELO http://127.0.0.1:3001/v1
```

Aunque la primera conexión es local, el gateway puede reenviar la consulta
a un proveedor. Para una evaluación privada, configúralo con un modelo
ejecutado localmente, sin fallback remoto. Para comparar modelos, registra
el modelo solicitado y el reportado y no puntúes como si fueran el mismo si
difieren. El test de integración usa un gateway simulado: no instala ni
configura FreeLLMAPI real. Ninguna respuesta del gateway se ejecuta.

Cambios para PBrawl se validan en un servidor local y una rama de prueba. El
piloto no agrega IA al juego, no autoriza despliegues ni reemplaza las
mediciones de dos teléfonos físicos.
