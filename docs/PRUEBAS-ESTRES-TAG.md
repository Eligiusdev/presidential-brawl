# Pruebas de estrés · Duelo 3v3 móvil

Fecha: 3 de diciembre de 2026. Alcance: 3v3 local de Presidential Brawl: Apex Edition. Se ejecutó el cliente de producción (Vite + Go/Wasm) en Chromium emulando un Pixel 7, con WebGL por software. Las 100 partidas de la primera tanda se repartieron entre cuatro contextos simultáneos, cinco escenarios de 20. Cada ejecución recorre los menús reales y arranca una instancia nueva del combate. No es una medición de Android físico ni del RTT en Render.

## Tanda principal: 100 ejecuciones antes de corregir la pérdida de toques

| Escenario | Ejecuciones | Pasaron | Fallaron | Arranque p50 / p95 (ms) | Entrada hasta estado visible p50 / p95 (ms, n) | Intervalo de cuadros p50 / p95 (ms) |
|---|---:|---:|---:|---:|---:|---:|
| Asistencia y relevo táctiles | 20 | 12 | 8 | 3245 / 5743 | 90 / 389 (12) | 33,3 / 183,3 |
| Editar cruceta y girar durante una pulsación | 20 | 20 | 0 | 3318 / 7119 | — / — (0) | 66,7 / 250 |
| Dos mandos emulados: ataque, asistencia de J2 y pausa | 20 | 12 | 8 | 4354 / 6563 | 104 / 3043 (12) | 16,7 / 233,3 |
| Tecla reasignada después de pausar | 20 | 20 | 0 | 4179 / 6575 | 21 / 125 (20) | 16,7 / 250 |
| Atlas de Kennedy: normal, 404 temporal, 404 persistente e imagen corrupta | 20 | 20 | 0 | 3549 / 6234 | — / — (0) | 16,7 / 283,4 |
| **Total** | 100 | 84 | 16 | 3921 / 6755 | 64 / 1050 (44) | 16,8 / 250 |

- **Arranque:** desde la pulsación de «Empezar duelo» hasta que el lienzo está visible. La respuesta incluye el sondeo del navegador de pruebas; solo se muestran las ejecuciones completas que capturaron la métrica. Los percentiles usan rango más cercano.
- **Cuadros:** 15 intervalos de `requestAnimationFrame` en cada ejecución aprobada (1260 muestras). Hubo 0 excepciones JavaScript no controladas en la tanda. El render por software y la concurrencia elevan los tiempos; estos números no certifican FPS en teléfonos reales.
- **Prueba del arnés:** un piloto previo mezcló las teclas personalizadas de una prueba con otra. Se aisló el almacenamiento por ejecución antes de contar las 100.

### Incidencias de la tanda
- **Asistencia táctil:** 6. Ejecuciones 6, 31, 71, 76, 91, 96.
- **Asistencia del segundo mando:** 8. Ejecuciones 8, 13, 33, 38, 68, 78, 83, 98.
- **Relevo táctil:** 2. Ejecuciones 41, 56.

Los tiempos de espera indican que la prueba no observó el estado esperado. No se atribuyen todos a una causa única. En una repetición de baja concurrencia, 8/8 casos táctiles y de mando terminaron correctamente. El juego normal y el respaldo de Kennedy se verificaron por separado mediante los estados visibles del personaje.

## Falla reproducida y corrección verificada

Se impuso una pausa de 275 ms entre el fin del toque y el siguiente cuadro. La traza confirmó que el toque había terminado. Antes, el juego descartaba la orden por superar 150 ms sin haber tenido siquiera una oportunidad de simularla. Ahora se intenta procesar una vez después de una pausa del navegador; el límite corto se aplica si el motor realmente está congelado. Pausar, perder foco o girar siguen limpiando la entrada pendiente.

Una repetición de diagnóstico también mostró que tres toques de la prueba con dos contextos simultáneos tardaron más de 300 ms en liberar el puntero y se interpretaron como relevos. No se contaron como repeticiones válidas de un toque corto. La prueba dirigida final se hizo con un solo navegador y despachando el toque corto antes de imponer el retraso de cuadro. Se conservó el mismo elemento del botón después de un relevo y los clics procedentes de un puntero ya procesado no generan una segunda orden.

| Prueba | Pasaron |
|---|---:|
| Toque con pausa de 275 ms, antes | 0/3 |
| Mismo estímulo, después | 10/10 |
| Verificación final de cinco escenarios, después | 5/5 |

Las pruebas de código del cliente y las pruebas integradas locales (100) pasaron en la versión corregida. Adicionalmente se ejecutaron 30 casos del motor para recuperación de estado, pérdida/jitter simulados y costo de rebobinado; pasaron los 30. En los diez escenarios TCP simulados, cada uno terminó con el mismo estado final tras 52 correcciones y seis reinicios autoritativos. No equivale a medir redes Wi-Fi/4G reales.

## Qué corregir después

1. **Rastrear la entrada hasta el cuadro.** Registrar marcas distintas para entrada recibida, orden aceptada o descartada, paso de simulación y primer cuadro visible. Así se distinguen pérdidas reales de una animación breve que el test no observó. Repetir el lote de 100 sobre la versión corregida antes de subirla a producción.
2. **Cargar por etapas y bajar presión del render.** Medir Wasm, carga de sprites y subida a GPU por separado. Preparar primero los titulares y la primera asistencia, manteniendo arte de respaldo, y probar una calidad adaptativa que reduzca efectos sin recortar controles ni HUD.
3. **Validar dos teléfonos y un mando real.** Comparar Wi-Fi y datos con la misma sala, medir ping, cuadros y confirmación de la entrada por separado. Ver `PRUEBA-MOVIL.md`. El sondeo de mandos puede no captar una pulsación que empieza y termina entre dos lecturas; comprobar con trazas antes de cambiar el umbral.

## Repetición

Con el cliente de producción y su Wasm servidos en la URL de prueba, instalar `playwright-core` en el entorno de pruebas y lanzar:

```bash
PB_CHROME=/ruta/chromium PB_PLAYWRIGHT=/ruta/node_modules/playwright-core PB_URL=http://127.0.0.1:8290/presidential-brawl/ PB_WORKERS=4 PB_RUNS_PER_CASE=20 PB_REPORT=/tmp/pb-tag-stress.json node scripts/stress-tag-browser.cjs
```

Para activar la pausa artificial: `PB_SCENARIOS=touch PB_TOUCH_STALL_MS=275 PB_RUNS_PER_CASE=10`. El JSON conserva los resultados y los intervalos por intento.
