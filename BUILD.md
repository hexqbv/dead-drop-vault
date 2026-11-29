# Build & Packaging Guide

This guide details how to build and generate standalone Android binaries (APK) for **Dead Drop Vault** (`com.hexqbv.deaddropvault`).

---

## 1. Prerequisites

- **Node.js**: v18.0.0 or higher
- **EAS CLI**: Expo Application Services command-line tool
  ```bash
  npm install -g eas-cli
  ```
- **Expo Account**: An active account on [expo.dev](https://expo.dev)

---

## 2. Configuration Overview

The project is configured with `eas.json` at the root directory:

```json
{
  "cli": {
    "version": ">= 12.0.0"
  },
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal"
    },
    "preview": {
      "distribution": "internal",
      "android": {
        "buildType": "apk"
      }
    },
    "production": {
      "android": {
        "buildType": "app-bundle"
      }
    }
  },
  "submit": {
    "production": {}
  }
}
```

- **App Package Identifier**: `com.hexqbv.deaddropvault`
- **Application Name**: Dead Drop Vault
- **Target Distribution Profile**: `preview` (produces installable `.apk` directly without requiring Google Play Store submission)

---

## 3. Cloud Build with EAS (Recommended)

1. **Log in to EAS**:
   ```bash
   eas login
   ```

2. **Configure project credentials**:
   ```bash
   eas project:init
   ```
   *(EAS will link your local project to your Expo account).*

3. **Trigger Android Preview APK Build**:
   ```bash
   eas build --profile preview --platform android
   ```
   - EAS will manage Android keystore generation and build dependencies in a clean cloud worker.
   - Once completed, the terminal will provide a download link and QR code to download the installable `.apk` file directly to your physical Android device.

---

## 4. Local Build (Android Studio / Native Toolchain)

To build locally on your development machine with the Android SDK installed:

1. **Generate native Android project**:
   ```bash
   npx expo prebuild --platform android
   ```

2. **Assemble release / preview APK**:
   ```bash
   cd android
   ./gradlew assembleRelease
   ```
   The resulting binary will be located at:
   `android/app/build/outputs/apk/release/app-release.apk`

3. **Or run with EAS Local Build**:
   ```bash
   eas build --profile preview --platform android --local
   ```

---

## 5. Security & Permission Notes for APK

- **Sensors**: Accelerometer access via `expo-sensors` requires no special Android manifest permissions.
- **Biometrics**: Uses `USE_BIOMETRIC` / `USE_FINGERPRINT` handled automatically by `expo-local-authentication`.
- **Photo Attachments**: Media library access managed by `expo-image-picker` with user rationale.
- **Local Notifications**: `POST_NOTIFICATIONS` and `SCHEDULE_EXACT_ALARM` handled via `expo-notifications`.
- **Storage**: Note payloads and attachments stay strictly on the local device filesystem (`FileSystem.documentDirectory`) and `SecureStore`. No backend is contacted.
