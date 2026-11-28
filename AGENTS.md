# Agent Rules & Guidelines

1. **Commit Frequency**: Commit immediately after each unit of work finishes and the app still compiles, one commit per unit, never batch.
2. **Commit Messages**: Use conventional commit messages (`feat:`, `fix:`, `chore:`, `docs:`, `style:`).
3. **Push Frequency**: Push after every commit.
4. **Git History**: Never force-push or rewrite history; never backdate commits.
5. **Dependencies & Architecture**: No backend, no extra dependencies beyond what the task names.
6. **Screen Scope**: 3 screens only: Vault, Compose modal, Sensor & Security.
7. **Failure Handling**: If a task fails, do not commit broken code: log the problem in `PROGRESS.md`, commit only that log, and continue with the next task.
8. **Autonomous Decision Making**: Never stop to ask the user questions, make the simplest reasonable choice and note it in `PROGRESS.md`.
9. **Single Unit Per Prompt**: Do exactly ONE unit of work per user prompt, then commit, push, and STOP; never start another unit unprompted.
10. **Commit Integrity & Timestamps**: Never alter commit dates (no `GIT_AUTHOR_DATE` or `GIT_COMMITTER_DATE`, no amend or rebase to change dates) and never force-push.
11. **Allowed Dependencies**: Allowed new dependencies only are expo-haptics, expo-sensors, expo-crypto, expo-secure-store, expo-local-authentication, expo-image-picker, expo-file-system, expo-notifications, @react-native-community/netinfo, jest-expo.
12. **Platform & Package Scope**: No backend, no `expo-blur`, Android package id `com.hexqbv.deaddropvault`.
13. **Typecheck Verification**: Run `npx tsc --noEmit` before every commit and fix errors.
14. **Backend & Network**: No backend of our own, and the only network call is a public read-only API for a "cue of the day" that must never send note data.
15. **Screen Organization**: New screen UI goes in `src/screens/` and `app/` route files only re-export them.
16. **React Native UI Patterns**: Use Text, Pressable, FlatList and KeyboardAvoidingView correctly, with no visible string outside `<Text>` and no web-style patterns.
17. **System Dialogs & Auto-lock**: Any system dialog or picker (biometric prompt, permission request, image picker) must not trigger an auto-lock mid-flow.
18. **Permission Handling**: Every permission request must handle granted, denied and revoked without crashing.
