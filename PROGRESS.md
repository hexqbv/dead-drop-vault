# Progress Log

## Done
- Initialized Git repository on `main` branch.
- Configured local repo user credentials (`Sagar`, `incrediblesagar77@gmail.com`).
- Configured remote tracking `origin` to `https://github.com/hexqbv/dead-drop-vault`.
- Created `.gitignore` and `README.md` stub.
- Pushed initial commit to `origin/main`.
- Documented agent rules in `AGENTS.md`.
- Scaffolded Expo TypeScript app, set name to "Dead Drop Vault" and slug to "dead-drop-vault", merged .gitignore.
- Configured Expo Router, navigation packages, folder structure (`src/{components,hooks,services,storage,theme,types}`), root layout, and entry screen.
- Added dark theme tokens (`src/theme/index.ts`) with near-black background, muted surfaces, accent, subtle text, danger colors, spacing, radii, font sizes, and applied background to root layout.
- Added Note type and categories (`src/types/note.ts`) with Note interface {id, title, tag, body, createdAt, updatedAt} and Field | Cue | Check-in | Code tags.
- Added AsyncStorage note CRUD layer (`src/storage/notes.ts`) with getNotes, saveNote, and deleteNote using a single typed JSON key and try/catch error handling.
- Implemented sample note seeding on first launch: seeds 4 sample notes (one per tag: Field, Cue, Check-in, Code) when the seeded flag is absent.
- Added settings storage module (`src/storage/settings.ts`) with typed defaults (sensitivity "medium", minGapMs 220, maxGapMs 1200, cooldownMs 800, requireSecondFactor true, autoLock "background") and get/update functions.
- Added comprehensive run instructions to README.md covering prerequisites, npm install, npx expo start, Expo Go on Android, and project structure.
- Added StatusPill component (`src/components/StatusPill.tsx`) reflecting locked/unlocked state with "LOCKED · SHAKE TWICE TO WAKE" and "UNLOCKED" status text.
- Added NoteCard component (`src/components/NoteCard.tsx`) displaying note title, categorized tag chip, timestamp, and masked body with placeholder bars/dots and reduced opacity when locked, and readable body when unlocked.
- Rendered note list on Vault screen (`app/index.tsx`) using FlatList, StatusPill, and NoteCard with default locked state, header displaying app name, pull-to-refresh, and empty state.
- Added lock state context (`src/hooks/LockContext.tsx`) providing isUnlocked, unlock(), lock(); wrapped RootLayout with LockProvider, wired Vault screen to context, and added temporary "Toggle lock (test)" button.
- Added Compose modal form (`app/compose.tsx`) with Title, tag selector, multiline Body, and Save/Cancel actions; added "+ New Note" button to Vault screen that is disabled with lock hint while locked.

## Blocked / notes
- Installed `@react-native-async-storage/async-storage` using `--legacy-peer-deps` due to react 19.3.0 / react-dom upstream peer constraints.
- Note: ~/wait.sh script does not exist; shell sleep timers are avoided per agent instructions to maintain efficient progress.

## Next
- Complete Phase 2 review and prepare Phase 3 (motion sensors, double-shake detection, biometric/PIN security).
