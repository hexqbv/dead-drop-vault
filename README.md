# Dead Drop Vault

Minimalist dark-mode field-note vault: notes stay masked until a double-shake wake plus biometric/PIN unlock.

## Prerequisites
- **Node.js**: v18.0.0 or later (LTS recommended)
- **Package Manager**: npm or yarn
- **Expo Go App**: Installed on your physical Android (or iOS) device via Google Play Store / Apple App Store, or an Android emulator / iOS simulator.

## Installation
Clone the repository and install dependencies:
```bash
git clone https://github.com/hexqbv/dead-drop-vault.git
cd dead-drop-vault
npm install --legacy-peer-deps
```

## Running the App
Start the Expo development server:
```bash
npx expo start
```

### Expo Go on Android
1. Open the **Expo Go** app on your Android device.
2. Ensure your phone and development machine are connected to the same Wi-Fi network (or use Tunnel mode with `npx expo start --tunnel`).
3. Tap **Scan QR code** in Expo Go and scan the QR code displayed in your terminal.
4. The JavaScript bundle will compile and the app will launch directly in dark mode.

## Project Structure
```text
dead-drop-vault/
├── app/                  # Expo Router file-based screens and routes
│   ├── _layout.tsx       # Root layout configuring theme, navigation & lock context
│   ├── index.tsx         # Vault screen (note list, status pill, search/compose trigger)
│   └── compose.tsx       # Compose note modal
├── src/
│   ├── components/       # Reusable UI components (StatusPill, NoteCard, etc.)
│   ├── hooks/            # Custom hooks and context providers (LockContext, etc.)
│   ├── services/         # Device and sensor services
│   ├── storage/          # AsyncStorage persistence layers (notes, settings)
│   ├── theme/            # Theme tokens (colors, spacing, radii, typography)
│   └── types/            # TypeScript type definitions (Note, Settings, etc.)
├── assets/               # App icons and splash assets
├── AGENTS.md             # Development protocol and rules
├── PROGRESS.md           # Implementation log and milestones
└── package.json          # Dependencies and scripts
```
