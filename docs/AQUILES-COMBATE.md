# Aquiles · ajuste de combate Apex (60 Hz)

## 1. Identidad
Vanguardia de punta larga: estocada precisa, cruce comprometido y retorno
explosivo desde pared. **Furia de Tesalia** conserva su duración de 300 ticks,
el empuje reforzado y el talón vulnerable. La definitiva y el atlas no cambian.

## 2. Movimiento
Gravedad, saltos, dash y velocidad base siguen siendo los de Apex. El
**Salto del Pélida** usa la dirección horizontal mantenida al salir; si es
neutra, conserva la orientación. Sus velocidades iniciales son 6 en horizontal
y 22 hacia arriba (unidades del mundo por tick, antes de gravedad y frenado).
No cambia ningún control; tampoco compite con el atajo de la definitiva.

## 3. Kit actual
Los tiempos son preparación / ventana activa (abarca huecos entre fases) /
recuperación. Daño nominal: la suma previa a las reglas de combate; no
garantiza que todas las fases conecten. No se extiende la hurtbox ni se añade
armadura; las puntas de arma pueden quedar fuera del cuerpo vulnerable.

| Movimiento | Input | Nuevo (anterior) | Fases activas | Decisión táctica |
| --- | --- | --- | --- | --- |
| Talón de Ftía | Ligero neutro | 5/4/9 (6/3/9) · 6% | 6–7, 8–9 | Arranca antes; menos desplazamiento y daño para no pescar a distancia. |
| Marea mirmidona | Pesado neutro | 11/10/18 (11/9/14) · 10% | 12–14, 19–21 | Conserva punta y cruce. La primera caja baja de 194,36 a 173,72, y quedan cuatro ticks de hueco entre golpes. |
| Salto del Pélida | Salto + Pesado | 8/10/19 (9/10/17) · 11% | 9–11, 14, 17–18 | Gancho ascendente, salida dirigible y más recuperación si no conecta. |
| Anillo de bronce tesalio | Abajo + Pesado | 10/8/17 (9/7/15) · 11% | 11–12, 14–15, 17–18 | Conserva barridos delante y detrás; pierde amplitud y daño, no la Furia. |

Secuencia situacional: Talón a corta distancia → avance tras recuperación →
Marea como lectura del retroceso → subida con Pélida si el rival intenta
saltar. No es un combo garantizado ni tiene un cancel nuevo. Un rival que
se queda cerca después de Marea puede castigar la recuperación.

## 4. Regreso
- **Estándar:** Salto + Pesado, con dirección hacia el escenario si no se
  está tocando la pared. No cuesta barra. Funciona tras gastar los saltos.
- **Rebote:** en el aire, tocando una pared de la plataforma principal,
  mantener dirección hacia ella al activar el mismo especial. El luchador
  cambia de lado de ataque, se impulsa 8 hacia afuera y 24 hacia arriba;
  luego puede volver a dirigirlo hacia la plataforma. Las cajas del especial
  salen hacia fuera para disputar al rival que baja pegado a ese lado.
- **Coste:** el rebote gasta el mismo Salto del Pélida aéreo, no da invulnerabilidad
  ni un salto adicional y no atraviesa la plataforma. Puede interceptarse
  antes del tick 9 o castigarse durante los 19 ticks finales. El recurso
  se restablece al aterrizar, no al volver a tocar la pared.

## 5. Contrajuego y verificación
Esquivar la estocada antes del cruce deja 18 ticks de recuperación; anticipar
el rebote permite cubrir su salida exterior. La Furia no protege el talón.
No se introducen EX, agarre de borde ni Chase Dodge; esos serían sistemas
globales y desplazarían los controles actuales.

Las pruebas cubren ambos lados, giro sin pared, ausencia de invulnerabilidad,
consumo único en el aire, aterrizaje, reejecución determinista tras restaurar
el estado y activación de Furia. La paridad se compara entre Go y WebAssembly,
incluido el mismo catálogo de las cuatro acciones en TypeScript.
