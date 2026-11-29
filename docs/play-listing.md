# Play Store listing pack — Act Up

Everything needed to fill in the Google Play listing, ready to paste.
Nothing here is a mockup: the icon, splash, and feature graphic are
real files in this repo, and the screenshots must be taken on a real
device (see the shot list below — do not fake them).

## Identity

- **App name:** Act Up
- **Package:** `com.septnova.actup`
- **Version:** 1.0.0 (first release)
- **Developer:** Septnova
- **Contact email for the listing:** emmanuel@nascard.site
- **Website / privacy policy URL:** TODO — host `PRIVACY.md` and paste
  the URL here. Play will not accept the listing without a hosted
  privacy-policy URL (a file in the repo is not enough). Options: the
  Septnova/nascard website, or GitHub Pages for this repo.

## Title

**Act Up** (6 of 30 characters — limit is 30)

## Short description (74 of 80 characters)

> Phone on your forehead, friends act it out — shout the word in 60 seconds!

## Full description (paste as-is)

> **Act Up — the charades game that listens.**
>
> Put the phone on your forehead. Your friends act out the word — mime
> it, hum it, dance it — and you shout your guesses. The app is
> listening: say the word right and it erupts. Confetti, cheers, and
> straight on to the next word. 60 seconds on the clock. Most correct
> words wins. Tilt the phone down to skip.
>
> **Decks from everywhere, not just anywhere**
> Everyday is free for everyone. Pick your country and your home deck
> is free too — Ghana Edition, Nigeria Edition, Movies, 90s Hits, and
> more on the way. Every deck shuffles fresh each round, so you never
> play the same deck twice.
>
> **Any topic? Make a deck out of it.**
> Type any topic — "Ghanaian wedding", "2026 Afrobeats", "my friend
> Kwame" — and Act Up builds a 50-word deck for it. One free AI deck
> for everyone, so you can try it before you commit.
>
> **World Pass**
> One subscription unlocks every deck now, plus every new pack as it
> ships. $14.99/month or $99.99/year — or a Lifetime Pass at $199.99
> once, yours forever. Single decks are also available
> as one-time purchases ($4.99 each) if you'd rather buy just one.
>
> **Made for game night**
> No account, no sign-up. Your game stays on your phone. The mic is
> only used to hear your guesses during a round — nothing is recorded.
>
> Grab your friends. Forehead up. Act Up.

Claims check (everything above is true of the 1.0.0 build):

- 60-second rounds, tilt-to-skip, confetti + spoken celebration: yes.
- Everyday deck free (100 words); Ghana, Nigeria, Movies, 90s Hits
  decks of 50 words each; home deck free by country: yes.
- AI decks: 50 words per generated deck, one free for everyone, more
  need World Pass; needs the player's own free Gemini key from Google
  AI Studio (or use the bundled sample decks with no key): yes — the
  listing does not promise keyless AI generation.
- World Pass $14.99/mo, $99.99/yr; Lifetime Pass $199.99 once; single
  decks $4.99: yes, confirmed prices (29 Nov 2026).
- No account, mic for guesses only, nothing recorded: yes.
- NOT claimed: offline play (some Android speech services need
  internet), iOS availability, multiplayer/online play, ads (there are
  none). Do not add any of these to the listing.

## Category

**Games → Word.**

Reason: the whole game is guessing words — the mechanic, the decks,
and the scoring are all word-based. "Word" is where players look for
charades and word-guessing party games. "Casual" is the fallback if
Play rejects Word, but it is broader and less discoverable for this
game; try Word first.

## Content rating (questionnaire guidance)

- **Suggested target: Everyone.**
- **Honest caveat — answer the questionnaire truthfully, do not force
  Everyone.** The built-in decks are clean, but the AI deck generator
  lets players type *any* topic, so a generated deck can contain mild
  suggestive content (e.g. a "Never Ever"-style or adult topic). That
  is user-generated content: say so in the questionnaire where it asks
  about user-generated content and user interaction. The questionnaire
  result governs — if it comes back **Teen** (or higher), accept that
  rating rather than re-answering to force Everyone. A wrong rating is
  a rejection risk; a Teen rating is not.

## Store assets (all in this repo)

| Asset | File | Status |
|---|---|---|
| App icon (512×512 for Play; source 1024×1024) | `assets/icon.png` | ✅ in place, 1024×1024 |
| Splash (iOS full-screen; Android uses the icon) | `assets/splash.png` | ✅ in place, 1242×2436 |
| Splash icon (Android centered icon) | `assets/splash-icon.png` | ✅ in place, 1024×1024 |
| Feature graphic (1024×500) | `store-assets/feature-graphic.png` | ✅ in place, 1024×500 |

Play also requires the 512×512 icon upload in Console — export it from
`assets/icon.png` (do not stretch or re-crop; it is already square).

## Screenshots — shot list (take on a real device, do not fake)

Take these on a real Android phone, in portrait, from the production
or preview build with real content (no mockups, no emulator screenshots
with fake data). Minimum 2 screenshots required by Play; provide all 7.

1. **Home** — Act Up home screen, deck list visible.
2. **Deck select** — deck picker showing Everyday + country decks.
3. **Mid-round** — game screen during a round: the word on screen,
   timer running, phone-forehead framing obvious.
4. **Celebration** — the confetti + "Awesome! You got it right!"
   moment right after a correct guess.
5. **Results** — results screen after a round (score, words got/skipped).
6. **Store** — deck store with World Pass card and deck prices visible.
7. **AI deck generator** — topic input + a generated deck preview
   (use a clean, fun topic, e.g. "Ghanaian wedding").

Tips: play a real round with friends for shots 3–5 so the screens show
real play, not a staged first launch. Check every shot for typos,
placeholder text, and dev-mode labels before uploading — no shot may
show "TEST MODE" or test unlocks.

## Release track plan

1. Upload the production AAB to the **internal testing track** first
   (`eas submit --platform android` defaults to the `internal` track
   in `eas.json`).
2. Test with license testers: real purchase, restore, cancel, and
   World Pass expiry.
3. Promote internal → closed → production when the purchase flow is
   proven.
