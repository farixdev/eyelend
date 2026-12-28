# Releasing

## Android signing key (once)

Without your own key, builds use Android's debug key. They install fine, but Google Play rejects them, and later updates must be signed with the same key. Create a key and keep it, and its password, somewhere safe:

```bash
keytool -genkey -v -keystore mobile/android/eyelend.jks -keyalg RSA -keysize 2048 -validity 10000 -alias eyelend
```

Then create `mobile/android/key.properties` (ignored by Git):

```
storeFile=eyelend.jks
storePassword=...
keyAlias=eyelend
keyPassword=...
```

## Build

```bash
bash camera/build.sh
cd mobile && flutter build apk --release --split-per-abi --target-platform android-arm,android-arm64
cd ../desktop && npm run dist
```

Upload `desktop/dist/Eyelend-Setup-*.exe` and the APK files from `mobile/build/app/outputs/flutter-apk/` to a GitHub release at `farixdev/eyelend`. The desktop app's "Get the phone app" button opens the website's download page.

Name the files as in `website/lib/site.ts`, change `VERSION` there, and add `SHA256SUMS.txt`.

The installer is not code-signed, so Windows SmartScreen warns on first run. A code-signing certificate removes the warning.
