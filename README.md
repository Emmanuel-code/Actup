# Act Up

A party charades game. Phone on your forehead, friends act out the word, you
shout guesses. The mic listens for the whole 60-second round — say the word
right and the app erupts (confetti + "Awesome! You got it right!" / "Hurray!"
spoken out loud) and moves to the next word. Tilt the phone down to skip.
Most correct words wins.

Built with React Native + Expo, TypeScript, Expo Router.

## Stack — exact versions

- **Expo SDK 58** (`expo ~58.1.0`)
- React 19.3.0 · React Native 0.88.1 · TypeScript 6.0.3
- Expo Router 58, Zustand 5, `expo-speech-recognition` 58.0.2,
  `expo-sensors`, `expo-speech`, `expo-haptics`, `expo-keep-awake`,
  `react-native-confetti-cannon`
- `@react-native-async-storage/async-storage` 2.2.0 (settings, purchases,
  deck history)
- `react-native-iap` 17.6.0 + `react-native-nitro-modules` 0.37.2 (store)
- `expo-sharing` ~58.0.24 + `react-native-view-shot` 6.1.1 (Clip Studio —
  share the round, see below)
- `react-native-gesture-handler` ~3.3.0, `react-native-reanimated` 4.7.1,
  `react-native-worklets` — direct dependencies, not transitive: they are
  required peers of Expo Router / Reanimated, and `expo-doctor` fails
  without them listed. (Added during the Clip Studio build, when a
  dependency reinstall exposed that they had only ever arrived as
  auto-installed peers.)

> Dependency note: `package.json` carries one override,
> `"react-dom": "19.3.0"`. It is load-bearing, not cosmetic:
> `react-dom@19.3.1` (auto-installed peer of Expo Router's web tabs)
> requires `react@^19.3.1`, but SDK 58 pins `react@19.3.0`, so a plain
> `npm install` fails peer resolution (`ERESOLVE`) without it. Do not
> remove the override unless React is bumped past 19.3.0 first.

## How to run it

### First: install the tools (one time, on your laptop)

```bash
node --version   # needs Node 18 or newer (Node 20 LTS recommended)
npm install -g expo-cli   # optional; npx works too
```

### Development build — required, Expo Go will NOT work

Speech recognition and in-app purchases are native modules, and Expo Go
does not include them. You need a development build on the phone:

```bash
cd act-up
npm install
npx expo run:android
```

That builds the app and installs it on a connected Android phone
(USB debugging on, or an emulator running). After the first build, start
it with:

```bash
npx expo start --dev-client
```

For iPhone later, the same idea: `npx expo run:ios` (needs a Mac).

> If you already have an older dev build on the phone, rebuild it after
> pulling this version — new native modules were added (AsyncStorage,
> react-native-iap, Nitro, react-native-view-shot). An old build will crash on launch.

### Install on your Android phone

1. On the phone: Settings → Developer options → turn on **USB debugging**.
   (Tap Build number 7 times in About phone if Developer options is hidden.)
2. Plug the phone into the laptop with a USB cable. Accept the
   "Allow USB debugging?" prompt on the phone.
3. Run `npx expo run:android`. It builds, installs Act Up, and opens it.
4. First round: allow the microphone permission when asked. Without it,
   the game still runs, but it cannot hear your guesses.

### Verifying the build

```bash
npx tsc --noEmit                    # typecheck — must pass clean
npx expo export --platform android  # bundle check
npx expo export --platform ios      # bundle check
npx expo-doctor                     # project health check
```

Note: plain `npx expo export` also tries to bundle for web, and this
project is mobile-only, so it asks for `react-native-web`. The mobile
bundles above are the ones that matter — both verified working.

## How the game works

- **Screens:** Onboarding (first launch) → Home → Deck select → Game
  (3-2-1 countdown → 60s round) → Results. Store + Settings from Home.
  `src/app/` holds the screens (Expo Router).
- **Onboarding:** first launch asks continent, then country. The country
  sets the player's free home deck — Ghana gets Ghana Edition free,
  Nigeria gets Nigeria Edition free. Changeable later in Settings.
  Skippable: Everyday is free for everyone.
- **Listening:** `src/hooks/useSpeechRecognition.ts` wraps
  `expo-speech-recognition` — continuous listening with partial results,
  the deck's words passed as `contextualStrings` so the recognizer is
  biased toward them, and the deck's language passed as the recognition
  locale (`src/game/languages.ts`: English `en-US`, Twi `ak-GH`, French
  `fr-FR`). If the device cannot do the deck's language it reports
  `language-not-supported` and the hook stops with an error instead of
  retry-looping. If the recognizer stops mid-round (silence, error),
  it restarts itself automatically.
- **Matching:** `src/game/matcher.ts` normalizes guesses (lowercase, strip
  punctuation, collapse spaces). A guess counts when the word/phrase
  appears in what you said, or — for multi-word phrases — when every
  keyword is present. Forgiving on purpose.
- **Tilt to skip:** `src/hooks/useTiltToSkip.ts` watches the accelerometer.
  Tip the top of the phone down past the threshold for ~300ms and the word
  is skipped. Debounced (800ms cooldown, must return near level first).
- **Timer:** `src/hooks/useRoundTimer.ts` is timestamp-based
  (`Date.now()`), so the 60 seconds stay honest if the app is backgrounded.
- **Celebration:** confetti (`react-native-confetti-cannon`) + a random
  phrase spoken aloud (`expo-speech`) + a success haptic, ~1.2s, then the
  next word.
- **Screen stays awake** during rounds (`expo-keep-awake`).
- **State:** Zustand, light — selected deck + last round result
  (`src/store/useGameStore.ts`); home region (`useSettingsStore.ts`,
  persisted); purchases (`useShopStore.ts`, persisted).
- **Decks:** JSON files under `src/decks/`, registered in
  `src/decks/registry.ts`. Everyday has 100 words (actions, objects,
  animals, Ghana-flavoured entries like "Dancing Azonto" and "Pounding
  fufu"). Ghana, Nigeria, Movies, 90s Hits, Twi, French and Spanish
  have 50 words each, as do the three team packs (School, Church,
  Company — Phase 8) and the 20 international country editions
  (UK, USA, Canada, India, Brazil, Kenya, South Africa, Australia,
  France, Germany, Spain, Italy, Japan, China, South Korea, Mexico,
  Egypt, Turkey, Argentina, Netherlands — the game is global, not
  Africa alone). Ga, Ewe and Hausa are coming soon (registry entries,
  no words yet).

## Deck freshness — never the same deck twice

Every round is recorded per deck in AsyncStorage
(`src/game/history.ts`): which words were shown, and in what order.
The next rounds then (`src/game/queue.ts`):

- shuffle differently every round;
- hold back words seen in the last 3 rounds — fresh words come first,
  held-back words only after them, so a deck never feels like the same
  deck twice in a row;
- never repeat the previous round's exact order, or start on its first word.

Decks also grow over time: new words ship with app updates, and once the
EAS project exists, deck JSON updates can ride over-the-air with
`expo-updates` (EAS Update) without a store release — so decks stay fresh
without the player doing anything.

## The deck store — how the money works

Single decks are **one-time purchases, $4.99 each** — buy once, yours
forever. The **World Pass is a subscription, $14.99/month or $99.99/year**,
and the **Lifetime Pass is $199.99 once** (confirmed prices, 29 Nov 2026,
highest-end grid): subscribers — and Lifetime owners — get every deck
now, plus every new pack as it ships.

Why the split: he keeps adding packs. A one-time bundle stops paying
the moment the paying users are exhausted — that was Intimate's
mistake, no recurring payment. A subscription keeps paying as long as
new packs keep shipping. That is the deal with the player, and the
store screen says it plainly: subscribe, and every new pack is included
while you're subscribed. **If new packs stop shipping, the subscription
stops earning its keep** — so the release rhythm is the business.

### Dev / sandbox mode

The store is in **TEST MODE** (`DEV_STORE_MODE = true` in
`src/iap/shop.ts`): no real Play products exist yet, so buys are
simulated. Tapping Buy/Subscribe shows a "TEST MODE — no real money
moves" confirm and unlocks on the device. A simulated subscription has
no expiry — clear it with Settings → Reset demo unlocks.

The real `react-native-iap` flow is fully wired and runs unchanged in
live mode: fetch products (decks + Lifetime Pass as in-app, World Pass as a
subscription), request purchase, restore purchases, finish transaction,
and an active-subscription check that flips World Pass access off when
it lapses. Only the product source and the buy button change.

### Before release — Play Console checklist

#### 1. Link the EAS project (Emmanuel's step — needs his Expo login)

`npx -y eas-cli@latest whoami` currently reports **Not logged in**, so
`eas.json` and `app.json` carry the placeholder `YOUR-EAS-PROJECT-ID`
in `extra.eas.projectId` and `updates.url`. Do this on the laptop:

```bash
npx -y eas-cli@latest login        # his Expo account
npx -y eas-cli@latest init         # links this project, fills in the real projectId
```

Then replace `YOUR-EAS-PROJECT-ID` in `app.json` (both places) with the
real id, and run `npx expo config` to confirm it resolves. Do NOT run
`eas build` or `eas submit` until the steps below are done.

EAS profiles (`eas.json`, verified against the SDK 58 docs):

| Profile | What it builds | Distribution |
|---|---|---|
| `development` | Dev client | Internal |
| `preview` | Release-like build, channel `preview` | Internal, APK (`android.buildType: apk`) |
| `production` | Store build, channel `production` | Store, AAB (`android.buildType: app-bundle`) |

Submit profile: production → Android `internal` track (test there
first, promote later). EAS Update is configured: `expo-updates`
(~58.0.23) installed, `runtimeVersion: { "policy": "appVersion" }`
(pinned to the app version — bump `version` in `app.json` for any
native change, and deck JSON ships over-the-air with
`eas update --branch production` otherwise). OTA only works once the
real projectId is in place.

#### 2. Create these exact products in Play Console (Monetize → Products)

| Product ID | Type | Price |
|---|---|---|
| `actup_deck_ghana` | One-time in-app product | $4.99 |
| `actup_deck_nigeria` | One-time in-app product | $4.99 |
| `actup_deck_movies` | One-time in-app product | $4.99 |
| `actup_deck_90s` | One-time in-app product | $4.99 |
| `actup_deck_twi` | One-time in-app product | $4.99 |
| `actup_deck_french` | One-time in-app product | $4.99 |
| `actup_deck_spanish` | One-time in-app product | $4.99 |
| `actup_deck_uk` | One-time in-app product | $4.99 |
| `actup_deck_us` | One-time in-app product | $4.99 |
| `actup_deck_canada` | One-time in-app product | $4.99 |
| `actup_deck_india` | One-time in-app product | $4.99 |
| `actup_deck_brazil` | One-time in-app product | $4.99 |
| `actup_deck_kenya` | One-time in-app product | $4.99 |
| `actup_deck_south_africa` | One-time in-app product | $4.99 |
| `actup_deck_australia` | One-time in-app product | $4.99 |
| `actup_deck_france` | One-time in-app product | $4.99 |
| `actup_deck_germany` | One-time in-app product | $4.99 |
| `actup_deck_spain` | One-time in-app product | $4.99 |
| `actup_deck_italy` | One-time in-app product | $4.99 |
| `actup_deck_japan` | One-time in-app product | $4.99 |
| `actup_deck_china` | One-time in-app product | $4.99 |
| `actup_deck_south_korea` | One-time in-app product | $4.99 |
| `actup_deck_mexico` | One-time in-app product | $4.99 |
| `actup_deck_egypt` | One-time in-app product | $4.99 |
| `actup_deck_turkey` | One-time in-app product | $4.99 |
| `actup_deck_argentina` | One-time in-app product | $4.99 |
| `actup_deck_netherlands` | One-time in-app product | $4.99 |
| `actup_teampack_school` | One-time in-app product | $49.99 |
| `actup_teampack_church` | One-time in-app product | $49.99 |
| `actup_teampack_company` | One-time in-app product | $49.99 |
| `actup_lifetime_pass` | One-time in-app product | $199.99 |
| `actup_world_pass_monthly` | Subscription, monthly base plan + offer | $14.99/month |
| `actup_world_pass_yearly` | Subscription, yearly base plan + offer | $99.99/year |

For the subscription: create it as a subscription with monthly and
yearly base plans + offers (the app reads the offer token from the
fetched product). The $14.99/$99.99/$199.99 prices are confirmed
(29 Nov 2026). Play's local pricing handles currency conversion per country.

#### 2b. Flip `DEV_STORE_MODE` to live — do these in order, no shortcuts

1. **Create the 33 products above in Play Console** — the 30 decks + the
   Lifetime Pass as one-time in-app products, the World Pass as a
   subscription with monthly and yearly base plans + offers.
2. **Confirm the prices** — $4.99 / $14.99 / $99.99 / $199.99, confirmed
   29 Nov 2026; team packs $49.99.
3. **Set `DEV_STORE_MODE = false`** in `src/iap/shop.ts`. Do NOT flip
   it before step 1 — the store will show nothing to buy.
4. **Clear the app's data on every test phone** (or Settings → Reset
   demo unlocks) so test unlocks don't carry into the release build.
   A tester who keeps a deck they never paid for will never see the
   buy button for it.
5. **Rebuild (preview profile) and check the test-mode traces are
   gone:** no "TEST MODE" banner on the Store screen, no "TEST MODE
   (DEV)" section in Settings, no test-purchase confirms — and the
   store shows live Play prices, not the local $4.99/$14.99 labels.
6. **Test with a Play license tester:** buy a deck (one-time), buy the
   Lifetime Pass (one-time), subscribe monthly, subscribe yearly,
   restore purchases on a fresh install, then cancel the subscription
   and confirm World Pass access flips off when it lapses — unless the
   Lifetime Pass is owned, in which case access stays on.
7. **Search the release build for "TEST MODE"** (and "DEV MODE") —
   nothing with either string may ship. The constant is still called
   `DEV_STORE_MODE` in code; that name never reaches the screen.
8. **Bump `version` in `app.json`** if this is a new native build,
   then build production (`eas build --profile production`) — see
   step 5 below.

#### 3. Host the privacy policy (Emmanuel's step)

Play requires a hosted privacy-policy URL — `PRIVACY.md` at the repo
root is the text, but a file in the repo is not a URL. Host it (the
Septnova/nascard website, or GitHub Pages for this repo) and paste the
URL into Play Console → App content → Privacy policy. The listing
cannot be submitted without it. `TERMS.md` (repo root) is the plain-
language terms; it does not need a hosted URL, but link it from the
same page if you host one.

#### 4. Screenshots on a real device

Take the 7 shots in `docs/play-listing.md` (home, deck select,
mid-round, celebration, results, store, AI deck generator) on a real
Android phone from the preview/production build. No mockups, no
emulator shots, no shot showing "TEST MODE" or test unlocks.

#### 5. Store submission steps

1. Test the preview build on a real phone first: play a full round,
   buy a deck and the World Pass with a Play license tester, restore
   purchases, cancel, and confirm the pass lapses.
2. Check the splash on a release build (Expo Go/dev builds do not show
   the real splash). Splash decision, SDK 58: iOS shows the full-screen
   `assets/splash.png` (1242×2436) via `enableFullScreenImage_legacy`;
   Android shows the centered `assets/splash-icon.png` (1024×1024) on
   `#17102B`, because Android's splash API cannot do a full-screen
   image. If Expo ever removes the legacy flag, point the iOS image at
   `splash-icon.png` too.
3. `eas build --profile production --platform android` → AAB.
4. `eas submit --platform android` (internal track) — or upload the
   AAB manually in Play Console.
5. Fill the listing from `docs/play-listing.md` (title, short + full
   description, Games → Word, content-rating questionnaire answered
   honestly, feature graphic `store-assets/feature-graphic.png`).
6. Complete Play Console's App content section (privacy policy URL,
   content rating, data safety — no data collected, no account).
7. Promote internal → closed → production when the purchase flow is
   proven with license testers.

### Crash reporting & product analytics (release step — NOT installed yet)

Nothing here is installed or configured — there is no Sentry DSN and
no PostHog key, and none is needed until the release build exists.
This is the exact step to run then. Both need an account first
(Emmanuel's step) and both need a fresh native build afterwards
(config plugin / native modules), so do them before the production
build in step 5 above, not after.

**Sentry — crash reporting.** Create an account at sentry.io, make a
**React Native** project, copy its **DSN**. The DSN is Emmanuel's
input — it goes in an env var / EAS secret, never committed to the
repo. Then, from the project root:

```bash
npx expo install @sentry/react-native
# or let the wizard patch Metro + app.json for you:
npx @sentry/wizard@latest -i reactNative
```

Manual wiring (what the wizard does): add the
`@sentry/react-native/expo` config plugin to `app.json`; wrap the
Metro config with `getSentryExpoConfig` from
`@sentry/react-native/metro` in `metro.config.js`; call
`Sentry.init({ dsn: process.env.EXPO_PUBLIC_SENTRY_DSN })` early in
`src/app/_layout.tsx` and wrap the root component with
`Sentry.wrap()`. Needs Expo SDK 50+ (this project is on 58) and a
dev/production build — it does not run in Expo Go. After every
`eas update`, upload source maps so crashes map back to source:
`npx @sentry/expo-upload-sourcemaps dist`.

**PostHog — product analytics.** Create an account at posthog.com,
make a project, copy its **project API key** and **host**. Both are
Emmanuel's input — they go in `.env.local` / EAS secrets as
`EXPO_PUBLIC_POSTHOG_API_KEY` and `EXPO_PUBLIC_POSTHOG_HOST`, never
committed. Then, from the project root:

```bash
npx expo install posthog-react-native@4 expo-file-system expo-application expo-device expo-localization
# or: eas integrations:posthog:connect   (installs the SDK, adds the
#   posthog-react-native/expo plugin, and writes the env vars)
```

Wrap the root layout (`src/app/_layout.tsx`) in
`<PostHogProvider apiKey={...} options={{ host: ... }}>`. The events
to send are the ones the app already logs on-device in
`src/analytics/events.ts` — `game_started`, `round_completed`,
`deck_unlocked`, `ai_deck_generated`, `store_opened`,
`world_pass_subscribed` — so the local log and the cloud analytics
use the same names. Privacy rule that stays: PostHog only ever gets
those counts and deck ids — never words, never transcripts, never
mic data, never the Gemini key. Adding PostHog changes the Play
Console data-safety answers (the local log collects nothing
off-device; PostHog does), so update App content → Data safety when
it goes in.

**What already exists without either:** `src/analytics/events.ts` is
an on-device-only event log (AsyncStorage, no network, no SDK) and
Settings → "Usage stats (on-device only)" shows the player's own
totals with a Clear button. That stays as-is whether or not Sentry
or PostHog are ever added.

## Clip Studio v1 — share your round

The results screen turns a finished round into a shareable recap.

### The honest shape — what it can and cannot do

**It can:** build a recap of the round (score, best words, deck, a "Play
Act Up" call-to-action) and hand it to the phone's native share sheet,
where the player picks TikTok, WhatsApp, Instagram, or anything else.
Two forms, in this order:

1. **Image (preferred):** a styled recap card (`src/components/RecapCard.tsx`,
   rendered visibly on the results screen as a preview of exactly what
   gets shared) is captured to a PNG with `react-native-view-shot` and
   shared as a file with `expo-sharing` (`shareAsync`). The card is what
   makes a TikTok photo post / story look like something, not a bare
   text paste.
2. **Text (fallback):** if the capture or the file share fails, the same
   recap goes out as plain text through React Native's built-in
   `Share.share`. The share never silently does nothing.

**It cannot:** record the phone screen itself. No Expo or React Native
API can do that — screen recording belongs to the OS. The video path is
the phone's own screen recorder (iOS Control Centre → Screen Recording,
Android → Screen Record in Quick Settings). The results screen says so
in one line: *"TikTok tip: start your phone's screen recording before
the next round to capture the acting on video."* The player records,
then posts the clip to TikTok themselves.

**It deliberately does not:** auto-post anywhere, edit video, or need an
account, a backend, or a Meta/Facebook App ID. Posting straight into
TikTok or Instagram Stories from inside the app (no share-sheet hop)
would need `react-native-share` + a Facebook App ID + a dev-build
rebuild — that is Clip Studio v2, if he ever wants it.

### How it works

- `src/game/clipStudio.ts` — the logic. `pickTopWords` picks the recap
  words ("best" = longest first — usually the funniest multi-word
  phrases — ties by play order, displayed back in play order, max 5
  guessed + 3 skipped). `buildRecapText` is the text recap.
  `shareRecapImage` captures the card ref to a tmp PNG and opens the
  share sheet; `shareRecapText` is the fallback. 8 logic checks pass in
  node (see "Verifying the build" — the pure functions run against
  stubs; the share sheet itself needs a phone).
- `src/components/RecapCard.tsx` — the card. Self-contained, content-
  sized layout (a capture is a snapshot of this view, so no
  flex-to-fill or screen-relative sizing) and `collapsable={false}` —
  on Android a collapsable view can be optimised out of the native
  hierarchy and the capture comes back blank.
- `src/app/results.tsx` — "Share your round" button under "Play again"
  (image first, text fallback, disabled + "Sharing…" while it runs) and
  the one-line TikTok tip.

Recap format (text form):

```
🎉 I scored 12 words in 60 seconds playing Act Up!
🃏 Deck: Ghana Edition
✅ Nailed: Dancing Azonto, Pounding fufu, Jollof rice, ...
😅 Still got us: Quantum physics, Moonwalk, Salsa

Think you can beat me? Play Act Up!
```

The image card carries the same content: ACT UP wordmark, big score,
"words in 60 seconds", deck name, nailed words, still-stumped words,
and the "Play Act Up!" call-to-action.

New native module: `react-native-view-shot` (native code) — rebuild the
dev build after pulling (`npx expo run:android`). `expo-sharing` is an
Expo SDK module; its config plugin entry in `app.json` is inert at
defaults (receiving shares is off) and only matters if the app ever
accepts shares from other apps.

### Verifying the build

```bash
npx tsc --noEmit                    # typecheck — must pass clean
npx expo export --platform android  # bundle check
npx expo export --platform ios      # bundle check
npx expo-doctor                     # project health check — 20/20
```

Clip Studio logic checks (pure functions only — the share sheet and the
capture need a real phone; see Honest limits):

```bash
bash scripts/clip-studio-check.sh   # 8 checks: word picking, recap text
```

The script compiles the real `src/game/clipStudio.ts` against stub
native modules in a temp dir and asserts it in node — no phone needed.

## AI decks — any topic, your words

Type any topic — "Ghanaian wedding", "2026 Afrobeats", "my friend
Kwame" — and the game builds a 50-word deck for it. "✨ Create AI deck"
lives on Home and at the top of the deck list. Generate, tap ✕ on any
words you do not want, save — the deck appears under "Your AI decks"
and plays exactly like a built-in deck, with the same freshness system
(recent words held back, fresh shuffle every round).

**How it works:** generation uses Google Gemini (plain REST, no SDK).
The player pastes their own FREE key from Google AI Studio
(aistudio.google.com → Get API key) into Settings → AI Decks. The key
is stored on-device only and is never bundled, never logged, and never
sent anywhere except generativelanguage.googleapis.com. No key is in
the code — do not add one.

**The deal:** creating AI decks is a World Pass perk. Free players get
exactly ONE AI deck as a taste; after that, creating needs an active
World Pass subscription. Saved decks stay playable forever, even if the
subscription later lapses — only creating new ones is gated.

**No key?** The generator offers three bundled sample decks (Ghanaian
Wedding, Afrobeats 2026, Football Legends — 50 real words each, in
`src/ai/samples/`) so the whole flow works with no key and no network.
Type a matching topic, or tap a sample chip.

**Honest limit:** the live Gemini call has never run from this
environment — no key, no phone. The request shape follows the public
Gemini REST API (model `gemini-2.0-flash`, one constant in
`src/ai/gemini.ts`); if Google renames the model, change that constant
and re-test on a real device with a key. The parsing, validation,
gating, sample fallback, and deck resolution are all tested in node
(13 + 22 checks, see the build notes) — only the live API call itself
is unverified.

## Phase 5 — daily word, streaks, solo, kids mode

**Daily word.** One word a day, the same word for every player, picked
deterministically from the date — no server, no network, fully offline
(`src/game/dailyWord.ts`: the local date string is hashed and picks an
index into the word list). Home carries one card: "Today's word — play
it", or "Got it ✓" once played, plus the streak. Playing it is a normal
60-second round with that single word (phone on the forehead, friends
act, you shout the guess); win or lose, the day is recorded.

**Streaks — the forgiving rule.** The streak counts consecutive days
playing the daily word, and ONE missed day does not kill it: the streak
only breaks after TWO consecutive missed days (see `src/game/streak.ts`
— the rule needs no extra state, just the last played date and the
count). A 30-day streak survives one forgotten day, but not a forgotten
weekend. The streak lives in `src/store/useDailyStore.ts` (AsyncStorage)
and shows as a plain label on the Home card, e.g. "3-day streak" — no
flame, no fuss.

**Solo mode.** One button on the deck select screen — "Play solo — the
AI gives the clues" — and nowhere else. The phone stays in your hand
(not on the forehead) and shows a clue for the word; you read it and
shout guesses, the mic matches them. Same 60 seconds, several words per
round, from the Everyday deck. The clue comes from Gemini when the
player's key is set (Settings → AI Decks, the same key the AI deck
generator uses — `buildHintPrompt`, action descriptions, never the word
itself); the local fallback (word count + first letter + action phrase)
shows instantly while Gemini thinks and stays if Gemini fails or leaks
the word. Without a key the whole round runs offline on the local clue.
A "Skip this word →" button replaces tilt-to-skip — the phone is in
your hand, so you tap.

**Kids & family mode.** One toggle in Settings. When on, the game uses
a curated 50-word clean list (`src/decks/kids.json` — animals, actions,
objects, nothing adult) instead of the deck's words, and the word
renders bigger (64pt instead of 46pt) on the game screen, the daily
screen, and solo. Nothing else changes: the store and AI decks stay
exactly as they are — words + bigger text only, by design.

**Checks:** `bash scripts/phase5-check.sh` — 26 checks: daily-word
determinism (same date = same word, neighbouring dates differ, a month
of words varies), streak math including the grace rule and month/year
boundaries, the kids list (50 unique, short, plain, no banned words),
and the solo clue fallback (never leaks the word).

**Honest limit:** like everything else in this build, Phase 5 is
untested on a real phone — no device here. The daily round, the solo
clue flow (including the live Gemini call), and the kids-mode word size
all need a first play on hardware: play the daily word, play a solo
round with and without a Gemini key, and turn kids mode on for one
party round.

## Phase 6 — creator marketplace + multi-language decks

**Community marketplace.** One section inside the Store screen — no new
top-level navigation, no Home button. It is on-device only: there is no
server and no real money in this phase.

- **Publish:** from the Store → "Publish a deck" (a sub-screen, one tap
  away). Source is one of your AI decks or a hand-made list typed there
  (one word per line, 10–100 words). Title + price: Free, $0.99, $1.99
  or $4.99, one-time. Publishing saves the deck on this phone and opens
  the native share sheet with the deck + its import code.
- **Share / import:** a deck travels as text (title + word list) and as
  an import code (`ACTUP1.…`, a base64url-encoded deck — see
  `src/game/marketplace.ts`). "Import a deck" in the marketplace
  pastes a code and adds the deck locally. All local, no server.
- **Sell:** buying a community deck is a simulated (TEST MODE) purchase
  — the same "no real money moves" confirm as the deck store. The
  creator's cut is tracked on-device in a ledger
  (`src/store/useCreatorStore.ts`): sales count + simulated earnings.
  Since no other players exist on this phone yet, a sale is recorded
  with the clearly-labelled "Simulate a sale (test)" action on a
  published paid listing — it exercises the ledger math before real
  sales ever exist.
- **The split (the plan, not a live payout):** the creator keeps 70% of
  the sale price, Act Up keeps 30%. The marketplace screen states this
  and the payout gap in one honest line.
- **Seeded so it is not empty:** three bundled community decks —
  Wedding Party (free), Football Fans ($1.99), Birthday Bash ($0.99),
  40 words each (`src/decks/marketplace-*.json`). World Pass does NOT
  open marketplace decks — they are sold by their creators, not by
  Act Up.

**Real payouts — what still needs the user (not built, nothing invented):**
a payout provider/account (e.g. Paystack or Stripe Connect, to pay
creators real money) and a backend to hold real listings (so a deck
published on one phone can be found and bought on another). Until both
exist, every marketplace sale stays simulated and the ledger stays
labelled test.

**Multi-language decks.** The language is a property of the deck
(`DeckMeta.language`, default `'en'`), shown as a small label on the
deck card — not a new screen. The game screen passes the deck's locale
to speech recognition, and the matcher strips diacritics and folds
Twi ɛ/ɔ, so French "café" matches a spoken "cafe" and Twi "Ɔdɔ"
matches a spoken "odo" (`src/game/matcher.ts`).

- **Twi Edition** (`src/decks/twi.json`, 50 words, $4.99,
  `actup_deck_twi`), **French Edition** (`src/decks/french.json`,
  50 words, $4.99, `actup_deck_french`) and **Spanish Edition**
  (`src/decks/spanish.json`, 50 words, $4.99, `actup_deck_spanish`)
  — all three in the store, all three in the Play Console flip
  checklist above.
- **Twi review note — read this before release:** the Twi word list is
  a first version and has NOT been reviewed by a native speaker. It
  must be checked by one (spelling with ɛ/ɔ, everyday usage, every
  phrase actable) before the Twi deck ships. The same note is a code
  comment in `src/decks/registry.ts`.
- **Coming soon, structured as addable:** Ga, Ewe and Hausa
  are coming-soon registry entries (same as Music/Football). The
  pattern is documented in `src/decks/registry.ts`: add the JSON list,
  add the registry entry, create the product id, add the speech locale
  in `src/game/languages.ts` if it is not there yet — the mic and the
  matcher follow automatically.

**Checks:** `bash scripts/phase6-check.sh` — 42 checks: import-code
round-trips (English, French accents, Twi ɛ/ɔ, emoji) and rejection of
bad/tampered codes; the 70/30 split adding back to the exact price at
every price point; publish validation; speech locales; matcher
diacritic/Twi folding; Twi/French lists (50 unique each) and the three
seed decks (40 unique, family-friendly each).

**Honest limit:** Phase 6 is untested on a real phone — no device here.
First hardware play must cover: a Twi round and a French round (does
the phone's speech service actually recognise `ak-GH` and `fr-FR`? —
Akan support is thin, see `src/game/languages.ts`), a simulated
marketplace purchase, publishing a deck and importing its code on a
second phone, and the share sheet.

## Phase 7 — live & social (async first)

**Weekly tournament — async bracket, on this phone.** One entry point:
the single "Events" button on the deck select screen (next to "Play
solo"). The Events screen hosts the tournament and battle mode — Home
is untouched. Each week (Monday–Sunday, local date) a themed deck is
the tournament deck, rotating deterministically through Everyday,
Ghana, Nigeria, Movies, 90s Hits, and a tournament-only 50-word deck
(`src/decks/tournament.json`, only playable through the tournament).
The bracket is three rounds — quarter-final, semi-final, final — each
a normal 60-second round on the week's deck, and the score needed to
advance rises each round: **5, then 8, then 10**. Win the final and
you are the week's champion. Progress persists across the week
(`src/store/useTournamentStore.ts`); a new week resets the bracket on
Monday. Your weekly total (best score per stage, summed) goes on a
**LOCAL leaderboard — this phone only**, labelled as such on the
screen. There is no global board yet: the live version (real
opponents, matchmaking, a worldwide leaderboard) is a DESIGN, not a
build — see `docs/live-tournaments-design.md` for what a backend must
provide (matchmaking, score submission, anti-cheat basics, leaderboard
reads) and what breaks first. Nothing about live play is invented or
pretended in the app.

**Battle mode — two teams, same words.** From the Events screen: name
two teams, Team A plays a 60-second round, then Team B plays the
**identical word list in the identical order** — one seeded shuffle
(`src/game/battle.ts` + `src/game/queue.ts` `buildBattleQueue`), the
seed generated once per battle and shared by both teams. The rounds
reuse the game screen (`/game` with `mode=battle` + the seed); battle
rounds record nothing in the deck's freshness history, so a battle
never tilts normal play. Most correct words wins; a tie on correct
goes to the team that skipped fewer words; a tie on both is a draw
(both rounds are the same fixed 60 seconds, so time cannot separate
them). One screen (`src/app/battle.tsx`) for setup, the mid-battle
handoff, and the results.

**Creator decks — structure + one sample.** `DeckMeta` gained
optional `creator?: { name, handle? }` and `limitedUntil?: string`
(ISO date). The store and deck list show "Creator Deck · \<name\>"
when set, and a "Limited time · until \<date\>" label when set. Expiry
rule: an expired limited deck can no longer be bought, but a deck
already owned stays playable ("yours to keep"). The sample deck is
**"Creator Spotlight — Sample Deck"** (`src/decks/creator-sample.json`,
50 family-friendly words, free, creator name "Sample Creator",
limited until 31 Dec 2027) — it is CLEARLY a placeholder proving the
format. No real celebrity or influencer name is used anywhere, and no
real person is claimed to endorse the app; a real creator's name goes
in only once that creator has agreed.

**Checks:** `bash scripts/phase7-check.sh` — 52 checks: the week
(Monday–Sunday, year boundary), the deterministic deck rotation, the
5/8/10 thresholds and advancement, the weekly total and local-board
ranking, battle fairness (same seed = identical order, different seed
= different order, input never mutated), the winner rule, creator
expiry (live at noon on the last day, expired the day after) and
status labels, and both word lists (50 unique, family-friendly each).
Phase 5 (26) and Phase 6 (42) checks re-run clean — no regression.

**Honest limit:** Phase 7 is untested on a real phone — no device
here. First hardware play must cover: a full weekly bracket round
from the Events screen (does the "you advanced" banner show, does the
local board update), a whole battle (Team A round → handoff → Team B
round on the same words in the same order → results), and the sample
creator deck's labels in the store and on the deck list. Note the
battle edge case: both teams play the same seeded list only while the
deck and the kids-mode setting stay unchanged mid-battle — toggling
kids mode between the two rounds would change the words.

## Phase 8 — beyond the phone (team packs + TV mode)

**B2B team-building packs.** `DeckMeta` gained an optional
`teamPack?: { audience: 'school' | 'church' | 'company' | 'general';
eventFriendly: boolean }` (see `src/game/teamPacks.ts`). Three packs,
50 clean, event-friendly words each, $49.99 one-time (B2B pricing —
these are event packs, not consumer decks):
**School Team Pack** (`src/decks/teampack-school.json`,
`actup_teampack_school` — classroom & campus words), **Church Team
Pack** (`teampack-church.json`, `actup_teampack_church` — fellowship
& community words, warm and general, no doctrine test), **Company
Team Pack** (`teampack-company.json`, `actup_teampack_company` —
office & teamwork words). One entry point: a "Team Packs" section
inside the Store (same pattern as the marketplace section) — no new
top-level navigation, no Home button. The packs also show on the deck
list with a "Team Pack · School/Church/Company" label. World Pass
covers them like any deck.

**Real org sales — what still needs the user (not built, nothing
invented):** a way for an org to buy many seats under one invoice
(bulk / org licensing), and a contact route for the org to reach
Act Up (e.g. an email or a form). Until both exist, a pack is bought
like any single deck — one phone, one purchase, simulated while the
store is in TEST MODE — and the Store says so in one honest line.
No org accounts, no invoicing, and no bulk pricing exist in this
build.

**TV / cast mode — the feasible version.** One "TV mode" button on
the deck select screen (next to "Play solo" and "Events" — the third
and last mode button on that screen). One setup screen: pick a deck
(yours only — locked decks live in the Store), pick a round length
(30 / 60 / 90 seconds), then either show the big word on this phone
(prop it up as the display) or join with a code. The display shows
the word GIANT, the timer large, and a manual "Next word" advance —
no mic, no scoring, no speech recognition on this screen; the acting
and guessing happen in the room, in front of it. The game screen is
untouched.

**The second-device trick — and its limit.** The host's code
(`ACTUPTV.…`, see `src/game/tvSession.ts`) carries the deck id, a
seed, and the round length. The second device pastes the code and
rebuilds the IDENTICAL word queue with the same seeded shuffle
(`src/game/queue.ts`) — same code, same words, same order. There is
NO live sync: the TV screen advances by hand — it does not follow
the host automatically, and the timer is not synced. The display
screen and the join screen both say so in one line. The live version
(host advances, TV follows, timer in sync) needs a backend sync
channel — written up in
`docs/remote-play-live-seasons-design.md` ("TV / cast mode — live
version"), consistent with the Firebase RTDB remote-play design.
No backend is built here.

**Checks:** `bash scripts/phase8-check.sh` — 40 checks: TV session
code round-trips (all round lengths, all three team-pack deck ids),
same code = identical queue on both devices, tampered codes rejected
(wrong prefix, garbage body, wrong version, bad round length, empty
deck/seed), the seeded queue (permutation, deterministic, input
never mutated), team-pack labels, and all three word lists (50
unique, short, family-friendly each, no word shared between packs).
Phase 5 (26), Phase 6 (42) and Phase 7 (52) checks re-run clean — no
regression.

**Honest limit:** Phase 8 is untested on a real phone — no device
here. First hardware play must cover: a team pack bought (simulated)
and played from the Store, the TV word actually readable across a
room (giant type on a real screen, in a real hall), and the
two-device flow end to end (host shows a code, second phone joins
it, both show the same words in the same order, advancing by hand
in step).

## Extras — hum-it mode + funny celebration voices

**Hum-it mode.** Friends hum a song, the player guesses the song
title by voice. One entry point: a "🎵 Hum it" link on the song
deck's own card on the deck select screen — 90s Hits now, the Music
deck when its words land (both carry `songDeck: true` in the
registry; coming-soon decks show SOON, not the link). No new
top-level button anywhere, Home untouched. The round reuses the
game screen with `mode=humit` (same pattern as battle mode): the
phone shows the song title outward, the instruction reads "Hum it —
no words!" instead of the acting instruction, and the player shouts
the title. The matcher already handles multi-word titles; hum-it
adds only a "The …" strip (`src/game/humIt.ts` — "The Macarena"
matches a shouted "macarena") and a singable-titles filter (drops
blanks, numbers-only entries and bare years). The 90s Hits list was
checked by hand: **all 50 entries are real 90s song titles**, so all
50 pass the filter — if a future song list sneaks in an artist name
or a non-title, the filter cannot tell, and that list needs a human
check, same as the Twi list. Hints in hum-it mode are the local
humming nudge only ("Hum the chorus · 3 words · starts with B ·
90s Hits") — never a Gemini action description, because there is
nothing to act. Hum-it rounds are logged with `mode: 'humit'` on
`game_started` / `round_completed`. A hum-it round plays the
singable titles even with kids mode on (the kids list is not songs,
and song titles are clean already).

**Funny celebration voices.** The spoken celebration can be an
announcer (low + slow, pitch 0.7 / rate 0.85), a robot (very low +
flat, 0.5 / 0.9), or a hype friend (high + fast, 1.15 / 1.05). One
row in Settings — "Celebration voice", three choices, persisted in
`useSettingsStore` — and the game, daily-word and solo celebrations
all read it (`src/game/speakCelebration.ts`). The celebration
phrases themselves are unchanged. The voice presets live in
`src/game/celebrations.ts` (`CELEBRATION_VOICES`,
`celebrationVoiceOptions`); the default is hype, which is exactly
the delivery the app already used, so nothing changes for existing
players until they pick a voice.

**Honest limit:** true distinct voices depend on the device's
installed text-to-speech voices. When the phone exposes a matching
voice by name (e.g. iOS "Daniel" for the announcer, "Zarvox" for
the robot), it is used; otherwise pitch and speed carry the
character — that is the guaranteed part. On most Android phones the
name hints will not match anything, so the three voices will sound
like the same voice at three pitches/speeds. How different they
actually sound has never been heard here — no phone — so the first
hardware play must listen to all three and judge whether the
pitch/rate gaps are wide enough.

**Checks:** `bash scripts/extras-check.sh` — 46 checks: voice
presets (valid, distinct, in the safe 0.5–2.0 band, default = hype),
voice picking (named voice on a match, none otherwise, wrong
language ignored), the singable filter (all 50 nineties titles pass),
title matching (multi-word, any order, "The …" optional,
punctuation stripped), the hum-it hint, and the wiring (registry
flag, deck-card entry, game screen, Settings row, persisted
setting, all three celebration call sites). Phase 5 (26), Phase 6
(42), Phase 7 (52) and Phase 8 (40) checks re-run clean — no
regression.

## Permissions

- Android: `RECORD_AUDIO` — added automatically by the
  `expo-speech-recognition` config plugin. `com.android.vending.BILLING`
  is declared in `app.json` for Play Billing.
- iOS: `NSSpeechRecognitionUsageDescription` +
  `NSMicrophoneUsageDescription` — declared in `app.json` (and by the
  plugin as a fallback).

## What is in this build vs what comes next

**In this build (MVP + Phase 2 + AI decks):**

- Home, deck select, how-to-play, game, results
- Onboarding: continent → country picker, home deck free
- Everyday deck free and playable (100 words)
- Ghana, Nigeria, Movies, 90s Hits decks (50 words each) — home deck
  free, the rest $4.99 one-time in the store
- Twi Edition and French Edition (50 words each, $4.99) — the mic
  listens in the deck's language; Ga, Ewe, Hausa and Spanish are
  coming soon
- Community marketplace inside the Store: publish a deck (AI or
  hand-made), share it as text + import code, import a deck from a
  code, buy community decks (simulated, TEST MODE) — creator keeps
  70%, Act Up 30% (planned split, simulated ledger; real payouts are
  a later step — see Phase 6)
- Weekly tournament (async bracket, on this phone) + battle mode
  (two teams, same words) under one "Events" button on the deck
  select screen; local leaderboard only — live global play is a
  design doc, not a build (see Phase 7)
- Creator decks: "Creator Deck" + creator name and "Limited time"
  labels in the store and deck list; one free sample deck
  ("Creator Spotlight — Sample Deck", placeholder — no real creator)
- B2B team-building packs: School, Church and Company Team Packs
  (50 clean, event-friendly words each, $49.99) in one "Team Packs"
  section inside the Store — bulk/org licensing is a later step
  (see Phase 8)
- TV mode: one "TV mode" button on the deck select screen — the word
  renders giant with a large timer and a manual "Next word" advance,
  on this phone or on a second device via a shareable session code.
  No live sync yet: the TV screen advances by hand (see Phase 8)
- Hum-it mode: a "🎵 Hum it" link on the 90s Hits deck card — friends
  hum the song, you shout the title (see Extras)
- Celebration voices: announcer, robot or hype friend, picked in
  Settings — the spoken celebration changes voice, the phrases don't
  (see Extras)
- Deck store: World Pass subscription ($14.99/mo or $99.99/yr) +
  Lifetime Pass ($199.99 once), restore purchases,
  coming-soon country decks (Kenya, South Africa, UK, US, Canada,
  India, Brazil, Australia)
- AI decks: type any topic, Gemini generates a 50-word deck (own free
  key in Settings); 3 bundled sample decks; World Pass perk, one free
  deck for everyone; saved decks stay playable if the pass lapses
- Deck freshness: recent words held back, fresh shuffle every round
- Daily word: one word a day, the same for every player, with a streak
  (one missed day forgiven — see below)
- Solo mode: play alone, the AI gives the clues (Gemini key, or offline
  fallback) — one button on the deck select screen
- Kids & family mode: clean words only, bigger words on screen
  (Settings toggle)
- Usage stats (on-device only): games played, words guessed, decks
  used, in Settings — no network, no tracking, clearable
- Speech-to-text matching, celebration, tilt-to-skip, 60s timer
- Hum-it mode (song decks) + funny celebration voices (see Extras)
- Clip Studio v1: share the round from the results screen — styled
  recap card as a PNG image via the native share sheet, text recap as
  fallback, plus the one-line screen-recording TikTok tip

**Not in this build — next steps:**

- **Real payments** — flip `DEV_STORE_MODE` to false after the Play
  Console products above exist; test with Play license testers
  (full ordered flip checklist: README §2b).
- **Real marketplace payouts** — a payout provider/account (e.g.
  Paystack / Stripe Connect) + a backend to hold real listings, so a
  deck published on one phone can be found and bought on another. Until
  then every marketplace sale stays simulated and the ledger stays
  labelled test.
- **Real org licensing for team packs** — bulk / multi-seat buying
  under one invoice + a contact route for orgs. Until then a team pack
  is bought like any single deck (see Phase 8).
- **Live TV casting** — the host advances a word and the TV follows
  automatically, timer in sync. Needs the backend sync channel
  written up in `docs/remote-play-live-seasons-design.md` ("TV / cast
  mode — live version"). Until then TV mode advances by hand (see
  Phase 8).
- **Crash reporting + product analytics** — Sentry + PostHog, release
  step, NOT installed yet (no DSN/key exists); exact commands in the
  README release checklist. The on-device stats log already exists.
- **Rewarded ads** — watch an ad, play a locked deck for one round.
  Needs an AdMob account first (his step).
- **Clip Studio v2** — post straight into TikTok / Instagram Stories
  from inside the app (no share-sheet hop). Needs `react-native-share`
  + a Facebook App ID + a dev-build rebuild. Video stays manual: the
  app cannot record the screen; the player records with the OS screen
  recorder and posts the clip themselves.
- **iOS release** — needs a Mac for the build + a $99/yr Apple Developer
  account; the code is already cross-platform.
- **Play Store listing** — listing pack ready in `docs/play-listing.md`
  (title, descriptions, category, rating guidance, feature graphic,
  screenshot shot-list). EAS Build + submit when the MVP is tested
  (`eas build --profile production`, then Play Console — internal
  track first, see the release checklist above).

## Honest limits (test these first on a real phone)

- The mic cannot tell **who** said the word. If a friend blurts it out,
  it counts — same as real charades.
- Speech recognition quality depends on the phone and the room. A noisy
  party or a strong accent can miss; the matcher is forgiving, but test it
  in a real round before trusting it.
- Some Android speech services need internet. On-device recognition
  (Google's `com.google.android.as`) works offline when installed.
- Tilt-to-skip needs an accelerometer; every modern phone has one, but
  the threshold may want tuning after the first real game night.
- Dev-mode unlocks live on the device. Clear them (Settings → Reset demo
  unlocks, or clear app data) before release testing, or a tester keeps
  decks they never paid for.
- The live subscription flow (real purchase, expiry, restore after
  cancel) cannot be tested here — no Play products exist yet. Test it
  with Play license testers once the products are created.
- Clip Studio v1 is untested on hardware here — no phone. The share
  sheet, the card capture, and the image share have never run on a
  device: first test on a real phone is play a round, tap "Share your
  round", and confirm the PNG looks right in TikTok/WhatsApp. The card
  is a static image, not video — a video recap still needs the player
  to screen-record the round with the OS recorder first.

## Project layout

```
act-up/
  app.json                 Expo config (permissions, package id, plugins)
  src/
    app/                   Screens (Expo Router): index, decks, how-to-play,
                           game, results, onboarding, store, settings, ai-deck,
                           daily, solo, events, battle, tv
    ai/                    gemini.ts, deckGenerator.ts, sampleDecks.ts, samples/
    analytics/             events.ts — on-device usage stats, no network
    components/            CelebrationOverlay (confetti + big text)
    decks/                 Deck JSON files + registry.ts (kids.json = the
                           50-word clean list for kids mode; tournament.json
                           = the weekly bracket deck; creator-sample.json =
                           the placeholder creator deck; teampack-*.json =
                           the three B2B team packs)
    game/                  matcher.ts, queue.ts, history.ts, celebrations.ts,
                           humIt.ts, speakCelebration.ts, dailyWord.ts,
                           streak.ts, languages.ts,
                           marketplace.ts, tournament.ts, battle.ts,
                           creatorDecks.ts, teamPacks.ts, tvSession.ts
    hooks/                 useSpeechRecognition, useTiltToSkip, useRoundTimer
    iap/                   shop.ts — store logic (dev mode + react-native-iap)
    regions.ts             Continents + countries for onboarding
    store/                 useGameStore, useSettingsStore, useShopStore,
                           useAiDecksStore, useDailyStore, useCreatorStore,
                           useTournamentStore, useBattleStore
    theme.ts               Colours + round length
```
