# Act Up — program roadmap

The build order for the whole program. Phases A and B are the current program;
Phases 5–8 and the extras were approved by the user (Sun 29 Nov 2026) and are
QUEUED — they start only after Phase A+B is verified. Do not start them early
and do not reorder them.

## Status

- **Phase A — production-ready:** DONE and verified (GitHub, EAS, icon/splash,
  privacy policy, Play listing, hardening). GitHub repo creation is BLOCKED
  on the user's two taps (create the empty repo + grant the Muse GitHub App
  access); local commit `b011391` is ready to push.
- **Phase B — next big thing:** DONE and verified (clip studio v1, AI game master,
  remote play + live seasons DESIGN ONLY).
- **Phases 5–8 + extras:** approved, queued, not started — except
  Phase 5, Phase 6, Phase 7, Phase 8 and the Extras, which are DONE
  (see below). The whole program is now built.

## Phase 5 — Retention & solo

**DONE (Sun 29 Nov 2026).** Daily word (one global word a day, derived
deterministically from the date — same word for every player, no server,
fully offline), streaks, solo mode, kids & family mode. Entry points,
one each: daily word = one card on Home; solo = one button on the deck
select screen; kids mode = one toggle in Settings. Game screen layout
untouched (word renders bigger in kids mode only).

- **Streak grace rule:** one missed day does NOT break a streak — the
  streak only resets after TWO consecutive missed days. A 30-day streak
  survives one forgotten day, but not a forgotten weekend. Stated in
  code (`src/game/streak.ts`), README, and here.
- **Solo mode:** the AI gives action-description clues (Gemini, reusing
  the existing key setup) and the player guesses alone; without a key
  the local fallback clue runs the whole round offline. Phone in hand,
  clue on screen, 60-second rounds, several words per round.
- **Kids & family mode:** curated 50-word clean list
  (`src/decks/kids.json`), bigger words on screen. Store and AI decks
  stay as-is — words + bigger text only, by design.
- **Checks:** `bash scripts/phase5-check.sh` — 26 checks pass.
  Untested on a real phone (no device here): first hardware play must
  cover a daily round, a solo round with and without a Gemini key, and
  one kids-mode party round.

## Phase 6 — Creator economy

**DONE (Sun 29 Nov 2026).** Deck marketplace (on-device only: publish
from an AI deck or a hand-made list, share as text + import code,
import from a code, simulated TEST MODE purchases, on-device creator
ledger with the planned 70/30 split) + multi-language decks (Twi +
French live, 50 words each, $4.99; Ga, Ewe, Hausa, Spanish as
coming-soon entries with a documented add-a-language pattern). Entry
points, one each: marketplace = one section inside the Store;
languages = a property of the deck (label on the card, locale to the
mic). Home and the game screen untouched (game screen only passes the
deck's locale to the recognizer — no new UI).

- **Payout gap (still open, needs the user):** real payouts need a
  payout provider/account (e.g. Paystack / Stripe Connect) + a backend
  to hold real listings. Until both exist, marketplace sales stay
  simulated and the ledger stays labelled test. Nothing about that
  step is invented.
- **Twi review note:** the Twi word list is a first version, NOT
  reviewed by a native speaker — it must be checked by one before the
  Twi deck ships.
- **Checks:** `bash scripts/phase6-check.sh` — 42 checks pass.
  Untested on a real phone (no device here): first hardware play must
  cover a Twi round and a French round (does the phone's speech
  service recognise `ak-GH` and `fr-FR`?), a simulated marketplace
  purchase, and publishing a deck + importing its code on a second
  phone.

## Phase 7 — Live & social

**DONE (Sun 29 Nov 2026).** Async weekly tournament (Monday–Sunday,
local date; deck rotates deterministically through Everyday, Ghana,
Nigeria, Movies, 90s Hits + a tournament-only deck; bracket rounds
quarter-final 5, semi-final 8, final 10, champion on winning the
final; local leaderboard, this phone only) + battle mode (two teams,
same words in the same order via one seeded shuffle; most correct
wins, tie-break fewest skipped, then a draw) + creator decks
(`creator` + `limitedUntil` on DeckMeta, shown in the store and deck
list; expired limited decks unbuyable but playable if owned; one free
sample deck, "Creator Spotlight — Sample Deck", creator "Sample
Creator" — a placeholder, no real person). Entry points, one each:
tournaments + battle mode under the ONE "Events" button on the deck
select screen; creator decks as a deck property in the Store/deck UI.
Home and the game screen untouched (the game screen only routes
tournament/battle rounds back to Events/Battle instead of Results —
no new UI on it). The live version (real opponents, matchmaking, a
global leaderboard) is a design doc:
`docs/live-tournaments-design.md` — not a build, nothing invented.

- **Checks:** `bash scripts/phase7-check.sh` — 52 checks pass.
  Phase 5 (26) and Phase 6 (42) re-run clean.
  Untested on a real phone (no device here): first hardware play must
  cover a full bracket round from the Events screen, a whole battle
  (both teams, same words/order, results), and the sample creator
  deck's labels.

## Phase 8 — Beyond the phone

**DONE (Sun 29 Nov 2026).** B2B team-building packs (School, Church,
Company — 50 clean, event-friendly words each, $49.99, one "Team
Packs" section inside the Store; bulk/org licensing, invoicing and
org accounts are a later step — see the README, Phase 8) + TV / cast
mode, the feasible version (one "TV mode" button on the deck select
screen — the third and last mode button there; giant word + large
timer + manual "Next word" on one display screen; a second device
joins with a shareable session code and rebuilds the identical word
queue from the same seed — no live sync, the screen advances by
hand, and the screen says so). Home and the game screen untouched.
The live-TV gap (host advances, TV follows, timer in sync) is
written up in `docs/remote-play-live-seasons-design.md`, consistent
with the Firebase RTDB remote-play design — not built.

- **Checks:** `bash scripts/phase8-check.sh` — 40 checks pass.
  Phase 5 (26), Phase 6 (42) and Phase 7 (52) re-run clean.
  Untested on a real phone (no device here): first hardware play must
  cover a team-pack purchase + round, the TV word's readability
  across a room, and the two-device session-code flow end to end.

## Extras (fold into the phases above where they fit)

**DONE (Sun 29 Nov 2026) — the last phase of the program; everything
in this roadmap is now built.** Hum-it mode: friends hum a song, the
player guesses the song title by voice (STT matches the title). One
entry point — a "🎵 Hum it" link on the song deck's own card (90s
Hits now, Music when it lands; `songDeck: true` in the registry).
The round reuses the game screen with `mode=humit` (same pattern as
battle mode): the instruction reads "Hum it — no words!", hints are
the local humming nudge only (never a Gemini action description),
and titles match with a "The …" strip plus a singable-titles filter
(`src/game/humIt.ts`). The 90s list was checked by hand — all 50
entries are real 90s song titles. Funny celebration voices: the
spoken celebration can be an announcer, a robot, or a hype friend
(a voice picker in Settings — one row, three choices, persisted;
game, daily and solo all read it; phrases unchanged). Pitch/rate is
the guaranteed part — true distinct voices depend on the device's
installed TTS voices (see the README, Extras, for the honest limit).

- **Checks:** `bash scripts/extras-check.sh` — 46 checks pass.
  Phase 5 (26), Phase 6 (42), Phase 7 (52) and Phase 8 (40) re-run
  clean.
  Untested on a real phone (no device here): first hardware play must
  cover a hum-it round on 90s Hits (does the room hum, does the mic
  catch the title, does the hint feel right) and listening to all
  three celebration voices (are the pitch/rate gaps wide enough, or
  do they sound like one voice at three speeds).

## The design constraint — hard rule from the user

DO NOT clutter or bloat the app or screens, do not overwhelm the player.

- One primary action per screen. The game screen is sacred — word, timer,
  score, nothing else added to it.
- Each new feature enters through exactly ONE place, in its natural home:
  daily word is one card on Home; solo mode is one button on the mode
  select; marketplace lives inside the Store; languages live inside deck
  settings; tournaments live under one "Events" entry.
- Progressive disclosure: advanced things hide one tap away, never on the
  main screens. No new top-level navigation items beyond one "Events" entry
  if truly needed.
- Every new screen must earn its place: if a feature can live inside an
  existing screen, it does. No feature may add more than one new top-level
  entry point.
- Keep the Home screen to: Play, Create AI deck, Daily word card, decks.
  Nothing else.

## Verification (after every phase)

`npx tsc --noEmit` clean, `npx expo-doctor` 20/20, `npx expo export
--platform android` and `--platform ios` bundle.

## Hard limits (whole program)

No store submissions, no accounts or API keys created, no money spent, do
not flip DEV_STORE_MODE, do not touch his other projects (Intimate,
nascard, vitacheck, Wewopay).

## Internationalization — global, not Africa alone

Added 29 Nov 2026, his correction: the game is GLOBAL. 20 new country
editions (50 actable, locally flavoured words each, $4.99 one-time,
`actup_deck_<code>`) plus the Spanish language deck (50 words in
Spanish, $4.99, `actup_deck_spanish`, `es-ES` locale, diacritic
folding like French):

- Picker countries that had no deck: UK, USA, Canada, India, Brazil,
  Kenya, South Africa, Australia.
- Wider world: France, Germany, Spain, Italy, Japan, China, South
  Korea, Mexico, Egypt, Turkey, Argentina, Netherlands.
- Every picker country now maps to its deck (`src/regions.ts`); each
  country's edition is FREE for its home country (existing
  `countryId` rule in `src/iap/shop.ts` — no new logic needed).
- Spanish joins Twi and French as a live language deck
  (`isLiveLanguage` in `src/game/languages.ts` now includes `es`).
- Play products: 33 total (was 12) — see the README flip checklist.
- No new screens, no new top-level navigation: decks appear in the
  Store via the registry, countries in the existing picker.

Checks: `bash scripts/i18n-check.sh` — new-deck word lists (50 unique
each, no duplicates within/across decks, no empties), product-id
uniqueness, regions mapping completeness, Spanish live-language flag.
