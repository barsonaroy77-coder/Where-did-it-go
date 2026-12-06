This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## Large text rules

Support system font scaling gracefully at fontScale 1.3, 1.7, and 2.0:
- Use `useLayoutMode()` from `@/lib/fontScale` returning `'normal'` (<1.3), `'large'` (1.3 to <1.7), or `'xlarge'` (>=1.7).
- Text containers use `minHeight`, never fixed `height`. Text elements allow `flexShrink: 1` and wrap. Never use `numberOfLines={1}` on important text, except big amounts which use `adjustsFontSizeToFit` with a sensible `minimumFontScale`.
- In 'large' and 'xlarge' modes, rows with 2 or 3 items stack or wrap (e.g. Income/Spent sub-cards, totals strip, filter chips, goal and category rows, Welcome chips).
- Cap scaling (`maxFontSizeMultiplier={1.3}`) ONLY for tab bar labels, keypad digits, small badges, chips, and the header tagline. Tab bar and keys must grow with `minHeight` so they stay tappable (at least 48dp). Everything else (body text, list rows, form labels, button labels) must scale fully.
- In 'xlarge' mode, hide only the decorative header tagline and stack the header (title on one line that shrinks, then sync chip and profile button below).
- Bottom sheets, date picker, and Add screen content scroll inside a `ScrollView` with maximum height; Apply, Save, and Close buttons stay reachable and never covered by keyboard or tab bar. The keypad screen scrolls content above while keypad and Save stay pinned.
- Illustrations scale with width but never push buttons off screen; tilted stickers must not overlap tappable controls.

