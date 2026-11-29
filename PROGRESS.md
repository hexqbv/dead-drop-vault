# Progress Log

## Summary
Successfully implemented Units 4 through 15 for the Dead Drop Vault React Native (Expo Router, TypeScript) application:
- Scaffolding and folder architecture established with dark-mode theme tokens.
- Complete Note and Settings persistence layers using AsyncStorage with seed data.
- Built core UI components: StatusPill and NoteCard with masked body (placeholder bars, dots, opacity) preventing sensitive data leaks while locked.
- Interactive Vault screen connected to LockContext with pull-to-refresh, test toggle button, and friendly empty state.
- Compose modal route with classification tag selector, form inputs, note updates, and note deletion.
- Motion analysis utilities, double-shake detection algorithm, and AppState-gated accelerometer sensor hook.

## Done
- Initialized Git repository on `main` branch with conventional workflow and agent guidelines.
- Scaffolded Expo TypeScript app (`dead-drop-vault`) and configured Expo Router navigation (`app/_layout.tsx`, `app/index.tsx`).
- Created modular folder structure (`src/{components,hooks,services,storage,theme,types}`).
- Added dark theme tokens (`src/theme/index.ts`) with near-black background, muted surfaces, accent, subtle text, danger colors, spacing, radii, font sizes, and applied background to root layout.
- Added Note type and categories (`src/types/note.ts`) with Note interface {id, title, tag, body, createdAt, updatedAt} and Field | Cue | Check-in | Code tags.
- Added AsyncStorage note CRUD layer (`src/storage/notes.ts`) with getNotes, saveNote, and deleteNote using typed JSON storage and try/catch error handling.
- Implemented sample note seeding on first launch: seeds 4 sample notes (one per tag: Field, Cue, Check-in, Code) when the seeded flag is absent.
- Added settings storage module (`src/storage/settings.ts`) with typed defaults (sensitivity "medium", minGapMs 220, maxGapMs 1200, cooldownMs 800, requireSecondFactor true, autoLock "background") and get/update functions.
- Added comprehensive run instructions to README.md covering prerequisites, npm install, npx expo start, Expo Go on Android, and project structure.
- Added StatusPill component (`src/components/StatusPill.tsx`) reflecting locked/unlocked state with "LOCKED · SHAKE TWICE TO WAKE" and "UNLOCKED" status text.
- Added NoteCard component (`src/components/NoteCard.tsx`) displaying note title, categorized tag chip, timestamp, and masked body with placeholder bars/dots and reduced opacity when locked, and readable body when unlocked.
- Rendered note list on Vault screen (`app/index.tsx`) using FlatList, StatusPill, and NoteCard with default locked state, header displaying app name, pull-to-refresh, and empty state.
- Added lock state context (`src/hooks/LockContext.tsx`) providing isUnlocked, unlock(), lock(); wrapped RootLayout with LockProvider, wired Vault screen to context, and added temporary "Toggle lock (test)" button.
- Added Compose modal form (`app/compose.tsx`) with Title, tag selector, multiline Body, and Save/Cancel actions; added "+ New Note" button to Vault screen that is disabled with lock hint while locked.
- Installed `expo-haptics` and wired note persistence in `app/compose.tsx` with light success haptic confirmation and navigation back; added `useFocusEffect` in `app/index.tsx` so the Vault list automatically refreshes when regaining focus.
- Implemented note editing: tapping note card while unlocked opens `app/compose.tsx` with pre-filled note fields; saving updates the existing note preserving createdAt and bumping updatedAt. Tapping while locked is disabled.
- Implemented note deletion: added danger-styled Delete Note button in edit mode of `app/compose.tsx` with Alert confirmation, storage deletion, warning haptic feedback, and return to Vault list.
- Added friendly empty state to Vault screen: displays a styled empty repository card with descriptive message, status-sensitive hint to create or unlock, and direct create note action button when unlocked.
- Created motion services utility (`src/services/motion.ts`) providing pure functions `magnitude`, `lowPass`, and `netDeviation` with doc comments.
- Created pure double-shake detector (`src/services/shakeDetector.ts`) with temporal window matching (`minGapMs`, `maxGapMs`, `cooldownMs`), sensitivity presets (Low: 0.9g, Medium: 0.6g, High: 0.4g), and settings defaults.
- Installed `expo-sensors` and created `src/hooks/useDoubleShake.ts`: subscribes to Accelerometer (~50ms update interval) strictly when AppState is 'active', unsubscribes when inactive/backgrounded or on unmount, runs samples through motion utils and ShakeDetector, and invokes onDoubleShake callback with current settings loaded.
- Created centralized haptics service (`src/services/haptics.ts`) exporting try/catch-wrapped `tick()`, `success()`, `warning()`, and `lock()`, and replaced direct Haptics calls throughout the app.
- Installed `expo-crypto` and `expo-secure-store`, created PIN service (`src/services/pin.ts`) exporting `hasPin()`, `setPin(pin)`, `verifyPin(pin)` with salted SHA-256 hash storage, 4-6 digit validation, and constant-time comparison.
- Installed `expo-local-authentication` and created biometrics service (`src/services/biometrics.ts`) exporting `isBiometricAvailable()` and non-throwing `authenticateBiometric()` with device fallback disabled.
- Built Unlock modal screen (`src/screens/UnlockScreen.tsx`) and route (`app/unlock.tsx`) featuring biometric trigger, PIN dots display, Pressable numeric keypad, initial PIN setup/confirmation flow, seamless fallback, and safe error handling.
- Refactored Vault and Compose screens into `src/screens/VaultScreen.tsx` and `src/screens/ComposeScreen.tsx`; `app/index.tsx` and `app/compose.tsx` now purely re-export them.
- Wired `useDoubleShake` in `src/screens/VaultScreen.tsx` (active while focused & locked) to open `/unlock` with tick haptic; replaced temporary toggle with dedicated Unlock button.
- Added AppState background listener to `LockContext` with counter-based `suspendAutoLock()` / `resumeAutoLock()` used around biometrics, and added auto-lock safe dismiss in `ComposeScreen`.
- Added idle-timeout auto-lock to `LockContext` supporting `30s`, `60s`, `background`, and `never` settings with non-blocking root touch responder reset, suspension during prompts, lock haptic on expiration, and countdown badge beside the UNLOCKED pill.
- Added compose draft persistence with debounced 400ms auto-saving to AsyncStorage, safe restoration only when unlocked for new notes, and draft clearing on save or explicit Discard.
- Built keyboard-safe compose layout in `ComposeScreen` with platform-specific `KeyboardAvoidingView`, `keyboardShouldPersistTaps="handled"`, action bar pinned above keyboard, and auto-wrapping growing body input.
- Added visible save status state machine (`idle` → `Saving…` → `Saved` → `Failed to save` with Retry Pressable), preserving drafts on failure without navigating away, and ensured `saveNote` rejects properly on invalid payload or write errors.
- Created cue fetch service (`src/services/cue.ts`) calling GET `https://dummyjson.com/quotes/random` with an 8s AbortController timeout, returning typed `{ ok: true, cue } | { ok: false, error }`, never throwing, sending no note data.
- Built `CueCard` component (`src/components/CueCard.tsx`) rendered in Vault FlatList header with loading, error/retry, quote/author states, and "+ Save as note" action (enabled when unlocked).
- Added AsyncStorage caching for the last successful cue with `fetchedAt`, immediate launch restoration from cache followed by network refresh, and offline indicator label in `CueCard`.
- Installed `@react-native-community/netinfo`, wired automatic cue re-fetching on foreground AppState active (throttled to at most once per 5 minutes), reconnect re-fetching when returning from offline, in-flight request deduplication, and list pull-to-refresh sync.

- Added Sensor & Security screen (`src/screens/SecurityScreen.tsx`) and route (`app/security.tsx`) with header back button, accessible from the Vault header button, structured with scrollable sections for Live Sensor, Gesture, Second Factor, and Auto-lock.

- Added Live Sensor X/Y/Z 3-decimal readout in `SecurityScreen.tsx` using `expo-sensors` Accelerometer, subscribed only while screen is focused (`useFocusEffect`) and `AppState === 'active'`, properly cleaned up on blur or unmount.

- Extended `ShakeDetector` with `getState()` returning `'Idle' | 'Spike' | 'Double-shake'`. Added live acceleration magnitude, net deviation from 1g baseline, visual gesture state badge, and detected double-shake counter to `SecurityScreen.tsx` using `motion.ts` and `shakeDetector.ts`.

- Added settings change subscription (`subscribeSettings`) in `src/storage/settings.ts`, wired `useDoubleShake` to sync sensitivity and detector thresholds live without app restart, and built Low / Medium / High sensitivity preset selector UI in `SecurityScreen.tsx`.

- Added bounded stepper controls in `SecurityScreen.tsx` for `minGapMs`, `maxGapMs`, and `cooldownMs` temporal tuning, plus a 'Reset to defaults' action, persisting changes to settings and applying them live to the double-shake detector.

- Added `requireSecondFactor` switch toggle in `SecurityScreen.tsx` with high-visibility security warning banner when disabled, and wired `VaultScreen.tsx` double-shake handler to unlock directly with success haptic when second-factor authentication is disabled.

- Added set and change PIN flow in `SecurityScreen.tsx` with dedicated modal, requiring existing PIN verification prior to changes, enforcing 4-6 digit boundaries, confirm step, masked dot feedback without leaking raw digits, and clear success/error state handling.

- Built 'Test unlock' flow in `SecurityScreen.tsx` orchestrating biometrics and PIN fallback verification, safely displaying structured results ('success' / 'cancelled' / 'failed') without altering vault lock status.

- Added auto-lock policy selector in `SecurityScreen.tsx` supporting 'Immediate on background', '30s', '60s', and 'Never while active' with live persistence and instantaneous application in `LockContext` via settings subscription.
- Removed header unlock button in `VaultScreen.tsx` so double-shake is the exclusive wake/unlock trigger; maintained lock toggle when unlocked and disabled state with hint on '+ New Note' while locked.
- Configured app metadata in `app.json` with Android package id `com.hexqbv.deaddropvault`, dark userInterfaceStyle, and added `eas.json` with internal distribution APK preview profile.
- Installed `expo-image-picker` with config plugin, added optional `imageUri` to `Note` and `NoteDraft`, built permission-gated photo attachment flow in `ComposeScreen.tsx` wrapped with auto-lock suspension, featuring clear rationale, settings redirect on denial, and stage preview with 'Use photo', 'Choose another', and 'Cancel'.
- Installed `expo-file-system`, created `attachments.ts` managing permanent document directory persistence (`attachments/<noteId>-<timestamp>.jpg`) vs temporary picker cache, wired attachment cleanup on photo removal and note deletion, and added `NoteCard` thumbnails with blurRadius plus dark overlay when locked, clear rendering when unlocked, and 'Photo unavailable' fallback.
- Installed `expo-notifications` with config plugin in `app.json`. Created `src/services/notifications.ts` managing notification channels, permission requests with rationale and settings fallback, notification cancellation, and scheduled check-in reminders with generic alerts ('Dead Drop Vault', 'Check-in reminder' - never note content).
- Added `notificationId` and `reminderOption` to `Note` and `NoteDraft`. Wired 'Check-in' reminder selector in `ComposeScreen.tsx` with auto-lock suspension around permission dialogs, rescheduling/cancellation of previous reminders, cleanup on note deletion, and in-app alert suppression handler for actively viewed notes.
- Built notification tap routing observer (`src/hooks/useNotificationObserver.ts`) handling cold start responses (`getLastNotificationResponseAsync`) and foreground/background response events (`addNotificationResponseReceivedListener`). If the vault is unlocked, navigates immediately to the related note in Compose; if locked, stores the pending note ID in `LockContext`, requires double-shake authentication to unlock, and automatically navigates to the note once unlocked.
- Configured suppression of check-in reminder banners/alerts when the user is actively viewing that specific note in Compose (`setCurrentlyOpenNoteId` / `handleNotification`). Ensured switching tags away from 'Check-in' clears `reminderOption` and cancels any scheduled reminder on save, and that deleting notes immediately cancels pending notification triggers.
- Authored comprehensive `README.md` and `BUILD.md` covering full project architecture, 3-screen layout + modals, double-shake sensor & security lifecycle, zero-backend privacy guarantees, local data layer, check-in reminders, cue fetching, testing/run commands, and EAS Preview APK build instructions.

## Blocked / notes
- Installed `@react-native-async-storage/async-storage`, `expo-sensors`, and other native Expo modules using `--legacy-peer-deps` due to React 19.3.0 / React-DOM upstream peer constraints.
- Pacing protocol strictly observed across all units via `~/pace.sh`.

## Status
- All 8 units fully implemented, verified, typechecked, and documented.
