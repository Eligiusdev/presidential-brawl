# Primera verificación del candidato Android · 4 dic 2026 UTC

Árbol de código publicado: [61d66ee](https://github.com/Eligiusdev/presidential-brawl/commit/61d66eebc6af80993cf52f2fa8ac5084e39c19ce).
Main, Pages, Render y Play se dejaron intactos.

- **Arranque:** reproduje en Chromium con perfil Pixel 7 que retrasar la
  imagen de portada dejaba ver el combate de demostración. En el candidato
  la portada pintó opaca desde el HTML y mantuvo el canvas oculto.
  Pasaron 5 escenarios en el build exacto de GitHub Pages: arranque frío
  con arte demorado, recarga con caché anterior, menú de combate, regreso
  de una pelea local y launcher antiguo sin conexión.
- **Validación web:** 4 pruebas del verificador de lanzamiento aprobaron.
  El verificador estricto confirmó 30 archivos del shell y Wasm de 4.637.491 B
  para esta revisión. El equipo frontend ejecutó 107 pruebas aprobadas y
  una opcional omitida sobre la corrección.
- **Android:** AAB de release **sin firma de carga**, 3.576.926 B, SHA-256
  `0231c97a7c9ce1b38774b556fe00f0cd139c77735e032ef3ebf8ba4776972a82`.
  Pasó `bundletool validate` 1.18.3; API objetivo 36, mínima 24 y sin
  bibliotecas nativas ni permisos peligrosos. El empaquetado es una TWA:
  apunta a la web existente y no contiene el juego actualizado en su
  interior. No se instaló ni se subió a Play.
- **Origen:** el launcher web respondía 200 y la ruta raíz requerida
  `/.well-known/assetlinks.json` respondía 404. La TWA inmersiva necesita
  un origen HTTPS bajo control y la huella pública del certificado de firma
  Play. Una instalación o una compra de dominio no se hicieron.

## Continuación

1. Certificar otra vez los 100 arranques locales y 100 duelos online con
   el candidato integrado, no solo con el refinamiento de red previo.
2. Preparar la ficha sin login, anuncios ni compras, con política de
   privacidad, decisiones de moderación/apodos, clasificación e inventario
   de derechos de arte y similares. La coincidencia TWA y la instalación
   física de Android todavía están por confirmar.
3. Confirmar si Producción ya está habilitado en Play Console. Si se exige
   el test cerrado de 12 personas y 14 días, priorizar el canal de pruebas.
4. No sustituir el motor para este lanzamiento. Separar en otro experimento
   la prueba Unity/Godot con replay idéntico en dos teléfonos.

Véanse [operación Android](../android/README.md),
[requisitos de Play](PLAY-STORE-READINESS.md) y [QA](QA-LANZAMIENTO-PBRAWL.md).
