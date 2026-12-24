# Android Studio APK Build Guide (SGPI Portal)

Your web app is fully configured with **Capacitor Android** inside the `android/` folder. It supports hardware back button handling, native status bar light/dark theme syncing, safe-area insets for notches and gesture bars, splash screen, and cross-origin API/cookie support.

## Quick Steps to Build the `.apk` in Android Studio

1. **Install prerequisites on your PC:**
   - Node.js (v20+)
   - Android Studio (latest stable) with Android SDK installed

2. **Point the APK to your live backend server:**
   Create a `.env` file in the project root (or set in your shell) before building:

   - **Option A — Bundled APK (fast startup, works offline for UI & calculators):**
     ```env
     VITE_API_BASE_URL=https://YOUR-LIVE-APP-URL
     ```
     Then run:
     ```bash
     npm install
     npm run build:android
     ```

   - **Option B — Live Hosted WebView (web updates appear in the APK immediately without rebuilding):**
     ```bash
     CAP_SERVER_URL=https://YOUR-LIVE-APP-URL npx cap sync android
     ```

   > Make sure your backend server has HTTPS enabled and allows `https://localhost` in CORS (already enabled in `server.ts`).

3. **Open in Android Studio & Build APK:**
   - Run `npm run cap:open` (or open Android Studio → **Open** → select the `android/` folder).
   - Wait for **Gradle Sync** to finish.
   - To create an installable APK:
     - Top menu: **Build → Build Bundle(s) / APK(s) → Build APK(s)** (for testing/sharing)
     - Or **Build → Generate Signed Bundle / APK...** (for release APK)
   - Your APK file will be saved at:
     `android/app/build/outputs/apk/debug/app-debug.apk`

4. **Install on any Android phone:**
   Copy `app-debug.apk` to your phone, tap it, allow "Install unknown apps", and open **SGPI Portal**.
