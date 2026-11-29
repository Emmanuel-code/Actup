# Act Up — Live Tournaments: Design Document

**Status:** Design only. No code, no backend, no accounts, no money, no store submission.
**What is BUILT (Phase 7, this repo):** the async weekly bracket
(`src/game/tournament.ts`, `src/store/useTournamentStore.ts`,
`src/app/events.tsx`) — one player, three bracket rounds against score
thresholds (quarter-final 5, semi-final 8, final 10), a weekly rotating
deck, and a LOCAL leaderboard (this phone only). Plus battle mode
(pass-and-play, two teams, one seeded word list) and the creator-deck
structure (`creator` + `limitedUntil` on `DeckMeta`, one sample deck).
**What this doc designs:** the LIVE version — real opponents, real
brackets, a real global leaderboard. Nothing in this doc is built yet,
and nothing here should be read as shipped.

This doc extends the seasons design in
`docs/remote-play-live-seasons-design.md` (§2 live seasons, §2.4 global
leaderboard, §2.6 data model, §3 cost + risk). Read that doc first: the
live tournament reuses its weekly cadence (Monday–Sunday, Africa/Accra),
its season-deck pipeline, its best-3 scoring shape, and its anti-cheat
basics. This doc only adds what tournaments need on top.

---

## 1. What "live" means, in one paragraph

Two or more players, on different phones, play the same bracket in the
same week — and the bracket, not each phone, decides who advances.
That needs three things the async version does not have: (a) a shared
source of truth for the bracket (who is in, who played, who advanced);
(b) a way to compare scores across phones that nobody can fake by
editing local state; (c) a global leaderboard that reads from the
server, not from AsyncStorage. All three are backend work. The game
itself — 60-second rounds, mic matching, celebrations — does not
change.

## 2. Bracket format (live)

- **Entry:** the player joins the week's tournament from the Events
  screen (same entry point as the async bracket — the live bracket
  replaces the async one in place, it does not add a second screen).
  Joining is free during the season week; the tournament deck is free
  that week (same access model as the season decks, §2.3 of the
  seasons doc).
- **Structure:** single-elimination, 8 players per bracket (quarter →
  semi → final). Eight is the right size: a bracket fills in an evening
  with a small player base, and a full bracket is three rounds — the
  same three rounds the async version already plays.
- **Async rounds, live bracket:** rounds do NOT have to be played at
  the same minute. Each round has a window (e.g. quarter-final: Monday
  00:00 → Wednesday 23:59 Accra; semi: Thursday → Friday; final:
  Saturday → Sunday). A player plays their round alone, whenever suits
  them inside the window; the bracket advances when both players in a
  pairing have played (or when the window closes — see §5). This is
  deliberately async: a live, same-minute match needs everyone online
  at once, and a party game with a small player base cannot fill that.
- **Scoring:** one 60-second round per bracket round, on the weekly
  tournament deck, same deck for everyone that week. Higher score
  wins the pairing. Tie-break, in order: fewer skipped words, then
  earlier submission time. A player who does not play inside the
  window forfeits the pairing (their opponent advances on a walkover).
- **Seeding:** first bracket of a season is random; later brackets seed
  by the player's season total (best-3, seasons doc §2.4), so strong
  players meet late, not in round one.

## 3. What the backend must provide

Same stack as the seasons design (Firebase Spark free tier — Firestore
for the board, Cloud Functions for validation, Anonymous Auth for
identity; see seasons doc §1.4/§2.6/§3.1). Nothing new to buy; the
tournament adds collections, not services.

| Need | What it is | Notes |
|---|---|---|
| **Matchmaking** | Put joiners into brackets of 8. A Cloud Function (or a scheduled function) forms a bracket when 8 players have joined, or when the round window opens with ≥2 joiners (a 2–7 player bracket plays with byes — byes advance automatically). A bracket that never fills still plays: fewer players, same windows. | No skill-based matchmaking at launch — random, then seeded by season total (§2). Skill matchmaking needs a rating system; that is a later season's work, not launch work. |
| **Score submission** | One Cloud Function endpoint: `submitTournamentRound({ bracketId, round, score, wordIds, startedAt, submittedAt })`. The function validates (see §4) and writes the result to the bracket. Clients NEVER write bracket results directly — Firestore rules reject direct writes to bracket/score collections, exactly like the leaderboard rules in the seasons doc (§2.4). | The client already records the round locally (the async store); the live version adds one function call after the results screen loads. A failed submission retries silently; the round still counts locally, and the player is told "score pending" if it never lands. |
| **Anti-cheat basics** | Server-side validation in the submission function (see §4). | Same threat model as the seasons doc: a party game, not a ranked esport. Enforce what is cheap; do not build proctoring. |
| **Leaderboard reads** | The global board is the season board from the seasons doc (§2.4/§2.6): best-3 rounds summed, top 50, cached 5 minutes client-side, served from a single cached document rewritten by a Function every 5 minutes once reads get expensive. The tournament adds one column to that board: the player's best bracket finish (e.g. "🏆 Week 12 champion"). | The async version's local board stays as the offline fallback: if the backend is unreachable, the Events screen shows the local board with the same "on this phone only" label it has today. |
| **Bracket state reads** | One Firestore document per bracket (`tournaments/{weekId}/brackets/{bracketId}`): players, pairings, round windows, results. Clients listen to it while the Events screen is open; a change (opponent played) updates the screen. | Bracket documents are small (8 players, 7 pairings). A read per Events-screen open is the only cost. |
| **Push** | The existing season push (Expo Push, seasons doc §2.5): "Your quarter-final opponent played — your turn, 2 days left" and "You advanced to the semi-final!". Max 2 tournament pushes per week, on top of the 2 season pushes — 4 total, and the player can turn tournament pushes off separately in Settings. | `expo-notifications` is still not installed (same note as the seasons doc). |

### Data model sketch (Firestore — extends seasons doc §2.6)

```
/tournaments/{weekId}               // e.g. "2026-w52"
  deckId: string
  status: "joining" | "playing" | "ended"
  roundWindows: { quarter: {start, end}, semi: {...}, final: {...} }

/tournaments/{weekId}/brackets/{bracketId}
  players: string[]                // anonymous-auth UIDs, max 8
  pairings: {
    quarter: [{ a: uid, b: uid, aScore?: number, bScore?: number, winnerUid?: uid }]
    semi: [...]
    final: [...]
  }
  championUid?: string

/tournaments/{weekId}/entries/{uid}  // one per player, for the board
  displayName: string
  countryCode: string
  bestBracketFinish: "quarter" | "semi" | "final" | "champion" | null
  // ... plus the season best-3 fields from the seasons doc §2.6
```

## 4. Anti-cheat basics (live)

Inherited from the seasons doc §2.4 — the same rules, applied to
bracket rounds:

- **One device, one identity:** Anonymous Auth UID; max 10 scored
  rounds per device per season (the bracket needs at most 3, so the cap
  is generous and still useless for farming).
- **Score ceiling:** a round score above ~25 in 60s is implausible; a
  submission above 20 is flagged and held off the board until cleared.
  A score above the deck's word count is impossible and rejected.
- **Server-side validation in the submission function:** the UID is
  real; the week is live; the round window is open; every submitted
  word id was in the tournament deck; no word id repeats; the round
  lasted ~60s (`startedAt` → `submittedAt`); the device has not
  exceeded its cap; the player has not already submitted for this
  bracket round (one submission per round — replays do not count, which
  is also why the async version uses best-per-stage, not replays).
- **Rate limiting:** one submission per UID per 5 minutes.
- **What cannot be enforced (same answer as the seasons doc):** a
  player could have a friend feeding them answers off-screen, or tilt
  the phone to see the word. The stakes are a name on a board and a
  bracket win among friends; the cap + ceiling make farming it more
  effort than it is worth. Do not build a proctoring system for a
  charades board. Battle-mode scores never count toward the global
  board (same rule as remote-play party scores, seasons doc §1.6):
  both teams share one phone, so the game cannot vouch for who played.

## 5. Edge cases (what breaks, and what happens)

| Case | Handling |
|---|---|
| Opponent never plays their round | Window closes → walkover, the player who played advances. The Events screen shows "Opponent didn't play — you advance" rather than a silent win. |
| Player's submission fails (offline) | The round counts locally; the app retries on next launch. If the window closes before a retry lands, the round is a forfeit — the screen says so plainly ("Score never reached the server"). Rounds never wait on the server mid-play (same rule as remote play, seasons doc §1.4). |
| Bracket never fills (only 3 join) | Plays with byes: the top seed gets a bye to the semi. A 1-player bracket is not a bracket — the player plays the async thresholds instead and the week counts as a solo week. |
| Two players tie on score AND skips | Earlier submission wins. The tie-break is stated on the Events screen before the round, not discovered after it. |
| A player deletes / reinstalls mid-week | Anonymous Auth UID is per install; a reinstall is a new identity and cannot reclaim the old bracket spot. The screen says "Your tournament progress lives on this install" — honest, and the same limitation as the async store today. |
| Season deck changes mid-week | It cannot: the deck is fixed for the week (same rule as the async rotation — the deck is derived from the week key). A mid-week deck change would make earlier rounds incomparable. |

## 6. What breaks first at scale

Same order as the seasons doc §3.2, with one addition:

1. **Firestore read quota, on the leaderboard.** Same mitigation:
   cache 5 minutes client-side; serve the top-50 from a single cached
   document rewritten every 5 minutes. (Already planned for seasons;
   tournaments add no new read pattern.)
2. **Bracket formation stalls.** With few players, brackets of 8 fill
   slowly and players wait days for an opponent. Mitigation: shrink the
   bracket (4 players, two rounds) while the player base is small, and
   only move to 8 when brackets regularly fill within 24 hours. The
   async thresholds are the fallback the whole time — a week with no
   live bracket is still a playable week.
3. **Cloud Functions cold starts on submission.** Same as seasons doc
   §3.2: submission happens after the results screen loads, so a 2–5s
   cold start is invisible. Never put a Function on the critical path
   of a live round.
4. **Push fan-out.** Tournament pushes ("your opponent played") are
   per-bracket, not broadcast — at most 8 recipients per event. Cheap
   at any scale that matters here.

## 7. Build order (when the backend exists)

1. **Score submission + validation function** (§3/§4) against the
   existing async bracket: the async rounds stay playable offline, and
   a submitted score appears on the global board. This is the smallest
   live step, and it is the gate — if submissions cannot be validated,
   nothing else in this doc works.
2. **Bracket formation + pairings** (§2/§3): join, bracket of 8 (or 4
   while small), round windows, walkovers.
3. **Events screen, live state:** the same screen, reading the bracket
   document — opponent played, your turn, advanced. The async local
   board stays as the offline fallback.
4. **Push for bracket events** (§3), after the season push is already
   working — tournament pushes reuse that plumbing, they do not build
   a second one.
5. **Champions:** snapshot the week's champions into the season
   record (same pattern as the seasons doc §2.4 "Season champions") and
   show them on the Events screen.

## Explicitly out of scope

- Real-time, same-minute matches (both players online at once) — the
  async windows in §2 are the design; live matches need presence,
  drop-handling and a lobby, which is remote play's problem (seasons
  doc §1), not the tournament's.
- In-app video, voice chat, or any account system with email/password
  — same exclusions as the seasons doc §4.
- Paid entry, prizes, or cash tournaments — no money, no payouts, no
  gambling-adjacent mechanics. The prize is a name on the board and a
  champion badge.
- Any change to store pricing — tournament decks follow the existing
  season-deck model (free during their week, $4.99 / World Pass after).
