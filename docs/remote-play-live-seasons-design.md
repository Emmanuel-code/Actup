# Act Up — Remote Play + Live Seasons: Design Document

**Status:** Design only. No code, no backend, no accounts, no money, no store submission.
**App:** Act Up — Expo SDK 58 / React 19 / TypeScript, Expo Router (`src/app/`), Zustand + AsyncStorage, `react-native-iap` (World Pass $14.99/mo or $99.99/yr, Lifetime Pass $199.99 once), Gemini AI decks, country/continent picker, deck freshness (last-5-rounds history, recent words held back).
**Already in place, relevant to this design:** `expo-updates` (OTA via EAS Update is installed), `expo-linking` (deep links exist for party invites), `expo-speech-recognition` + `expo-speech` (mic + spoken celebration), `expo-sensors` (tilt-to-skip), `expo-keep-awake` (screen stays on during a round).
**Existing stores:** `useGameStore` (selected deck + last result), `useShopStore` (purchases), `useSettingsStore`, `useAiDecksStore`. Remote play and seasons will add new stores — they do not rewrite the existing ones.

---

## 1. Remote Play

### 1.1 The idea in one sentence

Friends in different cities play the same charades round together: one person holds the phone on their forehead, everyone else acts on a video call, and the game — not the video call — keeps the word, the timer, and the score in sync.

### 1.2 How it works from the player's side

1. **Host starts a party.** From Home, the host taps **Play with Friends → Start a Party**, picks a deck, and gets a party: a short invite link (`actup://party/ABCD12` — handled by the already-installed `expo-linking`) plus a 6-character code for people who'd rather type it in. The link opens in WhatsApp, SMS, or anywhere else; joining needs no account.
2. **Friends join.** Each friend taps the link (or enters the code) and lands in the party lobby with a display name they type on the spot — no sign-up, no profile. The lobby shows who's in, who's the host, and the chosen deck. Host taps **Start**.
3. **Who holds the phone.** Exactly one player is the **Guesser** each round: the phone goes on their forehead, exactly like local play. Everyone else is an **Actor**. The Guesser is the only screen that shows the word; Actors see a "You're acting — [Name] is guessing" screen with the round timer and the live score, but **not** the word.
4. **How the word syncs.** The Guesser's phone is the source of truth for the current word. When a word is guessed or skipped, the Guesser's phone pushes that event to the room; every Actor's screen updates within ~1 second (score +1, next word indicator — never the word itself). The word itself is only ever sent to the Guesser's device.
5. **How turns pass.** After each 60-second round, the Guesser role rotates to the next player in the party (host order, then round-robin). The new Guesser gets a "Your turn — put the phone on your forehead" prompt with a 5-second countdown; Actors see "Next up: [Name]". A full game is one round per player (a 4-player party = 4 rounds), then a party results screen with everyone's totals.
6. **How the mic / celebration works when players are remote.** This is the trickiest part, and the design is deliberately simple:
   - **The mic listens on the Guesser's phone only.** The Guesser says the word out loud — the Actors hear it over the video call, same as if they were in the room. `expo-speech-recognition` runs on the Guesser's device exactly as it does in local play; nothing about the speech pipeline changes.
   - **The celebration fires on the Guesser's phone** (confetti + spoken "Awesome! You got it right!") and a `word-guessed` event is pushed to the room, so every Actor's phone plays a small celebration too (a chime + "+1" pop). Actors hear the Guesser celebrate twice — once over video, once on their own phone — which is fine; it reads as shared excitement, not a bug.
   - **Tilt-to-skip stays local to the Guesser's phone** (`expo-sensors` already does this). Actors get a "Skip" button on their screen as a fallback in case the Guesser can't tilt — it sends a skip event to the room.
   - **The video call is separate from the game.** Players are already on WhatsApp / FaceTime / whatever they use. The game never touches the call's audio; it only needs the Guesser's mic for speech recognition, which works because the Guesser's voice is in the room with their own phone. (One real-world caveat: if a player joins the video call on the *same* phone that's running the game, the call audio can fight the speech recognizer. The lobby should nudge: "Join the video call on a second device if you can." This is a tip, not a blocker — most people have a second device or play with the call on speaker.)

### 1.3 Technical options

| Option | What it is | Verdict |
|---|---|---|
| **(a) Piggyback video + sync game state** | Players use their own video app (WhatsApp/FaceTime). The game syncs only words, turns, timer, and score through a lightweight realtime backend (Firebase Realtime Database — see §1.4). | **Build this first.** |
| **(b) In-app video (WebRTC)** | The game itself hosts the video call (e.g. LiveKit / Agora / raw WebRTC). | **Later, maybe never.** |

**Why (a) first:**

- **Video is the hard part; state sync is the easy part.** Reliable group video (echo cancellation, bandwidth adaptation, backgrounding, battery) is a whole product. WhatsApp and FaceTime already solved it, for free, on every phone the players own. Rebuilding it would cost months and still be worse.
- **Zero new permissions or native modules.** In-app video needs camera/mic permissions inside the game, a WebRTC native module, and a TURN server for players behind strict NATs. Option (a) needs none of that — the game only uses the mic it already uses.
- **Latency doesn't matter for state, only for video.** A word-guessed event arriving 500ms late is invisible; a video frame arriving 500ms late is unplayable. Option (a) puts the latency-sensitive work on apps built for it and keeps the latency-tolerant work for us.
- **Faster to a real test.** Option (a) is a rooms + events backend and a few screens. It can be prototyped with 3–4 friends on a weekend. Option (b) is a multi-week integration before anyone can play a single round.
- **Players already have a video habit.** Nobody wants a third video app. The invite flow ("join the WhatsApp call, then tap this link") matches how people actually arrange a game night.

**When (b) would make sense:** only if remote play becomes the app's main mode *and* players complain about juggling two apps — e.g. a "one tap and you're in the game *and* the call" experience becomes the selling point. Even then, buy it (LiveKit Cloud / Agora) rather than building raw WebRTC.

### 1.4 Backend needs

**Choice: Firebase Realtime Database (RTDB), not Firestore, for the live room.** Rounds are a stream of tiny events (word guessed, skip, timer tick, turn change) where sub-second fan-out to 2–6 devices matters and the data is ephemeral — a room lives for an hour and is then deleted. RTDB's websocket fan-out and per-path listeners fit that shape; Firestore's document model and pricing-per-read fit the leaderboard (§2) better. One Firebase project (the existing VitaCheck project can host it, or a fresh Act Up project — decide at build time; a fresh project keeps game data separate from the hackathon project) serves both.

- **Rooms.** A room is created by the host, lives in RTDB at `/rooms/{roomCode}`, and is deleted by a Cloud Function (or a client-side cleanup) 2 hours after the last activity. No accounts: players authenticate with Firebase **Anonymous Auth** — a throwaway UID per install, no email, no password, nothing to sign up for.
- **Presence.** Each player writes a heartbeat (`lastSeen` timestamp) every ~10s and uses RTDB's `onDisconnect` to mark themselves gone when the app closes or the network dies. The lobby and the game screen show live presence (green dot / "reconnecting…"). A player who hasn't heartbeated in 30s is shown as away; the game does not pause for an away Actor.
- **Word / turn sync.** The Guesser's phone writes events, never full state: `wordGuessed`, `wordSkipped`, `turnStarted`, `turnEnded`, `roundEnded`. Every client listens to the room's event log and applies events in order. The authoritative timer lives on the Guesser's phone (60s countdown); Actors display the Guesser's remaining time as broadcast in a `timerSync` event every 5s, so a slow connection shows a slightly stale timer rather than a wrong one.
- **Latency tolerance.** Target: events delivered in under 1s on a normal mobile connection. Design for 2–3s without breaking: the score is computed from the event log, not from who saw what when, so a late event still counts. If the Guesser's connection drops mid-round, the round keeps running locally on their phone (the timer, mic, and scoring all work offline) and events are replayed to the room on reconnect. Actors see "Guesser reconnecting…" and their screens freeze on the last known score — they do not get a wrong score.
- **What happens when someone drops.**
  - *An Actor drops:* nothing stops. The round continues; if they rejoin within the same game they pick up the live score. If they never return, their score stands as-is.
  - *The Guesser drops mid-round:* the round pauses after a 15s grace period (Actors see "Waiting for [Name]…"). If the Guesser reconnects, the round resumes with the remaining time. If not, the host can tap **Skip turn** and the role passes to the next player; the dropped round scores whatever was banked before the drop.
  - *The host drops:* host duties (start game, skip turn, end party) transfer automatically to the longest-present player. The game never hard-depends on the host's phone being alive.
  - *Everyone drops / room empties:* the room is deleted after 2 hours of inactivity. No orphan data, no cleanup job to babysit.

### 1.5 Data model sketch (RTDB)

```
/rooms/{roomCode}
  createdAt: number            // epoch ms
  status: "lobby" | "playing" | "results"
  deckId: string               // e.g. "everyday", "season-01-afcon"
  hostUid: string              // anonymous-auth UID; transfers on host drop
  currentTurnIndex: number
  players: {
    {uid}: {
      name: string             // typed on join, no account
      isHost: boolean
      isGuesser: boolean
      score: number            // total across the party
      lastSeen: number         // heartbeat, epoch ms
      status: "online" | "away"
    }
  }
  turns: {
    {turnId}: {
      guesserUid: string
      deckId: string
      startedAt: number
      endsAt: number           // startedAt + 60_000
      guessed: string[]        // word ids, in order
      skipped: string[]
      score: number
    }
  }
  events: {
    {eventId}: {
      type: "wordGuessed" | "wordSkipped" | "turnStarted" | "turnEnded" | "partyEnded"
      uid: string              // who caused it
      wordId?: string
      at: number
    }
  }
```

Notes:

- **Words are never stored in the room.** Only word *ids* (e.g. `"ghana-jollof"`) appear in `turns`/`events`, and the id is only meaningful to a client that already has the deck. The Guesser's phone holds the actual word list locally (bundled deck or OTA season deck, §2). A snooper reading the RTDB node sees ids and scores, not the word on the Guesser's forehead.
- **Scores are derived from the event log.** `players/{uid}/score` is a cached total; the turn's `guessed` array is the source of truth. If a client disagrees, the log wins.
- **Party size cap: 8 players.** More than that and the video call is chaos anyway; the cap keeps fan-out cheap and the turn rotation short.
- **Security rules (RTDB):** a client may read/write only the room whose code it knows (the code is the shared secret — 6 characters, ~2 billion combinations); a client may write events only with its own `uid` as the author; `players/{uid}` may only be written by that `uid`. No open read of `/rooms`. Rate-limit writes per UID in rules (a client spamming `wordGuessed` gets rejected) — see anti-cheat below.

### 1.6 Anti-cheat-lite

Be honest about what this is: a party game between friends, not a ranked esport. The threat model is a friend being cheeky, not a bot farm.

- **What can be enforced:**
  - *Only the Guesser's phone can score.* A `wordGuessed` event is accepted only if its author is the current Guesser (RTDB rule checks `auth.uid == currentGuesserUid`). An Actor cannot award themselves points.
  - *One event per word.* The Guesser's client de-dupes by word id; the room's `guessed` array rejects a word id that is already there. Double-tapping "correct" can't double the score.
  - *The word list is fixed per turn.* The turn draws its words from the deck's shuffled queue (the existing `queue.ts` + deck-freshness logic) at turn start; the Guesser cannot inject a word they already know. The queue is generated on the Guesser's phone and its word *ids* are written to the turn record at start, so a later audit can check that every guessed word was actually in the queue.
  - *Timer is server-bounded.* `endsAt` is set at turn start; events stamped after `endsAt + 2s grace` are rejected by rules. A player cannot stretch a 60s round.
- **What cannot be enforced (and shouldn't be pretended otherwise):**
  - *An Actor can see the word.* In a video call, an Actor can hold their phone up to a mirror, or the Guesser can tilt the phone, or a friend in the room with the Guesser can just read it. There is no technical fix for a game whose core mechanic is "one person can't see the screen and everyone else can". The design accepts this: remote play is for fun with people you trust.
  - *The Guesser can cheat the mic.* Speech recognition trusts what the mic hears. A player could say the word while looking at it (they're not supposed to see it, but if the phone slips, they can). Again — friends, fun, accept it.
  - *Score inflation across parties.* Remote-play party scores are **not** submitted to the global leaderboard (§2). Only solo local rounds and season-deck rounds count toward the leaderboard, where the game controls the whole device. Keeping party scores out of the leaderboard removes the entire incentive to cheat remotely.
- **What to do instead of enforcement:** make cheating boring. The party results screen celebrates the funniest moments (most skipped word, fastest guess) rather than just the winner, and the score is a small part of the screen. If nobody cares about winning, nobody cheats.

---

## 2. Live Seasons

### 2.1 The idea in one sentence

Every week the game is alive: a new themed deck drops (AFCON week, Christmas, a big album release, Valentine's), everyone plays the same deck, and a global leaderboard shows who's best at it — then the season ends, the board resets, and the next one starts.

### 2.2 Weekly global deck drops

- **Cadence:** one season per week, running Monday 00:00 → Sunday 23:59 (Africa/Accra time — the home audience first; the clock is stated in-app so nobody is confused). A season is one deck of 50 words, one theme, one leaderboard.
- **Theme sourcing:** the calendar does the work — AFCON, Christmas, New Year, Valentine's, Easter, a new album or a viral moment. The rule for picking a theme: *would a group of friends in Accra (or Lagos, or London) want to act this out tonight?* If yes, it's a season. If it's only clever, it isn't.
- **Season 1 pick (recommended):** a "Best of 2026" / New Year deck for the week of the launch, because it needs no external event and every word is evergreen. Season 2 can then ride the next real event on the calendar.

### 2.3 Content pipeline: author → review → schedule → ship

| Step | What happens | Who / what does it |
|---|---|---|
| **1. Author** | 50 words are drafted for the theme. Start from the Gemini deck generator (`src/ai/deckGenerator.ts`) with a season prompt ("50 charades words for AFCON week: players, moments, food, songs — Ghana and Africa first, globally understandable"), then a human edits the list. Gemini drafts; a person decides. | Gemini + Emmanuel (or whoever is on deck duty that week) |
| **2. Review** | A fixed checklist, every week, no exceptions: (a) every word is actable in 60 seconds without props; (b) no duplicates with the last 4 seasons' decks; (c) no word that needs insider knowledge outside the theme's audience; (d) spelling/names verified (player names, song titles); (e) nothing offensive or mean-spirited — the game is played at parties. One person signs off; the checklist is a file in the repo (`docs/season-checklist.md`, to be written at build time). | Human reviewer |
| **3. Schedule** | The finished deck is a JSON file in the season-deck format (same shape as `src/decks/ghana.json` — `id`, `title`, `words[]`), plus a small season manifest: `{ seasonId, title, theme, startsAt, endsAt, deckId, isWorldPassOnly }`. It is committed to the repo and tagged with the season id. | Repo + manifest |
| **4. Ship — OTA via EAS Update** | The season deck ships as an **over-the-air update** (`eas update --channel production`), not a store release. `expo-updates` is already installed, and `eas.json` already has a `production` channel. The app checks for an update on launch (and once a day while open); a new season deck downloads in the background and is live at the next app start — or immediately, with a "New season is here!" prompt. No App Store / Play review wait, no version bump, no user action. | EAS Update |
| **Fallback — bundled:** if an OTA update fails or a player is on an old build that can't read the new deck format, the app falls back to the bundled `everyday` deck and shows "Update the app to play this season". Season decks must stay in the current deck JSON shape so old builds can read them; the shape only changes with a store release, never mid-season. | | |

**Why OTA and not bundled:** a weekly deck cannot wait for store review (Play review alone can take days, and a missed week kills the "live every week" promise). OTA is the only shipping method fast enough for a weekly cadence, and the tooling is already in the project.

**Access model:** season decks are **free for everyone during their season week** — that is the point; the season is the top of the funnel. When the season ends, the deck moves into the store: free for World Pass subscribers, $4.99 as a single deck for everyone else (same pricing as the existing store decks). This makes seasons both a retention loop (come back weekly) and a monetisation loop (missed it? buy it, or subscribe).

### 2.4 Global leaderboard

- **What counts:** solo local rounds played with the *current season deck* only. Each round's score (words guessed in 60s) is one entry. Remote-play party scores do **not** count (§1.6 — they can't be trusted). AI-deck and store-deck rounds don't count either; the season board is only about the season deck, so everyone is playing the same words.
- **Scoring across rounds:** a player's season score is their **best 3 rounds summed** (not total rounds, not single best). Best-3 rewards coming back and playing well more than once, without rewarding grinding 50 rounds. A player who plays once can still place; a player who plays 20 times can't farm the board by volume. Ties break by earliest time the score was reached.
- **Identity:** anonymous by default. On first season score submission the app asks for a display name (typed, no account) and stores it locally; the leaderboard shows the name + a country flag from the existing country/continent picker (`src/regions.ts`). Anonymous Auth gives each install a stable UID so one device can't submit as ten people. No email, no password, ever.
- **Seasons reset:** at season end (Sunday 23:59 Accra), the board freezes, the top 10 are snapshotted into a `seasons/{seasonId}/winners` record (shown in-app as "Season champions"), and a fresh board opens Monday. Past seasons stay viewable (read-only) so a champion's name lives on.
- **Anti-cheat basics:**
  - *One device, one identity:* Anonymous Auth UID + a per-season submission cap (max 10 scored rounds per device per season — generous for a real player, useless for a farmer).
  - *Score ceiling:* a round score above the deck's word count is impossible; a round score above ~25 in 60s is implausible (that's a correct guess every ~2.4s including the celebration). Submissions above a threshold (e.g. 20) are flagged for review and don't appear on the board until cleared. The threshold is tuned after Season 1 real data.
  - *Server-side validation:* scores are written through a Cloud Function, not directly to the database. The function checks: the UID is real, the season is live, the round's word ids were all in the season deck, no word id repeats, the round duration was ~60s (startedAt → submittedAt), and the device hasn't exceeded its cap. A client writing a fake score straight to Firestore is rejected by security rules (no direct writes to the leaderboard collection at all).
  - *Rate limiting:* the function rejects more than one submission per UID per 5 minutes.
  - *What can't be enforced:* a player could still play with a friend feeding them answers off-screen. Same answer as remote play: this is a party game, the stakes are a name on a board, and the cap + ceiling make farming it more effort than it's worth. Don't build a proctoring system for a charades board.

### 2.5 Push notifications for new seasons (Expo Push)

- **What:** a push when a new season drops ("AFCON week is live — 50 new words, one leaderboard. Play now.") and a nudge mid-week if the player hasn't played the season yet ("3 days left on the Christmas board — your best is 12, the top is 21."). Maximum 2 pushes per week; the second only goes to players who haven't played the season.
- **What it needs:** Expo Push Notifications require an Expo project (the app already has one — EAS builds run against it) and **explicit user opt-in** (iOS asks with a system prompt; Android 13+ also requires permission). The app asks once, after the player's first completed round — never on first launch — with a plain-language line: "Get a ping when a new season drops? (About once a week.)" The answer is stored in `useSettingsStore`; declining is respected permanently unless the player re-enables it in Settings.
- **How it works technically:** on opt-in, the app registers for a push token via `expo-notifications` and sends the token + the player's region (from the country picker) to Firestore (`pushTokens/{uid}`). A scheduled Cloud Function fires at season start (Monday 00:00 Accra) and sends the drop notification to all tokens; a second function fires Thursday for the mid-week nudge, filtered to UIDs with no season score yet. Tokens that bounce are deleted. No token, no push — and the game works fully without it.
- **Note:** `expo-notifications` is **not** installed yet — it is a build-time addition for the seasons milestone (see §4), and it needs a development build (it has native code; Expo Go won't carry it).

### 2.6 Season data model sketch (Firestore)

```
/seasons/{seasonId}              // e.g. "2026-w52-best-of-2026"
  title: string                 // "Best of 2026"
  theme: string
  startsAt: Timestamp
  endsAt: Timestamp
  deckId: string                // "season-2026-w52"
  status: "scheduled" | "live" | "ended"
  deck: {                       // deck JSON embedded for the OTA payload;
    words: string[]             //   clients read it from here if OTA missed
  }

/leaderboards/{seasonId}/entries/{uid}
  displayName: string
  countryCode: string           // from regions.ts picker
  bestRounds: number[]          // top 3 round scores, desc
  totalScore: number            // sum(bestRounds)
  roundsPlayed: number
  lastPlayedAt: Timestamp
  flagged: boolean              // over-threshold, held from board

/seasons/{seasonId}/winners     // snapshot at season end: top 10 entries

/pushTokens/{uid}
  token: string
  region: string
  optedIn: boolean
  updatedAt: Timestamp
```

---

## 3. Cost + Risk Sketch

### 3.1 Firebase free-tier fit

All figures are the Firebase **Spark (free) plan** at the time of writing; verify against the current Firebase pricing page before committing, because Google changes these numbers.

| Need | Service | Free-tier fit |
|---|---|---|
| Live rooms (remote play) | **Realtime Database** | Spark gives 1 GB stored + 10 GB/month download. A room is a few KB; even 1,000 parties a month is a rounding error. Fits easily. |
| Season decks, leaderboard, tokens | **Firestore** | Spark gives 1 GB stored + 50k reads / 20k writes / 20k deletes per day. A leaderboard read is one query (top 50); a score submission is a handful of writes. Fits until the game has tens of thousands of daily players. |
| Identity | **Auth (Anonymous)** | Free on Spark, no limit that matters here. |
| Score validation, season rollover, push sending | **Cloud Functions** | Spark allows Functions but **not outbound networking to non-Google services** — fine here, because everything (Firestore, FCM/Expo Push via Google infra) is Google-side. The free invocations allowance (2M/month) covers this workload many times over. |
| Season deck delivery | **EAS Update** | OTA updates are included in the EAS free tier for reasonable usage; a weekly update to a small JSON payload is trivial. |

**Bottom line:** the whole design runs on free tiers (Firebase Spark + EAS free) until the game is genuinely popular. The first thing that will cost money is not infrastructure — it's the Gemini calls for season-deck drafting, and those are a handful per week.

### 3.2 What breaks first at scale

1. **Firestore read quota, on the leaderboard.** The leaderboard is the most-read document set in the design: every player opening the board costs reads. At ~50k reads/day (Spark limit), a few thousand daily board-checkers exhaust it. Mitigation, in order: cache the board client-side for 5 minutes (a board that updates every 5 minutes is still live enough); serve the top-50 from a single cached document rewritten by a Function every 5 minutes (1 write → unlimited reads of one doc) instead of querying 50 entries per viewer. This is a one-afternoon change when the quota starts biting — don't build it on day one.
2. **Realtime Database concurrent connections.** Spark caps RTDB at 100 simultaneous connections. That's 100 players in live parties at once — fine for launch, and the first real ceiling remote play will hit. Mitigation: upgrade to Blaze (pay-as-you-go) when parties regularly exceed ~50 concurrent players; RTDB on Blaze is cheap at this data volume. Watch the Firebase console's concurrent-connections graph weekly once remote play ships.
3. **Cloud Functions cold starts.** Score submission through a Function can take 2–5s cold. Players won't notice (submission happens after the results screen loads), but the mid-week push fan-out must be a scheduled function that tolerates slow starts. Non-issue if acknowledged; don't put a Function on the critical path of a live round — rounds never wait on the server.
4. **OTA update size.** If season decks ever grow beyond JSON (audio clips, images), EAS Update payloads grow and download times on slow connections suffer. Keep season decks text-only; the rule is written into the season checklist (§2.3).

### 3.3 Single biggest risk, per feature

| Feature | Biggest risk | Why it matters / what to do |
|---|---|---|
| **Remote play** | **The two-app juggle kills the fun.** If joining a video call *and* the game feels like admin, nobody finishes a party — they'll just play local charades over video without the app. | Mitigation is product, not tech: the invite link must land a friend in the lobby in under 10 seconds (deep link → type a name → done), and the lobby must show the video-call status ("You're on WhatsApp with 3 friends — good, tap Start"). Test the full flow with real friends on real phones before building anything else in this feature. If the flow feels heavy, simplify the game side (fewer steps) rather than adding video. |
| **Live seasons** | **The weekly cadence slips.** One missed week breaks the "alive every week" promise, and a second missed week kills the habit. The risk isn't technical — it's operational: someone has to author, review, and ship a deck every single week without fail. | Mitigation: build a **4-week content buffer** before launch (4 decks authored, reviewed, and scheduled in advance). The pipeline in §2.3 is only real if a season can ship while the author is sick or busy. Also keep a "evergreen fallback" deck (e.g. "Party Classics") that can be re-run as a season with zero new authoring if a week goes wrong. |

---

## 4. What to Build First

**Build order: seasons before remote play.** Seasons are mostly content + a leaderboard: one new screen, one Cloud Function, one OTA pipeline, and a weekly habit. Remote play needs realtime infrastructure, presence, drop-handling, and a two-app user flow that has to be tested with real people. Seasons prove the game can be *alive* and give players a reason to return every week; remote play then gives those returning players someone to play with. A dead game with great remote play is still a dead game.

### Phase 1 — Season 1 (build first)

1. **Season 1 deck + manifest.** Author the "Best of 2026" deck (50 words, Gemini draft + human edit), write it as `src/decks/season-2026-w52.json` in the existing deck shape, and write the season manifest format. Write `docs/season-checklist.md` (the §2.3 review checklist) at the same time.
2. **Leaderboard schema + Cloud Function.** Create the Firestore collections from §2.6 (`seasons`, `leaderboards`, `pushTokens`) and the score-submission Function with the §2.4 validation (season live, words in deck, no repeats, ~60s duration, per-device cap, score ceiling). Security rules: no direct client writes to leaderboard collections.
3. **Season screen (client).** One new route (`src/app/season.tsx`): current season title + theme, the season deck (plays through the existing game screen — the game doesn't care which deck it's given), the top-50 board (cached 5 min), the player's own rank + best-3, and past champions. Reuse `useGameStore` + the existing round flow; add a `useSeasonStore` for board state.
4. **OTA pipeline test.** Ship the Season 1 deck with `eas update --channel preview`, install the preview build on a real phone, and verify: the deck appears without a store update, the old build falls back to `everyday` gracefully, and a *second* update (a 1-word fix) lands cleanly. This test is the gate for the whole weekly cadence — if OTA doesn't work reliably, seasons don't work.
5. **Push opt-in (Expo Push).** Install `expo-notifications`, add the post-first-round opt-in prompt, store the token in Firestore, and send one test push from the Firebase console. (Scheduled season-start sends come in Phase 2.)
6. **Content buffer.** Author Seasons 2–4 decks (same pipeline) before announcing Season 1, so the cadence survives a bad week. Announce the season calendar in-app ("Next: AFCON week, Jan 12").

### Phase 2 — Remote play (build second)

7. **Party-link prototype.** Anonymous Auth + one RTDB room + the §1.5 data model, behind a feature flag. Host creates a party, friend joins by link, one round plays end-to-end with the Guesser's phone scoring and Actors seeing the score. No presence, no drop-handling yet — just prove the loop works with 3 real phones on a real video call.
8. **Presence + drop-handling.** Heartbeats, `onDisconnect`, the 15s Guesser grace period, host transfer. Test by killing the Guesser's app mid-round and by putting a phone in airplane mode.
9. **Party screens.** Lobby, Actor view, Guesser view, turn rotation, party results. Reuse the existing game screen for the Guesser; the Actor view is new and deliberately sparse (timer + score + skip button).
10. **Anti-cheat-lite rules.** RTDB security rules from §1.5/§1.6 (Guesser-only scoring, word-id de-dup, `endsAt` enforcement). Verify with a hostile test: an Actor's client trying to write a `wordGuessed` event must be rejected.
11. **Launch check.** Full party test with 4 friends in 3 cities on WhatsApp + the game, timed: link tap → in lobby (target <10s), lobby → first word (target <30s). If either target misses, simplify before shipping.

### Explicitly out of scope for both phases

In-app video (WebRTC) — revisit only if remote play is the main mode and players ask for one-tap call+game. Live voice chat inside the game — the video app already does this. Any account system with email/password — anonymous auth + display names only. Any change to store pricing — season decks follow the existing $4.99 / World Pass model after their season ends.

### TV / cast mode — live version (Phase 8 gap)

**Status:** Design note only. Phase 8 ships the feasible version: a
big-word display on one phone, plus a second device joining by a
session code and rebuilding the same word queue — advancing by hand,
no live sync. This section is what the LIVE version needs, and it
follows the remote-play design in §1 rather than inventing a second
backend.

**The gap, in one sentence:** today the host's phone and the TV
screen share nothing but a code typed in by hand; in the live version
the host advances a word and the TV follows automatically, with the
timer in sync.

**What it needs — same stack as remote play (§1.4):**

- **One RTDB room per TV session** (`/tv-rooms/{code}`), created by
  the host, anonymous auth, deleted 2 hours after the last activity.
  The host's phone writes tiny events only: `wordAdvanced` (with the
  new word index), `timerSync` (remaining seconds, every 5s), and
  `roundEnded`. The TV screen listens and applies them — it never
  writes, and it never receives the word list, only the index into
  the queue it already built from the session code.
- **The queue stays seeded and local.** The session code (deck + seed
  + round length) still builds the word list on both devices exactly
  as Phase 8 does. The live channel only syncs *where* in the list
  the host is, never the words themselves — so a dropped connection
  costs at most a stale word, never a wrong one, and the TV keeps
  showing the last word it received.
- **Timer authority:** the host's phone owns the countdown (the same
  timestamp-based timer the game already uses); the TV displays the
  host's remaining time as broadcast, so a slow connection shows a
  slightly stale timer rather than a wrong one. If the host's
  connection drops, the TV freezes on the last known word + time and
  shows "Host reconnecting…" — it does not guess.
- **No new permissions, no casting SDK.** This is not Chromecast /
  AirPlay: the TV is a second phone (or a tablet / laptop browser
  showing the same display screen) connected through the room, not
  through a cast protocol. True Chromecast/AirPlay mirroring would
  need a native cast SDK + a receiver app and is a separate project —
  the RTDB room gets the same result on hardware players already own.

**Explicitly not built:** no RTDB room, no anonymous auth, no live
events — Phase 8's TV mode works fully offline, and the screen says
so. When the room lands, the setup flow does not change (host still
shares a code, second device still pastes it); only the advancing
becomes automatic.

---

## Appendix — Where this design touches existing code

| Existing piece | How the design uses it |
|---|---|
| `src/app/game.tsx` + `useRoundTimer` + `useSpeechRecognition` + `useTiltToSkip` | Unchanged for solo/season play. Remote play reuses it verbatim on the Guesser's phone. |
| `src/game/queue.ts`, `src/game/history.ts` | Deck queue + freshness logic reused for season decks and for the Guesser's turn queue in remote play. |
| `src/decks/*.json` + `src/decks/registry.ts` | Season decks use the same JSON shape; the registry gains season entries (OTA-delivered decks register at runtime). |
| `src/regions.ts` | Country/continent picker supplies the leaderboard flag and the push region. |
| `src/store/useGameStore.ts` | Unchanged. New stores: `useSeasonStore`, `usePartyStore` (remote play). |
| `src/store/useShopStore.ts` + `src/iap/shop.ts` | Season decks become purchasable / World Pass-gated after their season ends; no pricing changes. |
| `src/ai/deckGenerator.ts` + `src/ai/gemini.ts` | Drafts each season's 50 words; human review stays mandatory. |
| `expo-updates` (installed), `eas.json` `production` channel | OTA delivery for season decks. |
| `expo-linking` (installed) | `actup://party/{code}` deep links for party invites. |
| `expo-notifications` (not installed) | Phase 1, step 5 — season push opt-in. |
| Firebase (VitaCheck project exists; fresh Act Up project TBD) | RTDB for rooms, Firestore for seasons/leaderboard, Anonymous Auth, Cloud Functions for validation + pushes. |
