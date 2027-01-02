# Kimacha

[![CI](https://github.com/Kalmi91/kimacha/actions/workflows/ci.yml/badge.svg)](https://github.com/Kalmi91/kimacha/actions/workflows/ci.yml)
[![Smoke](https://github.com/Kalmi91/kimacha/actions/workflows/smoke.yml/badge.svg)](https://github.com/Kalmi91/kimacha/actions/workflows/smoke.yml)
[![Hygiene](https://github.com/Kalmi91/kimacha/actions/workflows/hygiene.yml/badge.svg)](https://github.com/Kalmi91/kimacha/actions/workflows/hygiene.yml)

Kimacha is a spaced-repetition language trainer for Android (an Expo build also runs on the web).
It has four languages, English, Spanish, Hungarian and German, and you can pick any of them as your own and
any other as the one you learn. You learn words on cards, practise grammar by building sentences, and check
your progress with level exams. Spanish audio is Mexican Spanish (`es-MX`).

Website: [kimacha.com](https://kimacha.com/)

The repository is published for viewing and evaluation. It is not open source: see
[Licence](#licence).

## Features

The Android app has eight tabs. The web version adds a Community tab, and shows the leaderboard only when
you are signed in.

- **Words**: a deck per level, A1 to C1. Word cards ask you to type the answer, and Spanish nouns come with
  an article picker. A daily limit caps the new cards. Cards can be read aloud. The tab also holds the level
  exams and the 3 minute placement test.
- **Grammar**: a course from A1 to C1, split into units and lessons. A lesson explains a point and then
  drills it: choose, article, match, form the word, say why, transform, spot the mistake, order,
  dictation.
- **Sentences** (beta): rounds of five sentences that you build from tiles, type after hearing them, and then
  type from your own language.
- **Speak** (beta): stories that you answer by voice or by typing.
- **Practice** (beta): reading, dictation, scramble, match, opposites, situations and small talk, and the way
  to the listening screen.
- **Weekly leaderboard**: the XP of the week; optional.
- **Stats**: study minutes, streak, weekly goal, and the practice exams from A1 to C1.
- **Community** (web only): news and a forum.
- **Settings**: direction (any pair of the four languages), 30 themes plus a custom mix, colour palettes,
  backup and restore to a file, credits, feedback.

## How learning works

- **One scheduler.** Cards follow SM-2, an Anki-style scheduler (`lib/sm2.ts`): new, learning and
  review states, an ease factor that starts at 2.5 and never drops below 1.3, and four grades. A word
  comes back when you are about to forget it.
- **Never a sentence with an unknown word.** A sentence card is shown only when every word in it is
  one you already answered correctly, an inflected form of such a word, or a function word
  (`lib/knownSentence.ts`). A sentence also stays inside the grammar its level has unlocked
  (`lib/grammar/tenseGate.ts`).
- **Grammar course.** Lessons live in `data/games/grammar/<lang>/`, one JSON file per topic, in the
  order of the course's syllabus (`data/grammar/syllabus*.json` and `lib/grammar/syllabusEn.ts`, read by
  `lib/grammar/syllabus.ts`).
- **Level exams.** A level exam (words, grammar, reading) unlocks when enough words of that level are
  learned and one grammar lesson of the level is done (`lib/exam/unlock.ts`). There are no lives: a
  missed question shows the right answer.
- **Practice exams.** A1 to C1 practice exams with reading, writing, listening and speaking papers,
  modelled on the official exam format. A1 and A2 are shorter than the real exams, B1 and up have the
  official length. The points are scaled, so treat the result as a guide.
- **UI languages.** English, Spanish, Hungarian and German. The interface follows your native language of
  the pair.

## Tech stack

- Expo SDK 56, React Native 0.85, React 19, TypeScript 6
- `expo-router` for file-based navigation, `expo-sqlite` for the local store (in the Android app your
  learning progress stays on the device, apart from the daily XP of the optional weekly leaderboard; if
  you sign in to the web version, your progress, settings and place in the lessons are saved on the server),
  `expo-speech` for audio
- `react-native-reanimated`, `react-native-web`
- Jest (`jest-expo`) and React Native Testing Library, ESLint with the Expo config

## Project structure

```text
app/          screens and routes (expo-router); app/(tabs) holds the tabs
components/   shared UI: learn cards, grammar drills, exam screens, themes
constants/    colours, fonts, themes
data/         word lists, grammar lessons, topics (JSON); .ts files only wire them up
lib/          scheduler, exam logic, grammar syllabus, i18n, database, speech
scripts/      content audits and checks (word lists, sentences, UI overlap)
store/        Google Play listing assets and the privacy policy
docs/         docs/NORTH-STAR.md, the product rules the code is built to
assets/       fonts, images, word photos, branding
```

Data layout: Spanish words are in `data/words-open/{a1,a2,b1,b2,c1}.json`, English, Hungarian and German
words in `data/words/en/`, `data/words/hu/` and `data/words/de/`. Add or edit entries in those JSON files,
never in the `.ts` wiring files.

## Getting started

Requirements: Node.js 20 and npm.

```bash
git clone https://github.com/Kalmi91/kimacha.git
cd kimacha
npm ci
git config core.hooksPath .githooks   # local guards, see CONTRIBUTING
npm start                              # Expo dev server
npm run web                            # run in the browser
npm run android                        # needs an emulator or device and the Android SDK
```

## Quality gates

Run these before every push. CI runs them too, with the data audits and the frozen-files check.

```bash
npm run typecheck:ci   # tsc --noEmit
npm run lint           # expo lint
npm run test:ci        # jest with coverage
```

`npm run ui:overlap` renders the web build in headless Chrome and reports clipped, overlapping,
overflowing or low-contrast text for every theme. Run it after UI changes.

`npm run smoke:web-keyboard` taps every typing field of the web build with real taps in Chrome on an Android
emulator, and fails if the phone keyboard closes again or a typed letter does not arrive. Jest and desktop browsers
cannot see this. It runs on GitHub for every pull request and on `main` (see [Web deploy](#web-deploy)).

## CI

All workflows are in `.github/workflows/`. A newer push to a pull request cancels the older run; on `main` every
commit keeps its own result, because any of them can be released.

| Workflow | Trigger | What it does |
| --- | --- | --- |
| `ci.yml` | push to `main`, pull request | `Static checks`: typecheck (the app and the Worker), lint, the data audits, the frozen-files and the new-APK check (pull request only), the tests of the check scripts. `Tests 1/4` to `4/4`: Jest, every test file in exactly one part. `Typecheck, lint, data and tests` is green when all of them are; on `main` it adds up the coverage of the parts and holds it to the threshold (`scripts/coverage-merge.mjs`) |
| `smoke.yml` | push to `main`, pull request | `JS bundle`: the app bundled for Android and for the web with Metro, so a broken import or data file fails the check; the web build has to fit the limits of Cloudflare; the Play flavour must not have the feedback endpoint. Then that web build is tested in Chrome: `Release check` (`npm run release:check`), `UI overlap` (`npm run ui:overlap`, 10 parallel parts), `Skew check` (`npm run smoke:web-skew`, 4 parts) and `Web keyboard` (`npm run smoke:web-keyboard`, on an Android emulator) |
| `emulator.yml` | push to `main`, pull request (only when the native part, the self-update or the check itself changes), manual | builds the release APK without any secret and drives it on an Android emulator, see [Emulator check](#emulator-check) |
| `hygiene.yml` | push to `main`, pull request | no agent working documents, no file both tracked and ignored, Conventional Commits, no AI attribution lines, release tags exist |
| `secret-scan.yml` | push to `main`, pull request, manual | gitleaks over the commits of the push or pull request (the full history when run by hand) |
| `codeql.yml` | push to `main`, pull request, weekly, manual | CodeQL analysis of the JavaScript and TypeScript |
| `tts-coverage.yml` | push to `main`, pull request (only when the word files or the voice pack code change) | checks that the downloadable voice pack covers the A0 to A2 deck sentences |
| `pages.yml` | push to `main` that changes the privacy policy, manual | publishes the privacy policy to GitHub Pages |
| `android.yml` | manual | `expo prebuild`, then a debug APK with Gradle |
| `android-release.yml` | manual | prebuild, release build, signing from repository secrets, GitHub Release on a `v*` tag |
| `eas-build.yml` | manual | optional EAS cloud build |

The badges above show three of the workflows that run on changes. The manual workflows are not
part of the normal release path.

### A change that needs a new APK

Phones get small updates that carry only JS and assets. A changed native part (`plugins/`, `modules/`, `patches/`, `app.json`, a package
with Android code) or a changed picture in `assets/word-art/<look>/` blocks them until a new APK is out, so `npm run apk:check` fails such
a pull request. When it is meant, put a line into a commit message: `Needs-new-apk: <why>`.

### Emulator check

`scripts/emulator/check.mjs` installs the release app on two emulators with the three-button bar, a small phone (720 x 1280, Android
14) and a big one (1080 x 2400, Android 15), and uses it like a learner. It is there for what Jest and a browser cannot see:

- `typing`: the first start, word cards, sentences, a story, dictation and the feedback form with the phone's own keyboard, large
  text, every screen, and progress after a new start
- `update`: from the app that is on the phones (`scripts/emulator/live-app.json`) with a small update and with the new APK, both
  through the app's own updater and the code of the update server; progress must stay. When the native part differs from that app
  (`npm run apk:check`), no small update can go out: that check is left out, and the result says `LEFT OUT`
- `looks`: a start in every look

A fault that got out once gets its own check there; the `guards` text names it. `KNOWN` in `check.mjs` lists the old faults that are
still open: they are shown but do not turn the run red. The result is a table on the run's page, with pictures as an artifact.

It cannot see how something sounds, what a phone maker changes in Android, a full or slow phone, the microphone or the live server,
so new parts still get a look by hand. After an APK release put its `versionCode` and commit into `live-app.json`.

The repository is public, so everything this workflow builds is too: `scripts/emulator/build.mjs` refuses to run with an
`EXPO_PUBLIC_*` value set, and the update key in it is a dummy.

## Release process

Whether a version is stable is what the checks of its commit say. `npm run release:gate` (`scripts/release-gate.mjs`) answers it:
go only for a clean checkout of a commit on `main` on which every required check ran and is green. The web deploy starts with it
and cannot skip it; run it as well before an APK or a bundle is handed out.

1. Bump `expo.version` and `expo.android.versionCode` in `app.json` and commit as
   `chore(release): X.Y.Z (versionCode)`.
2. The native project is `android/`. `npx expo prebuild --platform android --clean` generates it
   from `app.json` and the config plugins in `plugins/`, so it is gitignored and never committed or
   edited by hand. Native settings belong in `app.json` (permissions, R8 and resource shrinking
   through `expo-build-properties`) or in a plugin (`withPlaySigning.js`, `withNativeDebugSymbols.js`).
3. Build on Windows. It needs JDK 17 and the Android SDK (platform 36, build-tools 36, NDK 27.1.12297006,
   licences accepted). In PowerShell:

   ```powershell
   $env:JAVA_HOME = "C:\Program Files\Microsoft\jdk-17.0.20.101-hotspot"   # any JDK 17
   $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
   npm ci
   npx expo prebuild --platform android --clean
   # without this Windows may run out of open files (EMFILE)
   $env:NODE_OPTIONS = '-r "' + ($PWD.Path -replace '\\','/') + '/scripts/limit-open-files.cjs"'
   cd android
   .\gradlew.bat assembleRelease   # android\app\build\outputs\apk\release\app-release.apk
   ```

   Without further flags the release is signed with the public React Native debug key that the
   prebuild template ships. That is the sideload APK, and it keeps updating over the one already
   installed.
4. Build the Play bundle, again from `android\`, with `.\gradlew.bat :app:bundleRelease -PplayStore=true` and
   `$env:EXPO_PUBLIC_PLAY_STORE = "1"`. That flag switches the Play flavour on (`lib/buildFlavor.ts`):
   feedback goes through the share sheet instead of a network call. Metro does not key its cache on
   the variable, so delete `$env:TEMP\metro-*` and `node_modules\.cache` first. `-PplayStore=true` makes
   `plugins/withPlaySigning.js` sign with the upload key. The key is described by a
   `keystore.properties` file (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`; a relative
   `storeFile` is resolved next to the properties file). Write a Windows `storeFile` with forward slashes
   (`C:/Users/me/.kimacha/upload.jks`) or doubled backslashes, because Java treats a single `\` in a
   `.properties` file as an escape; the build also turns the backslashes of that one line into forward
   slashes. The path of the properties file comes from the environment variable
   `KIMACHA_KEYSTORE_PROPERTIES`, default `%USERPROFILE%\.kimacha\keystore.properties`; the build fails
   with a message when it is missing. Keys and passwords stay on the maintainer's machine and never
   enter the repository (`*.jks` and `keystore.properties` are gitignored).
5. Upload the bundle in the Google Play Console.
6. Tag the commit `vX.Y.Z` and publish a GitHub Release. `hygiene.yml` warns when a release commit has
   no tag.

### The sideload app updates itself

A sideload APK built with `EXPO_PUBLIC_KIMACHA_UPDATE_KEY` (any 32 or more letters, digits, `-`, `_`; the same value is the
Worker's secret: `npx wrangler secret put UPDATE_KEY` in `cloud/`) looks for updates by itself (`lib/selfUpdate.ts`). Set it before
`expo prebuild` and keep it set for Gradle. The variable is never set for the Play build: Google Play does not allow an app that
updates itself, and Gradle stops when `-PplayStore=true` meets an `android/` folder that was made with it.

```bash
node scripts/app-update.mjs apk <file.apk>   # a new APK: offered on the phone, one tap downloads and installs it
node scripts/app-update.mjs js               # only JS and assets changed (about 15 MB): downloads by itself without a word, runs from the next start
node scripts/app-update.mjs back             # take the JS updates of the newest APK back
```

Each only says what it would do until `--send` is added. `js` refuses when the native part changed since the APK that is out, or
when the `EXPO_PUBLIC_*` variables are not the ones that APK had. `apk` and `js` start with the release gate. The files are in the R2
bucket under `app/`, within the same 8 GB limit as the audiobooks. They carry the keys that are inside the APK, so
`cloud/updates.ts` gives them only to an app that sends the update key.

The learner can switch this off in the settings ("Automatic updates"); then the app looks for an update only when asked there. An app
that stayed in memory starts a downloaded update when it comes back after 30 minutes or more.

## Web deploy

The web build is served by the Cloudflare Worker in `cloud/`, and goes out by hand from an up-to-date `main`:

```bash
cd cloud && npm run deploy   # release gate, builds dist/, skew check, release check, wrangler deploy, live check
```

A new crash is announced as a row of the feedback sheet. The address is a secret of the Worker, set once with `npx wrangler secret put CRASH_NOTIFY_URL` in `cloud/` (the value is `FEEDBACK_URL` in `lib/buildFlavor.ts`); without it crashes are only listed on `/admin`, which says so.

`smoke:web-keyboard` (`scripts/web-keyboard-smoke.mjs`) walks onboarding and checks the Learn card, the feedback form,
the tense drill, the grammar table deck and sign-in. It needs Node 22 or newer, the Android SDK and an AVD named
`kimacha_smoke` with Chrome (`--avd` picks another). It boots the AVD if it is not running and stops it again, and
restores what it changes on a running one; `--no-build` or `--dist <dir>` skip the build. A failure prints the focus and
scroll log of the page and saves a screenshot.

It is the `Web keyboard` job on GitHub, and the release gate asks for it. The Chrome there is the one in the stock system image, older than
the one on a phone: after a change of the typing screens a run on an AVD with an updated Chrome is still worth it.

`npm run deploy` stops before `wrangler deploy` when the skew check fails (`scripts/skew-check.mjs`, also
`npm run smoke:web-skew`). A tab opened before a deploy keeps the old bundle but fetches the new lesson packs, so the
check opens the site as it is deployed now, answers its `/content/*.json` requests with the packs in `dist/`, onboards
every language pair and opens every grammar lesson in headless Chrome; any page error fails it (exit 1, 2 = it could
not run). `--pairs en-es,es-en`, `--limit <n>` and `--jobs <n>` shorten a run, `--url` checks another deployment. When GitHub has
run it clean on this very commit against the bundle that is live now, the deploy takes that result over; otherwise it runs here.

The release check (`scripts/release-check.mjs`, `npm run release:check`, needs `npm ci` in `cloud/`) runs `dist/` on the real
Worker locally and drives it in headless Chrome: a first visit through every tab, an account whose progress survives a reload and
a second device, a small phone, and a server that fails or never answers. After the deploy the same script visits the live site;
when that fails it prints the rollback command.

## Privacy

Learning progress and settings are stored in a local database on the device; if you sign in to the web
version, they are also saved on the server. The full policy, including what the app sends and what it does
not, is in [`store/privacy-policy.html`](store/privacy-policy.html).

## Contributing

Kimacha is maintained by one person. Read [CONTRIBUTING](.github/CONTRIBUTING.md) and
[docs/NORTH-STAR.md](docs/NORTH-STAR.md) before opening a pull request, and follow the
[code of conduct](.github/CODE_OF_CONDUCT.md). Report security problems privately, see
[SECURITY](.github/SECURITY.md).

## Licence

Copyright (c) 2026 Fekete Kálmán. All rights reserved. The code, the word data and the assets may be
viewed and evaluated, but not copied, modified or distributed without written permission. See
[LICENSE](LICENSE).

Third-party components keep their own licences: the English B1 and B2 word lists (CEFR-J), the Wikimedia
Commons word photos and the bundled fonts. Details are in
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
