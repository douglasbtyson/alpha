# Troolies

**Troo + lies.** A small arcade game inside the troonooz app, about the true stories behind things
people share that are misunderstood or untrue. The owner asked for it in December 2026: fun first,
educational second, reached from the bottom of Settings for now, and flowing out of troonooz's own
3D sky.

The test for every idea in it: does it make someone say "wait, really?" and want to tell a friend.
The truth is usually weirder than the lie, and that's the fun.

## How it feels

You're flying. Tapping the Troolies card at the bottom of Settings carries you forward through it
into deep space: the same starry sky, glass screens and three glowing spheres as the rest of
troonooz, always at night. Every question is a stop on a flight; between stops the stars streak past.
Leaving runs the same move backward, onto Settings again.

**Oo**, the two overlapping rings of the troonooz logo, is alive here: a pair of goggles that looks at
whatever you're doing, blinks, widens at a surprise, and winks when you're right, and the wink is the
logo's check. Oo is also the double O in the title.

**The three spheres** at the top are your shields and your rating. A miss puts one out; three right in
a row lights one again. Land with all three lit and it's a perfect flight. With all three out you fly on
by Oo's headlights, in the dark, until three in a row light one. A flight never ends early: you always
reach the true story at the end.

**Heat.** Two right in a row and everything pays double, up to five times. You see it before you read it:
the bubble grows a tail of light, then sparks, then fire, and at ×5 it burns gold (`HEAT` in `Heat.tsx`).

**Gold is right, violet is wrong. Green and rose only ever mean troo and lie.** Someone who called a lie
a lie got it right, so nothing about winning may be drawn in the lie's color (`WON`, `LOST` in `look.ts`).

## A flight

About three minutes, eight stops, the same for everyone each day:

| Stop | Round | What you do |
| --- | --- | --- |
| 1, 2, 4, 6 | **Troo or Lie** | A claim floats on glass with its picture in a bubble. Flick the bubble into the LIE portal (left) or the TROO portal (right), or tap a portal. |
| 3, 7 | **Pop the Lie** | Three statements about one story, two of them true. Tap or flick the lie and Oo's beams burst it. |
| 5 | **Time Warp** | "When did this really happen?" Spin through the years and lock one in. The closer, the more points; the years you light up show how close. |
| 8 | **The Big One** | A fight with a planet that's hiding a famous misunderstood story: three questions, each with two glass targets. Throw the bubble at one, and every right answer cracks the planet. Two or three right and you get the **truth bomb**: throw it yourself, and the planet bursts open on the true story. Fewer, and it gets away. |

After every answer, in two beats: first what happened ("BUSTED", the claim with its mark, a one-line
punch), then the true story in a sentence or two, how the trick works ("Swapped photo: a real picture
with the wrong story"), and a link to the source. Tap to fly on. A miss is told as a miss, kindly and
with a joke, and never looks like a win.

**The gold star.** You carry one star a flight. Put it on the Troo or Lie you're surest of, before you
answer: right pays 1,000 more, and wrong burns it. The last claim of the flight says it's the last chance
to use it (`canStar`, `lastStar`).

**Rematches.** A story that has fooled you every time comes back first in a Free Flight on a later day,
marked REMATCH ("This one got you last time."), and beating it is stamped REVENGE (`isRematch`).

**The landing** dares you to go again: your score against your best, how near the next look for Oo is,
and tomorrow's planet, with what pays more there and its Big One by name.

## Every day has its planet

The days of the week are named after the Sun, the Moon and five planets, so each day's flight goes to
its own, with its own colors on the title screen and one thing that pays more there:

| Day | Its name here | What's different |
| --- | --- | --- |
| Sunday | SUN DAY | Two in a row relight a sphere (three on other days) |
| Monday | MOON DAY | Low gravity: streaks climb twice as fast (×2 at the first right one, ×5 at the fourth) |
| Tuesday (Mars) | TROOSDAY | A troo called right pays double |
| Wednesday (Mercury) | WHENSDAY | Time Warp pays triple |
| Thursday (Jupiter) | THOR'S DAY | The Big One pays double |
| Friday (Venus) | LIE-DAY | A lie caught pays double |
| Saturday (Saturn) | SATURN DAY | The gold star pays double |

It's said under FLY, as the flight starts, again at the one stop it's about, and on the points when it
pays; on Troosday and Lie-day the portal it's about wears a ×2. It never says which answer is right:
nothing about a claim's worth shows before it's answered. A first flight has none of it (there's enough
to take in), and neither have Free Flight and Rush. All of it is one table and a few short functions in
`days.ts`. Flying on all seven days earns Oo a ring like Saturn's.

Beside the daily flight: **Free Flight** (as many as you like, stories you haven't seen first, then
ones you missed), **Rush** (a minute on the clock, swipe left for a lie and right for troo; the clock
stops while a story's punch line shows, and three misses end it), and **My Sky**, where every true story
you've uncovered is a star in a globe you can spin; tap one to read it again or share it. A star still
hidden says which of this week's flights it's on, or **Fly to find it** takes you to it (`fliesOn`,
`aboard`).

## Scoring

- Troo or Lie: 100, plus up to 50 for speed. Pop the Lie: 200, plus up to 100. Time Warp: up to 300 by
  closeness, 500 for the exact year. The Big One: 150 a question, 300 more for all three. The gold star,
  if that answer is right: 1,000 more.
- A streak multiplies: ×2 from two in a row, up to ×5. Each sphere still lit at the end adds 500.
- The day's planet makes one thing pay more (above).
- Rush starts with 60 seconds; right adds a little time and wrong takes some.
- Points add up over time to a rank, from Rookie to Lie Detector.

## Oo's looks

Twenty silly things for Oo to wear, each earned by playing: one for each of the ten tricks, once
you've caught it a few times (a third eye for Made with AI, a very tall hat for Stretched, a curly
mustache for Fake quote), one each for a first landing, an exact year, a perfect flight, 15 in one
Rush, seven days in a row, all seven days of the week, 100 stories and all ten tricks, and two for the time of year (a Santa hat
December 18 to 26, a party hat around New Year's), which Oo puts on by itself on those days.

- A new one drops onto Oo during the true story that earned it, or at the landing, with its name and a
  line; the landing shows how near you are to the next. Oo wears it everywhere, the title included. One
  you picked by hand stays on when a new one is earned.
- **Oo's looks**, the page where you pick one, opens from the pill at the title screen's top right or
  from Oo itself; ones not earned yet are dark shapes with how to earn them.
- **To add one**: its line in `looks.ts` (what it takes, and how far it reaches above Oo, so there's room
  for it on every screen), and its drawing in `Wear.tsx`, made of plain rounded shapes. What was already
  done counts the day it's added.

## The stories

324 come with the app, in `mobile/src/lib/troolies/deck.json`, so the game works offline, at once, and
at no cost: 201 claims (99 troo, 102 lies), 52 trios, 40 warps and 31 big ones, about a third of them
about things that went around in 2024, 2025 and 2026. Each was researched with web searches and links
to the page that settles it. Then every answer was checked twice more by someone given only the
statement, not the answer: no check contradicted one, and the few that weren't confirmed came back as
"can't tell". The checks went by what the searches showed of each page: the pages themselves couldn't
be opened from the session that wrote them.

Rules for every story: the answer is plainly true or plainly false as worded; a page people can open
backs it up; nothing about party politics, religion, war, or people getting hurt; no private people's
names; never unkind about people who believed it.

**Wording can give an answer away.** Three test players noticed, on their own, that long odd details
meant troo and "first", "only" and "officially" meant lie. The statements were rewritten so that guessing
from the words alone is barely better than a coin flip (59%; it was 65%), and The Big One's wrong answers
are now as odd as the right ones. When adding stories, write the lies with the same care for detail as
the true ones, and keep them certainly wrong.

A Pop the Lie's story is about its lie, and each true statement can carry a `note` with its own short
"wait, really?". `ours` marks a lie that was written for the game and isn't one that went around, so the
game never says people fell for it.

**To add stories**, put new ones at the **end** of their list in `deck.json`, one to a line, in the
form `types.ts` describes. The first time through, the days' flights take the stories in the order of
the list, so adding at the end leaves the days already dealt as they were; put one in the middle, and
two people with different versions of the app get different flights. `months` keeps a story to its time of
year. `mobile/test/troolies-deck.test.ts` checks the format, that every line fits its place on a small
iPhone, the spelling and the typeset quotes, and that no day in the first weeks repeats a story or has
two claims on one topic.

**The ten tricks** (`tricks.ts`) are how lies work, each with one line on catching it next time: Old
news, Swapped photo, Made with AI, It was a joke, Missing half, Bent numbers, Fake quote, Made up,
Stretched, Scam bait. The game counts which ones get past you, and says so at the landing ("What gets
past you"). That's where the learning that lasts is: games that show players how misinformation is made
have been found to [make them better at spotting it](https://pmc.ncbi.nlm.nih.gov/articles/PMC6952868),
and the effect fades, which is why this one is made to be played again.

## This week's stories

Your troonooz server adds stories from the news, marked THIS WEEK in the game, up to three in a day's
flight, for nine days (`src/analysis/troolies.ts`, `src/server/troolies.ts`, `GET /api/troolies`).

- **Two looks, because a wrong answer in a game about truth is the worst thing that could happen.** One
  Claude searches for what people have been getting wrong lately and writes up to 7 claims and 2 trios;
  a second is given only the statements, without the answers, and looks each one up for itself. Only
  what both agree on, and what the second finds fit for all ages, gets in; a story's page has to have
  come up in the searches.
- **What it costs**: up to about 12 cents a look-up, nearly all of it searches (a cent each, at most 5
  and then 7), at most once every `TROONOOZ_TROOLIES_HOURS` (20; `0` turns it off), and only while
  someone plays: when the game is opened, and when HQ is opened within three days of a game. One
  look-up serves everyone on the same troonooz. A look-up that fails is tried again after 30 minutes,
  then an hour, and so on. The model is `TROONOOZ_TROOLIES_MODEL` (the find model, unless set).
- The game never waits for them, and plays just as well without them (or without a server at all).
- Demo mode has sample ones. **No real look-up had been made when this was written** (there was no
  Claude key where it was built): the first one is worth looking at in the server's log, which says
  how many were written, how many held up, and what each left-out one got wrong.

## Things it promises

- **Nothing is lost by leaving.** Every answer counts the moment it's given (`afterAnswer`, `withOpen`):
  leave with the ✕, get a call, or let the iPhone close the app, and the flight goes on from the next
  stop; left after its last answer, it lands by itself the next time. An answer you've seen can't be
  given again.
- **Nothing pulls you out.** A review that finishes while you play is announced over the game, by the
  same glass notice as elsewhere; HQ, underneath, doesn't open it by itself (`trooliesOpen()` in
  `history.tsx` and `_layout.tsx`). Tapping the notice, a notification or the Share sheet leaves the
  game, and your place in it is kept.
- **The day's flight is never spoiled**: Free Flight and Rush stay away from the stories in the next
  seven days' flights (`comingUp`). It's the same for everyone with the same stories; only the first
  score of the day counts, and flown again it's for fun.
- **The app around it is untouched.** While the game is closed nothing is drawn or running, and the 3D
  tree, HQ and the sky are exactly as they were. The game never uses native 3D transforms (they stop
  nearby text being drawn on iOS): everything is placed with the math in `space.ts` and drawn flat, on
  the phone's animation thread.
- **Reduce Motion, larger text and VoiceOver work**: the stars hold still and places fade; text grows
  up to a quarter; every portal, statement, year and button is read out and can be used by itself, and
  My Sky has a list of the same stories.
- It needs no new build: no native part was added, so it reaches the iPhone as a quick update. Its six
  sounds (`mobile/assets/sounds/troolies`, made by `scripts/make-sounds.py` on the ship's own engine
  note) follow Settings' Sound switch and the silent switch.

## Where things are

`mobile/src/lib/troolies/`: the game with no screens in it, all unit-tested (`mobile/test/troolies*.test.ts`).

| File | What it is |
| --- | --- |
| `types.ts`, `deck.json`, `deck.ts`, `tricks.ts` | The stories, their form, and the tricks and topics |
| `flight.ts` | Which stories a flight stops at: the day's, a free one, a Rush |
| `game.ts` | The rules: points, the streak, the spheres, how far a flight has got. All the numbers are at the top, in `SCORE` and `RUSH` |
| `days.ts` | Each day's planet: its name, and what pays more there |
| `progress.ts`, `store.ts` | What's kept on the iPhone, and keeping it |
| `fresh.ts`, `useFresh.ts` | This week's stories from the server |
| `space.ts` | The 3D math: the stars, the flick, the tunnel of years, the globe, things bursting |
| `layout.ts` | Where everything goes on a screen, from a small iPhone to an iPad |
| `panel.ts`, `useOpen.ts` | Whether the game is open, from anywhere in the app: `openTroolies()`, `closeTroolies()`, `trooliesOpen()` |
| `looks.ts` | What Oo can wear, and what earns it |
| `share.ts`, `quotes.ts`, `taglines.ts` | What's shared; typeset quotes; the small joke under the title, a new one each visit (a day's first says how the day got its name) |

`mobile/src/components/troolies/`: the screens.

| File | What it is |
| --- | --- |
| `TrooliesCard.tsx` | The way in, at the bottom of Settings (`SettingsBody.tsx`). `troonooz://troolies` opens it too |
| `WithTroolies.tsx` | Flying in through the app and back out of it, around everything (`_layout.tsx`) |
| `Game.tsx` | The game: one sky and the places in it |
| `Home.tsx`, `Planet.tsx`, `Title.tsx`, `RankBar.tsx` | The title screen |
| `Flight.tsx`, `Hud.tsx`, `Act.tsx` | A flight, the row at its top, and how a place arrives and passes |
| `ClaimRound.tsx`, `TrioRound.tsx`, `WarpRound.tsx`, `BossRound.tsx`, `round.ts` | The four kinds of stop |
| `flick.ts`, `Heat.tsx` | Throwing the bubble, and how it burns on a streak |
| `Reveal.tsx`, `Landing.tsx`, `StoryRow.tsx` | The true story, the landing, and a story in a list |
| `Rush.tsx`, `MySky.tsx`, `Looks.tsx` | Rush, My Sky and Oo's looks |
| `Oo.tsx`, `Wear.tsx`, `NewLooks.tsx` | Oo, what it wears, and a new look being earned |
| `Glass.tsx`, `GoldStar.tsx`, `Portal.tsx`, `Bubble.tsx`, `Beams.tsx`, `Burst.tsx`, `BigType.tsx`, `Night.tsx`, `WarpSky.tsx` | What it's all made of |
| `feel.ts`, `look.ts`, `motion.ts` | Touch and sound together; colors and lettering; movement |

## Trying a change

No iPhone needed for a first look (`scripts/troolies/`):

```
node scripts/troolies/preview.mjs <folder>     # the game as a web page, in under a second
node scripts/troolies/robot.mjs <folder>       # plays a whole flight in it, with pictures of every screen
```

The page is the app's own code, with small stand-ins for the iPhone's parts: no haptics, and Share
copies the words. Everything else about it (the flick, the sounds, what's kept) is real.

Add `--debug` to the first for the robot's sake: a browser draws nearly anything, so then every style
the game uses also goes through React Native's own code for iOS, every animation is held to what the
iPhone's animation thread can run, and glowing text has to have room for its glow
(`scripts/troolies/iphone.mjs`). The robot counts whatever an iPhone would leave out as a problem.

**What only an iPhone can say**, and hadn't been tried on one when this was written: how it feels in the
hand (the flick, the haptics), how smoothly it runs, how loud the sounds are, and VoiceOver.

## What three test players said

Three AI players (not people) played it through the screen, each as somebody else: a 17-year-old gamer, a
careful reader of 61 on a small iPhone, and a game designer. All three loved the flick, Oo's laser eyes
and costumes, landing on an exact year, and the jokes; the designer called Rush the best loop in it. What
they found dull or confusing was changed: right and wrong that couldn't be told apart, a Big One that
felt like a form, losing without a laugh, a landing with nothing to come back for, words that gave the
answer away, and small things (a globe that wouldn't hold still, a look that changed by itself).

What the designer said not to do, and it hasn't been done: no clock on a flight, no coins, shop or
energy, no made-up percentages or pretend rivals, no longer flights, no quiz after the story, no scolding
for a day missed.

## Open questions and ideas

Questions for the owner, each with what it does until they say otherwise:

1. **Where should the game live later?** For now, the bottom of Settings, as asked. The careful reader
   said they would never have looked there.
2. **Should people who share a troonooz see each other's scores?** Not built.
3. **How close to politics may a story get?** For now, not at all.
4. **Are up to about 12 cents a day all right for the week's stories**, on days someone plays? On.
5. **Always night, also in light mode?** Yes for now, unlike the rest of the app.
6. **A quiet reminder when the day's flight is ready?** Not built: the app's notifications are for reviews.

Ideas, the ones likely to add the most fun first:

- **Play while a review runs**: from HQ's in-progress block into a one-minute round, and back when it's done.
- **From your reviews**: rounds made from the claims your own reviews settled (`GET /api/claims` has them).
- **Dare a friend**: a link that opens the same flight, with your score to beat.
- **Your sky in the app's sky**: the stories you've uncovered shining among the stars behind HQ and the reviews.
- **The real picture** on a true story, from the page that settles it (the server already reads such
  pictures for Similar Products: `src/analysis/thumbs.ts`).
