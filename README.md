# Folio mobile

Folio is a free document scanner, converter and editor for iPhone, iPad and Android. The Capacitor projects bundle the interface, fonts, PDF engine, conversion code and English and Portuguese OCR models. No Folio account or processing server is required.

## Try it

1. Install Node.js 22 or newer and run `npm ci`.
2. Run `npm test` to build the local web bundle and check the mobile resources and file export logic.
3. Run `npm run android` to open Android Studio, or `npm run ios` to open Xcode on a Mac. Each command runs `npm run sync` first. Choose a device and press Run.
4. For Android command-line builds, run `npm run sync`, then in the Android directory run `./gradlew assembleDebug` on macOS or Linux or `gradlew.bat assembleDebug` on Windows. The APK goes into `app/build/outputs/apk/debug/`.

Android builds use JDK 21, Android SDK 36 and the included Gradle wrapper. Use an up-to-date Android System WebView. iOS targets 17 and later. Use Xcode with Swift Package Manager and select your own development team for device builds. The project identifier is `app.folio.scanner`. Verify its availability before distribution. Signing keys and developer accounts are not included.

## On your phone

- Pick a mode and use the rear camera or import files. Tap the central Scan button from any main tab. Use Add pages in the editor for multi-page PDFs.
- Adjust edges, rotation, contrast, shadow removal and sharpening. Zoom in to inspect the result.
- Add form text and signatures, undo and redo strokes, redact private details and search for text across pages. Check OCR matches and replacement placement before sharing.
- Use Tools for merging, splitting, compression and text extraction. Convert includes Word, Excel, slides and images. Complex layouts and fonts may change during conversion.
- Export PDF, then choose a destination in the system share sheet. On iOS you can choose Save to Files. Android destinations depend on installed apps.

## Data

Folio uses local WebView storage. Installed copies and the browser version have separate libraries. Export important work before removing the app, resetting it or clearing data. Original imports and earlier copies may retain unredacted information. Check the exported copy before sharing. Shared files are staged in the app cache and scheduled for cleanup after one hour or on a later launch or resume. Files saved to other apps are managed by those apps.

## Development

Edit the shared scanner in `dist/` and native integrations in `native/`. The staging directory `www/` and platform copies of web assets are generated. Run `npm run sync` after changes. Third-party notices are bundled in `dist/lib/`. To exercise the browser version, serve `dist/` from localhost or HTTPS.

Before release, test real camera permissions, page detection, app backgrounding, airplane mode OCR, large exports, sharing and cancellation on both platforms. Check system bars, rotation, keyboard layout, persistence and Android Back. These checks require devices in addition to the automated tests.

## Optional GitHub builds

Under Actions, open **Build mobile app** and select **Run workflow**. Choose Android for a debug APK artifact or iOS for an unsigned simulator build check. Workflows run only when manually requested and use the repository owner's Actions allowance. A physical iPhone needs a separately signed build.

## Security checks

Run `npm ci`, `npm audit`, `npm test` and `npm run sync` after dependency changes. The npm audit covers the lockfile. The prebuilt libraries in `dist/lib/` and native build dependencies require separate review. Keep the Capacitor runtime packages on the same patched release and commit the regenerated Swift package reference.

Folio loads scripts and document engines from its own bundle. The Android file provider only serves the export cache and app-specific Pictures folder used by the camera picker. Test both on a device after changing provider paths. Office imports count expanded bytes as they stream, with a 4,096-entry limit. Spreadsheet import passes selected XML parts to ExcelJS and omits embedded media. For a document over these limits, save a smaller copy with fewer pages or sheets.

## Local stress testing

See [the stress suite](tests/stress/README.md) for synthetic document, editing, privacy, accessibility and export checks.
