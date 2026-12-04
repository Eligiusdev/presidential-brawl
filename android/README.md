# Presidential Brawl para Android (TWA)

La app utiliza Android Browser Helper y abre la PWA existente
(`https://eligiusdev.github.io/presidential-brawl/launch.html`) sin duplicar
el motor Go/WebAssembly, el render ni los recursos en un WebView. El primer
arranque necesita acceso al sitio HTTPS y un navegador compatible. Sin dominio
verificado el navegador puede mostrar una pestaña personalizada con su barra.
Si en otro momento se necesita un primer arranque completamente offline,
habrá que empaquetar recursos localmente; este wrapper no lo garantiza.

## Compilar un AAB de prueba local

- JDK 17 o 21, [Gradle 8.13](https://gradle.org/releases/) y
  [Android SDK](https://developer.android.com/tools/sdkmanager).
- Instalar `platforms;android-36` y `build-tools;36.0.0` con el SDK Manager,
  aceptar las licencias y exportar `ANDROID_HOME`.
- Desde la raíz: `bash android/build-aab.sh`. Opcionalmente
  `GRADLE_BIN=/ruta/a/gradle` si no se instaló en PATH.
- El bundle `android/app/build/outputs/bundle/release/app-release.aab`
  queda **sin firmar**. No se guarda ni se usa una clave de producción.
  Un AAB no se instala directamente; para una prueba local usar
  `gradle -p android :app:assembleDebug` y un dispositivo/emulador Android
  (el APK debug no sirve para Play). Validar bundle mediante
  [bundletool](https://developer.android.com/tools/bundletool) por separado.
- Gradle 8.13, AGP 8.13.2, Android Browser Helper 2.8.0, API objetivo 36
  ([requisito Play](https://developer.android.com/google/play/requirements/target-sdk)),
  mínimo 24. El proyecto no declara permisos peligrosos, notificaciones, SDK de
  anuncios ni facturación. Verifica el manifiesto **fusionado** y la ausencia de
  bibliotecas ELF `.so` en el AAB; Wasm descargado por el navegador no es una
  biblioteca ELF Android. Si se añade código nativo, volver a certificar
  [compatibilidad con 16 KB](https://developer.android.com/guide/practices/page-sizes).

## Antes de usar Play

1. Confirmar `com.eligiusdev.presidentialbrawl` como ID definitivo y libre.
   Después del alta no cambiarlo. Incrementar `versionCode` con cada subida.
2. La persona responsable configura Play App Signing y firma el AAB de carga
   fuera del repositorio. No publicar ni compartir certificados privados,
   claves de carga, contraseñas, archivos keystore ni credenciales de Play.
3. Usar **la huella SHA-256 del certificado de firma de la app de Play**, no
   la clave de carga ni la debug, en una copia de `assetlinks.example.json`.
   Si se prueba un APK instalado localmente, requiere su propia asociación
   para validar TWA; no se debe publicar confianza para un certificado debug.
4. Publicar el archivo real como
   `https://eligiusdev.github.io/.well-known/assetlinks.json`, 200 sin
   redirecciones y JSON. No sirve un archivo en
   `/presidential-brawl/.well-known/`. Si no se controla la raíz del dominio
   actual, usar un dominio propio para el juego y cambiar el origen y la
   ruta en `app/build.gradle` y el origen en `app/src/main/res/values/branding.xml` **antes** de generar un bundle definitivo.
5. Validar en Android real app instalada desde un canal de prueba: abre sin
   barra de navegador, regreso a inicio, dos duelos, rotación, pausa,
   controles, actualización de PWA y pérdida de red. Este wrapper no
   sustituye la ficha de tienda, privacidad, clasificación ni demás formularios
   verificados en Play Console.

Guía oficial de [Trusted Web Activities](https://developer.android.com/develop/ui/views/layout/webapps/guide-trusted-web-activities-version2).
