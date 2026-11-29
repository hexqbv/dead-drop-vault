# Dead Drop Vault

> Minimalist dark-mode field-note vault: notes stay masked until a physical double-shake wake gesture plus biometric/PIN authentication.

Dead Drop Vault is an air-gapped, privacy-first mobile field notebook engineered for high-security environments. All notes, attachments, and configurations remain strictly localized on the device.

---

## Architecture Overview

Dead Drop Vault is structured around an offline-first, client-only architecture with zero backend infrastructure:

```text
dead-drop-vault/
├── app/                      # Expo Router navigation (pure route re-exports)
│   ├── _layout.tsx           # Root provider stack, status bar & notification routing
│   ├── index.tsx             # Re-exports VaultScreen
│   ├── compose.tsx           # Re-exports ComposeScreen (modal)
│   ├── unlock.tsx            # Re-exports UnlockScreen (modal)
│   └── security.tsx          # Re-exports SecurityScreen
├── src/
│   ├── components/           # UI elements (NoteCard, StatusPill, CueCard)
│   ├── hooks/                # Custom hooks (LockContext, useDoubleShake, useNotificationObserver)
│   ├── screens/              # Core screen implementations (Vault, Compose, Unlock, Security)
│   ├── services/             # Native abstractions (biometrics, pin, haptics, motion, attachments, notifications, cue)
│   ├── storage/              # Local persistence layers (AsyncStorage, SecureStore)
│   ├── theme/                # Global dark-theme design tokens
│   └── types/                # TypeScript interfaces (Note, Settings, etc.)
├── assets/                   # App icons, splash screens, and adaptive vectors
├── BUILD.md                  # Detailed EAS build & APK packaging documentation
├── eas.json                  # EAS Build profile configuration
└── package.json              # Project dependencies and script definitions
```

### The 3-Screen Layout (+ Modals)
1. **Vault Screen (`src/screens/VaultScreen.tsx`)**:
   - The central command dashboard.
   - Default state is **LOCKED**: note bodies are obfuscated with redacted placeholder bars and photo attachments are deeply blurred behind a dark overlay.
   - Physical **double-shake gesture** acts as the exclusive wake trigger to initiate authentication.
   - Displays real-time operational status, idle lock countdown timers, pull-to-refresh note synchronization, and public "Cue of the Day".
2. **Compose Screen (`src/screens/ComposeScreen.tsx` - Modal)**:
   - High-security field note editor supporting classification tags (`Field`, `Cue`, `Check-in`, `Code`).
   - Debounced draft persistence (restored only when unlocked).
   - Media library photo attachment with user permission handling, staging preview, and persistent file isolation.
   - Scheduled local check-in reminders for `Check-in` notes with in-app alert suppression when the note is actively open.
   - Automatically dismisses if the vault locks mid-composition.
3. **Sensor & Security Screen (`src/screens/SecurityScreen.tsx`)**:
   - Diagnostic and configuration cockpit.
   - Live 3-axis accelerometer telemetry (X, Y, Z readout in real time).
   - Live gesture state badge (`Idle` → `Spike` → `Double-shake`) and net deviation analysis from the 1g gravity baseline.
   - Real-time gesture sensitivity calibration (`Low`, `Medium`, `High`) and temporal window stepper tuning (`minGapMs`, `maxGapMs`, `cooldownMs`).
   - Second-factor authentication toggle (`Biometrics / PIN`) and PIN change manager.
   - Configurable auto-lock policy (`Immediate on background`, `30s`, `60s`, `Never while active`).
4. **Unlock Modal (`src/screens/UnlockScreen.tsx` - Modal)**:
   - Authenticates biometric credentials (Fingerprint / Face Unlock via `expo-local-authentication`).
   - Keypad-driven PIN entry with salted SHA-256 hash comparison stored securely in `expo-secure-store`.

---

## Sensor & Security Lifecycle

```
[Phone Motion] ──> [Accelerometer (~50ms)] ──> [Low-pass Filter & Deviation]
                                                        │
                                                        ▼
                                             [Double-Shake Detector]
                                                        │
                      ┌─────────────────────────────────┴─────────────────────────────────┐
                      ▼                                                                   ▼
       [Require 2nd Factor: True]                                         [Require 2nd Factor: False]
                      │                                                                   │
                      ▼                                                                   ▼
           [Open Unlock Modal]                                                  [Direct Unlock]
             ├── Biometrics                                                               │
             └── Salted PIN (SecureStore)                                                 │
                      │                                                                   │
                      └───────────────────────────────┬───────────────────────────────────┘
                                                      ▼
                                            [Vault State: UNLOCKED]
                                            - Unmasks note content & photos
                                            - Enables "+ New Note"
                                            - Starts Idle Lock Countdown
```

1. **Double-Shake Wake Trigger**:
   - Monitored continuously while the Vault is focused and active.
   - Uses `magnitude = sqrt(x^2 + y^2 + z^2)` minus 1.0g gravity baseline to extract pure user agitation.
   - Filters out incidental jitter through a multi-stage time window (`minGapMs`, `maxGapMs`, `cooldownMs`).
2. **Biometric & Salted-PIN Verification**:
   - Evaluates hardware biometric capability and enrollment. Falls back seamlessly to PIN.
   - PINs (4 to 6 digits) are never stored in plaintext: salted with a random cryptographic token and hashed via SHA-256 in `SecureStore`.
   - Verified using constant-time comparison to protect against side-channel timing attacks.
3. **Auto-Lock Defense**:
   - Locks instantaneously whenever the app transitions to `background`.
   - Integrated touch listener continuously tracks user interaction to enforce 30s/60s idle countdown timeouts.
   - System prompts (biometrics, image pickers, permission requests) leverage a balanced `suspendAutoLock` / `resumeAutoLock` counter to avoid auto-locking mid-action.

---

## Data Layer & Privacy

- **Zero-Backend Guarantee**: The application contains no custom backend, no analytics tracking, and no external data sync.
- **Encrypted Local Storage**:
  - Notes and settings stored locally using `AsyncStorage`.
  - PIN salt and hash kept in hardware-backed `SecureStore`.
- **Photo Attachments**:
  - Image files chosen from the gallery are cloned into permanent app document storage (`FileSystem.documentDirectory/attachments/`).
  - Automatically deleted from storage when a note is removed or photo is unattached.
  - Rendered with `blurRadius={24}` and a dark overlay while the vault is locked.
- **Local Check-in Reminders**:
  - Scheduled via `expo-notifications` for `Check-in` tagged notes (`In 1 hour` or `Tomorrow 9:00`).
  - Generic notification headers (`"Dead Drop Vault"`, `"Check-in reminder"`): **never leaks note titles or payload data in system alerts**.
  - Tapping a notification while locked requires physical double-shake unlock before opening the note.
  - Automatically suppresses in-app notification alerts if the note is already open in the editor.
- **Operational "Cue of the Day"**:
  - The only network call permitted in the entire app is a read-only public GET request to `https://dummyjson.com/quotes/random`.
  - Isolated: transmits zero note or user parameters.
  - Protected with an 8-second `AbortController` timeout and local `AsyncStorage` caching with offline indicator.
  - Background re-fetch is throttled to at most once every 5 minutes and reconnects on network recovery via `@react-native-community/netinfo`.

---

## Getting Started

### Prerequisites
- **Node.js**: v18.0.0 or later
- **Physical Device / Emulator**: Android device running Expo Go, or an Android Virtual Device (AVD).

### Installation
```bash
git clone https://github.com/hexqbv/dead-drop-vault.git
cd dead-drop-vault
npm install --legacy-peer-deps
```

### Typecheck Verification
```bash
npx tsc --noEmit
```

### Running Locally
```bash
npx expo start
```
Scan the QR code with **Expo Go** on Android to launch the application.

---

## Building Standalone APK

Dead Drop Vault is configured for standalone Android builds (`com.hexqbv.deaddropvault`).

To generate an installable Preview APK using Expo Application Services:
```bash
# Install EAS CLI
npm install -g eas-cli

# Run Preview APK build
eas build --profile preview --platform android
```
For detailed APK packaging options, keystores, and local build commands, see [BUILD.md](file:///Users/sagarmangla/Desktop/Projects/dead-drop-vault/BUILD.md).
