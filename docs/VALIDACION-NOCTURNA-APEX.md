# Apex: colisiones densas y estabilidad

Base de referencia: `eda45cb` (main). Punto de partida de la mejora:
`2102610` (fase 7, descarte espacial antes de registrar un impacto).
La rama de ensayo no cambia el motor local legado, el protocolo, los atlases,
el control táctil ni los parámetros de física o daño.

## Qué cambió

- Los ataques individuales encolan objetivos compactos que referencian
  a la fase (caja, daño, atacante y ataque original). No se crea un cierre
  por impacto. La cola crece cuando las fases simultáneas lo requieren.
- Se mantiene el orden original. La caja queda fija en la detección y
  la orientación se lee al aplicar el golpe, igual que antes: un
  impacto anterior puede girar o interrumpir al atacante.
- Las claves se construyen sin formato genérico y mantienen su texto,
  por lo que no cambia el estado guardado ni la prevención de golpes repetidos.

## Prueba reproducible

```sh
cd engine
go test -run '^TestContact(Locality|Density)' -count=1
GOMAXPROCS=1 go test -run '^$' -bench '^BenchmarkContactDensityFresh' \
  -benchmem -benchtime=240ms -count=5
```

Para probar main sin modificarlo, copiar únicamente los archivos
`match_contact_*_test.go` a una copia de `eda45cb` y ejecutar lo mismo.
Los ocho perfiles de estrés (2, 4 y 8 luchadores; normal e individual)
reproducen 16 estados con varias fases activas, impactos interrumpidos
y objetivos invulnerables. Sus huellas de estado, daño, orientación y
conteo de impactos coinciden con main. Dos replays más cubren 480 fotogramas.

## Resultado del laboratorio

Go 1.26.8, Linux x86-64, `GOMAXPROCS=1`. Medianas de cuatro series de
200 ms para main y fase 7, y cinco series de 240 ms para la candidata.
Una operación incluye rearmar y ejecutar **una pasada aislada**; no mide
el fotograma completo, la latencia de red ni el rendimiento físico.

| Perfil | Tipo | main µs/op | Fase 7 µs/op | Candidata µs/op | main → candidata allocs/op |
|---|---|---:|---:|---:|---:|
| Dos luchadores | Normal | 2,65 | 2,72 | 2,62 | 5 → 4 |
| Dos luchadores | Individual | 6,64 | 6,42 | 4,77 | 18 → 4 |
| Cuatro juntos | Normal | 8,85 | 8,83 | 8,03 | 25 → 18 |
| Cuatro juntos | Individual | 31,62 | 28,14 | 25,24 | 111 → 64 |
| Dos grupos de cuatro | Normal | 19,91 | 17,96 | 15,59 | 82 → 36 |
| Dos grupos de cuatro | Individual | 71,06 | 55,90 | 44,08 | 284 → 128 |
| Ocho juntos | Normal | 19,08 | 20,60 | 16,73 | 57 → 42 |
| Ocho juntos | Individual | 136,97 | 127,43 | 107,97 | 477 → 321 |

Se descartó una variante que repetía la caja y el daño en cada contacto:
crecía en memoria y tardaba más en los grupos densos. Los resultados
del caso separado de la fase 7 no se deben extrapolar a un combate completo.

## Certificación automatizada

- Go y WebAssembly: huellas de estado idénticas en los casos densos y en
  los replays de dos y ocho luchadores. Pasaron también las pruebas de
  paridad de rollback, tag y los 73 luchadores.
- 90 de 90 duelos por WebSocket en servidor local: conexión directa,
  retardo fijo, retardo variable, reconexión y flujos de revancha o selección.
- 20 de 20 salas Cumbre locales, 10 con 4 jugadores y 10 con 8, con red
  directa y retardo variable determinista. Todos los clientes recibieron
  confirmación de los inputs de cada asiento. En las 10 salas de ocho
  se confirmó la desconexión y el regreso al mismo asiento.
- Suites Go de motor y servidor y 112 pruebas web predeterminadas sin fallos.

Para reproducir la matriz Cumbre, construir el server Go e indicar su ruta
absoluta en `SERVER_BIN`. Ejecutar desde `frontend`:

```sh
PB_CUMBRE_RUNS=20 SERVER_BIN=/ruta/al/servidor \
  PB_CUMBRE_REPORT=/tmp/apex-cumbre.json npm test -- tests/online.cert.test.ts
```

Estas pruebas simulan retardo de entrega; no representan una red celular,
cambio de antena, ni el rendimiento de Render.

## Antes de publicar

La comprobación en Android físico sigue siendo un paso separado. En el teléfono, comparar
los p50/p95 del intervalo de fotogramas, el tiempo de dibujo, el RTT y los
cortes con dos jugadores, una vez por Wi-Fi y una vez por datos. No fusionar
ni desplegar solo por el microbenchmark.
