# Rev Studio for iPhone and Android

A React Native app (Expo) with the engine simulation compiled in. No web view: the C++ in `../engine` runs natively.

## Try it on a phone

Expo Go cannot run it, because the simulation is native code. Build it once, from this folder:

    npm install
    npx eas-cli@latest login
    npx eas-cli@latest build --profile preview --platform android

That gives a link to an installable file for Android. For iPhone use `--platform ios` (needs an Apple Developer account).
With Android Studio or Xcode installed, `npm run android` and `npm run ios` build on your own computer.

`npm run web` shows the screens in a browser, for quick changes. It runs the same core as WebAssembly.

## Where things are

- `App.tsx`: the layout, upright and sideways
- `src/ui`: gauges, pedals and shifters, tuning, sheets
- `src/ui/Drag.tsx`: the drag strip. The race itself is timed in `../engine/bridge.cpp`
- `src/studio.ts`: what the controls do, and every number on the dash
- `src/engine.ts`: mods, sliders, firing orders, sound codes
- `src/names.ts`: engine names in the app. `REAL_NAMES` switches to the web studio's names
- `modules/rev-engine/cpp`: `RevCore` builds engines, crossfades between them and records. `sim/` is a copy of `../engine`
- `modules/rev-engine/ios`, `android`: the sound output of each platform

After changing anything in `../engine`, run `npm run sync-engine`. If you use the web preview, run
`modules/rev-engine/web/build.sh` too (needs Emscripten).

## Checks

`npm run typecheck` and `npm run test:core` run anywhere with a C++ compiler. On every push, GitHub also builds both apps,
opens them, starts an engine and keeps screenshots (see the Phone app workflow).

## Selling it

See [store/README.md](store/README.md).
