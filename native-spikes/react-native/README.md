# *doku React Native renderer proof

This standalone harness exercises the same player through browser and native entry points. The shared component uses React Native primitives and imports the current game's puzzle and session rules directly. The browser entry uses browser storage and sharing. The native entry registers the player with `AppRegistry`, adds safe-area handling, uses AsyncStorage for local saves, and calls the React Native share sheet on iOS and Android. It runs separately from the website, Discord Activity and simulated-phone preview.

From this directory, use Node 24 and run `npm ci`, then `npm run dev` for the browser harness or `npm run build` for a static build. Serving the harness on a separate origin keeps test progress isolated. Its browser key is `wildcard-doku.renderer-proof.v1`. It replays validated moves on two fixed practice boards to exercise persistence without giving the proof its own production save format.

## Local native host

The development host uses the React Native 0.83.10 / React Native macOS 0.83.0 candidate pair. It uses a generated test identity and needs no store record. Generate into this directory so Metro can find the shared source and brand artwork.

```sh
npx @react-native-community/cli@20.0.0 init DokuRendererProof --version 0.83.10 --skip-install --skip-git-init
cd DokuRendererProof
npm install --save-exact @react-native-async-storage/async-storage@3.1.1 react-native-safe-area-context@5.11.1
npx react-native-macos-init@2.1.3 --version 0.83.0
node ../wire-native-host.mjs
```

The wiring script targets a fresh generated project. It links the native entry and Metro config, while the generated iOS, Android and Mac projects remain local. The Metro config routes bare imports from the proof to the host's React installation, maps React Native imports to the Mac fork on Mac, and resolves the existing game's TypeScript sources.

Install CocoaPods dependencies for the iOS and Mac projects, then run the matching CLI target from the generated directory.

| Target | Local commands |
| --- | --- |
| iPhone and iPad simulator | `bundle install` and `bundle exec pod install --project-directory=ios`, then `npx react-native run-ios`. Select a simulator of each size. |
| Android emulator | Start a configured virtual device, then `npx react-native run-android`. |
| Mac debug window | `bundle exec pod install --project-directory=macos`, then `npx react-native run-macos`. |

In each host, enter a pencil note and a value, wait for the write, terminate the app and relaunch. Verify both edits and undo. Then exercise Share. The Mac fork's [built-in Share implementation](https://github.com/microsoft/react-native-macos/blob/react-native-macos%400.83.0/packages/react-native/Libraries/Share/Share.js) supports iOS and Android. The proof shows selectable text when Mac sharing rejects. A Mac system-sharing adapter remains part of the compatibility milestone.

## Compatibility evidence

| Surface | Configuration | Evidence |
| --- | --- | --- |
| Browser | Node 24.13.0, React/React DOM 19.3.0, React Native for Web 0.21.4, Vite 8.3.7 | Clean lockfile install and build. Chromium at 390px and 1024px rendered the board. Verified accessible cell labels, Enter to select, given-cell lock, notes, reload, incorrect-entry marking, undo, theme switch, nine hue labels and the clipboard fallback with a clipboard stub. |
| iPhone and iPad | React Native 0.83.10 candidate. Host Xcode 26.6 reports iOS SDK 26.5. | The exact CLI package was unavailable offline and the registry was unreachable. Simulator services were inaccessible and CocoaPods was unavailable. Device build and behavior pending. |
| Android | Same React Native candidate. | Android SDK/ADB unavailable here. Build and emulator behavior pending. |
| Mac | Microsoft lists React Native macOS 0.83.0 synchronized with React Native 0.83.10. Host Xcode reports macOS SDK 26.5. | Mac package unavailable in the local cache. Mac compilation, window behavior and system sharing pending. |
| Discord | Same React Native for Web renderer is the intended host. | Activity loading, SDK integration and sharing pending. |

The source uses Web 2.0 Dark and Comic Dark treatments to exercise jigsadoku and huedoku. The browser versions above are validated only together. Select the React/React Native/Metro and native module versions together when validating the Mac and mobile shells. The [Microsoft release](https://github.com/microsoft/react-native-macos/releases/tag/react-native-macos%400.83.0) and [native plan](../../app/docs/NATIVE-APPS.md) document that dependency.

The native entry produced iOS and Android JavaScript bundles using locally cached React Native 0.88.1 and Metro 0.87.3. Each contained the storage and safe-area modules and one React copy. This smoke check establishes module and asset resolution. The 0.83.10/Mac matrix and installed builds still need verification. With a test key-value store, overlapping writes stayed in order, a failed write left subsequent writes usable, and recreating the adapter restored a saved entry and its prior note via undo.

## Production inventory for the native lane

GitHub `main` contains the workflow at merge commit `dd7b616c551749186b2fe53898285b4620ea4231`. GitHub's comparison reports the same committed files as the local Ringdoku exploration snapshot `ad89cff74be584a05ee69c6e064d686f1048b4ba`. The workstation could not fetch the merge object or create an attached worktree from it. Carry the proof source to the native slice when the actual production tip is available locally. Initialize the persistent native lane and its parity ledger from that production tip as described in the [Git workflow](../../app/docs/GIT-WORKFLOW.md).

| Production contract | Source to carry into the shared player |
| --- | --- |
| Stable puzzle identities, rules and results | `app/src/game/engine.ts`, `ringdoku.ts`, `daily.ts`, `puzzle-rules.ts`, `session.ts`, `scoring.ts` and `achievements.ts`. The proof reuses only the square puzzle engine and session behavior. |
| Current game, parked dailies and full history | `Prototype.tsx` reads `doku.active.v1`, `doku.parked.v1` and `doku.history.v1` as session data. Preserve puzzle identity, notes, elapsed time, check state, undo and attempt IDs in a versioned migration. |
| Preferences, records and awards | `doku.settings.v1`, `doku.name.v1`, `doku.records.v1` and `doku.awards.seen.v1`. Carry the whole option and theme catalog, result views and derived awards. |
| Sign-in, social and challenge continuation | `app/server/auth.ts`, `account.ts`, `social.ts` and `app.ts` own account IDs, profiles, relationships, record summaries and attempts. Browser auth tokens and challenge credentials require their own secure adapters and explicit ownership checks. |
| Themes, input modes and Ringdoku geometry | `app/src/themes/`, `Prototype.tsx` and `app/src/ringdoku/`. All supported production features require semantic parity evidence when imported. |

The proof assigns fixed local fixture IDs. The real player still needs the secure ID source described in the [native plan](../../app/docs/NATIVE-APPS.md), alongside shared core and account continuity. Restore, sharing, keyboard and assistive technology need evidence on each native host.
