# Fase 7: filtrar contactos antes de registrar impactos

En el motor Go compartido por el servidor y WebAssembly, un ataque descarta
primero a luchadores fuera de su caja. Solo los posibles impactos pasan al
registro de repetición. Para ataques simultáneos, se guarda una caja por fase
solo cuando se encola el primer impacto. No usamos caché entre fotogramas:
un KO, un cambio de pose o una corrección de rollback podrían invalidarla.

Se conservan cajas, bordes estrictos, orden de los luchadores y orden de
aplicación de daño. No cambian gravedad, salto, alcance, tiempos de ataques
ni formato de red. El motor local legado de TypeScript queda intacto.

## Comprobación

- Prueba directa: borde sin contacto, dos impactos en orden y no repetir
  daño de una fase, tanto en ataques normales como individuales.
- Repetición: 480 fotogramas por modo (2 y 8 luchadores); coincidencia del
  digest de todos los hashes de estado con la base `eda45cb`.
- Verificación adicional: `scripts/check-rollback-parity.sh` y
  `scripts/check-rollback-network.sh`.
- Compilación del backend, WebAssembly y frontend. Suites Go del motor y
  servidor, 113 pruebas frontend, 100/100 duelos por WebSocket y 2/2 duelos
  con dos navegadores en móvil emulado sobre servidor local.

## Medición acotada

Nativo x86-64, Go 1.26.8, mediana de cinco corridas de 250 ms por perfil.
El escenario ejecuta una fase activa por luchador, separados fuera de alcance.
`op` es la pasada de colisión de todos los luchadores, **no** un fotograma
completo. Estos datos no pronostican FPS ni ping en un Android físico.

| Luchadores | Ataque | Antes ns/op | Después ns/op | Asignaciones antes → después |
|---|---|---:|---:|---:|
| 2 | Normal | 187,6 | 182,0 | 2 → 2 |
| 2 | Individual | 297,4 | 151,1 | 6 → 4 |
| 8 | Normal | 5.737,0 | 804,1 | 120 → 8 |
| 8 | Individual | 7.591,0 | 624,5 | 80 → 16 |

Para reproducir: desde `engine`,
`go test -run '^$' -bench '^BenchmarkContactLocalitySeparated' -benchtime=250ms -count=5`.
Para comparar con la base, coloca únicamente el nuevo archivo de pruebas
en una copia del commit indicado y ejecuta el mismo comando.
