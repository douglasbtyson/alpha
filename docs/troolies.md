# Troolies

**Troo + lies.** A small arcade game inside the troonooz app, about the true stories behind things
people share that are misunderstood or untrue. The owner asked for it on December 24, 2026: fun first,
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
whatever you're doing, blinks, widens at a surprise, shoots lies down with its eye beams, and winks when
you're right, and the wink is the logo's check. Oo is also the double O in the title. Poke it.

**The three spheres** at the top are your shields and your rating. A miss puts one out; three right in
a row lights one again. Land with all three lit and it's a perfect flight. With all three out you fly on
by Oo's headlights, in the dark, until three in a row light one. A flight never ends early: you always
reach the true story at the end.

**Heat.** Two right in a row and everything pays double, up to five times. You see it before you read it:
the bubble grows a tail of light, then sparks, then fire, and at ×5 it burns gold (`HEAT` in `Heat.tsx`).

**Gold is right, violet is wrong. Green and rose only ever mean troo and lie.** Someone who called a lie
a lie got it right, so nothing about winning may be drawn in the lie's color (`WON`, `LOST` in `look.ts`).

## A flight

About three minutes and seven or eight stops, the same for everyone each day. Four kinds of stop:

| Round | What you do |
| --- | --- |
| **Troo or Lie** | A claim floats on glass with its picture in a bubble. Flick the bubble into the LIE portal (left) or the TROO portal (right), or tap a portal. |
| **Pop the Lie** | Three statements about one story, two of them true. Tap or flick the lie and Oo's beams burst it. |
| **Time Warp** | "When did this really happen?" Spin through the years and lock one in. The closer, the more points; the dial then runs from your year to the real one. |
| **The Big One** | Always last: a fight with a planet that's hiding a famous misunderstood story, over up to three questions. Throw the bubble at one of two glass targets; every right answer cracks the planet. |

**The Big One is a dare** (`bossAsks`, `bomb`, `bombAll` in `game.ts`). The first two right, and you hold the
**truth bomb**: throw it now for 300 more and the planet bursts open on the true story, or take one more
question for 900, where a miss makes it a dud. Miss along the way, and the last question is the last
chance: right, and the bomb goes off after all; wrong, and the planet gets away.

After every answer, in two beats: first what happened ("BUSTED", the claim with its mark, a one-line
punch), then the true story in a sentence or two, how the trick works ("Swapped photo: a real picture
with the wrong story"), and a link to the source. Tap to fly on. A miss is told as a miss, kindly and
with a joke, and never looks like a win. What's stamped and said comes round in turn, so nothing repeats
for a while (`lines.ts`).

**The real picture.** Then the story's own photo prints out from under the glass, a little crooked, and a
tap brings it up close; it's in the opened story later too (`RealPicture.tsx`). Your troonooz server reads
it from the page that settles the story: the picture that page names for itself, at no cost and with no
Claude (`src/server/troolies-pictures.ts`, `GET /api/troolies/picture`, kept in
`data/troolies-pictures.json`). Logos, icons and stand-ins don't count as photos, and neither does
anything small. With no photo, no server or no connection, the card is as it was, with its emoji.

**The gold star.** You carry one star a flight, for the Troo or Lie you're surest of: put it on before you
answer. Right pays 400 more, and it grows with every one you hold it past (700, 1,000, 1,500), so there's
a reason to wait and a risk in waiting; wrong burns it. The last claim of the flight says it's the last
chance to use it (`star` in `SCORE`, `canStar`, `lastStar`).

**Oo's tips.** Once a flight, after your first ever, Oo whispers which it is, and as often as not it's
bluffing. When it bluffs, its eyes dart to the portal that's right; catch the bluff and it pays 300
(`tipsFor`, `Whisper.tsx`). In the game only: nothing Oo says here is what a review says.

**Rematches.** A story that has fooled you every time comes back first in a Free Flight on a later day,
marked REMATCH ("This one got you last time."), and beating it is stamped REVENGE (`isRematch`).

**The landing.** Oo lands with you (`Pilot.tsx`): two bows for a perfect flight, crooked and smoking after a
crash. Then your score against your best, what fooled you, how near the next look for Oo is, and
tomorrow's planet, with its Big One by name.

## Every day has its planet

The days of the week are named after the Sun, the Moon and five planets, so each day's flight goes to
its own, with its own colors, its own route (which stops, in which order: `ROUTES`), and one thing that's
different there:

| Day | Its name here | What's different |
| --- | --- | --- |
| Sunday | SUN DAY | Oo is sunstruck: it whispers on every Troo or Lie, and some are bluffs. Watch its eyes. |
| Monday | MOON DAY | The dark side: no lights but Oo's, and streaks climb twice as fast. |
| Tuesday (Mars) | TROOSDAY | Every troo called right pays double. |
| Wednesday (Mercury) | WHENSDAY | Two Time Warps, both paying double. |
| Thursday (Jupiter) | THOR'S DAY | Lightning strikes twice: two Big Ones. |
| Friday (Venus) | LIE-DAY | Every lie caught pays double, and there are more to pop. |
| Saturday (Saturn) | SATURN DAY | The gold star pays double. |

It's said under FLY, as the flight starts, and again at the one stop it's about; on Troosday and Lie-day
the portal it's about wears a ×2. It never says which answer is right: nothing about a claim's worth
shows before it's answered. A first flight has none of it (there's enough to take in). A Free Flight goes
back to a planet you've flown on its day, or out into open space (`freePlanet`). All of it is one table and
a few short functions in `days.ts`. Flying on all seven days earns Oo a ring like Saturn's.

## Beside the daily flight

- **Free Flight**: as many as you like, stories you haven't seen first, then ones you missed.
- **Rush**: a minute on the clock, swipe left for a lie and right for troo; three misses end it. The clock
  stands still while a story's punch line shows, big. It starts again at once, and its end shows the
  best of what you just learned.
- **My Sky**: every true story you've uncovered is a star in a globe you can spin, each subject a
  constellation. Tap a star to read it again or share it. **Tap a constellation's name to fly there**: a
  flight all about that subject, as far as there are stories (`steered`). A star still hidden says which
  of this week's flights it's on, or **Fly to find it** takes you to its corner (`fliesOn`, `aboard`). A
  free flight already under way turns that way and keeps its score.
- **Hunt one**: from Oo's Looks and the landing, a flight with one of the kind of lie you still need
  hidden somewhere along the way (`quarry`, `HuntPill.tsx`).

## Scoring

- Troo or Lie: 100, plus up to 50 for speed. Pop the Lie: 200, plus up to 100. Time Warp: up to 300 by
  closeness, 500 for the exact year. The Big One: 150 a question, plus the bomb's 300 or 900.
- A streak multiplies: ×2 from two in a row, up to ×5. The star's and a bluff's points aren't multiplied.
  Each sphere still lit at the end adds 500.
- Rush starts with 60 seconds; right adds a little time and wrong takes some.
- Points add up over time to a rank, from Rookie to Lie Detector (`RANKS` in `progress.ts`), about two
  months of daily flights away.

## Oo's looks

Twenty silly things for Oo to wear, each earned by playing: one for each of the ten tricks, once
you've caught it a few times (a third eye for Made with AI, a very tall hat for Stretched, a curly
mustache for Fake quote); one each for a first landing, an exact year, a perfect flight, 15 in one
Rush, three days in a row, all seven days of the week, 150 stories and all ten tricks; and two for the
time of year (a Santa hat December 18 to 26, a party hat around New Year's), which Oo puts on by itself on
those days.

- Flying a few kinds of players through the deck, a new one comes about every other day in the first
  week, and the last of them after about two months of daily flights.
- A new one drops onto Oo during the true story that earned it, or at the landing, with its name and a
  line. Oo wears it everywhere, the title included. One you picked by hand stays on when a new one is
  earned.
- **Oo's Looks**, the page where you pick one, opens from the pill at the title screen's top right or
  from Oo itself; ones not earned yet are dark shapes with how to earn them.
- **To add one**: its line in `looks.ts` (what it takes, and how far it reaches above Oo, so there's room
  for it on every screen), and its drawing in `Wear.tsx`, made of plain rounded shapes. What was already
  done counts the day it's added.

## The stories

324 come with the app, in `mobile/src/lib/troolies/deck.json`, so the game works offline, at once, and
at no cost: 201 claims (99 troo, 102 lies), 52 trios, 40 warps and 31 big ones, about a third of them
about things that went around in 2024, 2025 and 2026.

**How long they last.** A week of daily flights uses 26 claims, 13 trios, 8 warps and 8 big ones, so
the first big ones and trios come round again after four weeks, warps after five, claims after more than
seven, each time in a new order. Free Flights and Rush use them up sooner. More trios and big ones are
what would make it last longest.

**How they were checked.** Each was researched with web searches and links to the page that settles it.
Every answer was then checked twice more by someone given only the statement, not the answer; two
reviewers went through the details of every true story, and what they doubted was fixed or softened; and
the statements reworded since were checked blind once more. No check contradicted an answer; a few,
mostly odd news from late 2026, came back as "can't tell". **The checks went by what the searches showed
of each page, and by what the checkers knew: the pages themselves couldn't be opened from the session
that wrote them.** If someone reports a story as wrong, open its page first.

Rules for every story: the answer is plainly true or plainly false as worded; a page people can open
backs it up; nothing about party politics, religion, war, or people getting hurt; no private people's
names; never unkind about people who believed it.

**Wording can give an answer away.** Three test players noticed, on their own, that long odd details
meant troo and "first", "only" and "officially" meant lie. The statements were rewritten so that guessing
from the words alone is barely better than a coin flip (59%; it was 65%), and The Big One's wrong answers
are now as odd as the right ones. When adding stories, write the lies with the same care for detail as
the true ones, and keep them certainly wrong.

A Pop the Lie's story is about its lie, and each true statement can carry a `note` with its own short
"wait, really?". `ours` marks a lie that was written for the game and isn't one that went around: its
badge says OO'S BLUFF, so the game never says people fell for it.

**To add stories**, put new ones at the **end** of their list in `deck.json`, one to a line, in the
form `types.ts` describes. The first time through, the days' flights take the stories in the order of
the list, so adding at the end leaves the days already dealt as they were; put one in the middle, and
two people with different versions of the app get different flights. `months` keeps a story to its time of
year. `mobile/test/troolies-deck.test.ts` checks the format, that every line fits its place on a small
iPhone, the spelling and the typeset quotes, and that no day in the first weeks repeats a story or has
two claims on one topic.

**The ten tricks** (`tricks.ts`) are how lies work, each with one line on catching it next time: Old
news, Swapped photo, Made with AI, It was a joke, Missing half, Bent numbers, Fake quote, Made up,
Stretched, Scam bait. The game counts which ones get past you, and says so at the landing. That's where
the learning that lasts is: games that show players how misinformation is made have been found to [make
them better at spotting it](https://pmc.ncbi.nlm.nih.gov/articles/PMC6952868), and the effect fades,
which is why this one is made to be played again.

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
| `flight.ts` | Which stories a flight stops at: the day's, a free one, one to a constellation, a Rush |
| `game.ts` | The rules: points, the streak, the spheres, the star, Oo's tips, how far a flight has got. All the numbers are at the top, in `SCORE` and `RUSH` |
| `days.ts` | Each day's planet: its name, its route, and what's different there |
| `progress.ts`, `store.ts` | What's kept on the iPhone, and keeping it |
| `fresh.ts`, `useFresh.ts` | This week's stories from the server |
| `photos.ts` | The real pictures, asked for once each |
| `space.ts` | The 3D math: the stars, the flick, the tunnel of years, the globe, things bursting |
| `layout.ts` | Where everything goes on a screen, from a small iPhone to an iPad |
| `panel.ts`, `useOpen.ts` | Whether the game is open, from anywhere in the app: `openTroolies()`, `closeTroolies()`, `trooliesOpen()` |
| `looks.ts` | What Oo can wear, and what earns it |
| `lines.ts`, `taglines.ts` | What's stamped and said after an answer; the small joke under the title, a new one each visit (a day's first says how the day got its name) |
| `share.ts`, `quotes.ts` | What's shared; typeset quotes |

`mobile/src/components/troolies/`: the screens.

| File | What it is |
| --- | --- |
| `TrooliesCard.tsx` | The way in, at the bottom of Settings (`SettingsBody.tsx`). `troonooz://troolies` opens it too |
| `WithTroolies.tsx` | Flying in through the app and back out of it, around everything (`_layout.tsx`) |
| `Game.tsx` | The game: one sky and the places in it |
| `Home.tsx`, `Planet.tsx`, `Title.tsx`, `RankBar.tsx` | The title screen |
| `Flight.tsx`, `Hud.tsx`, `Act.tsx` | A flight, the row at its top, and how a place arrives and passes |
| `ClaimRound.tsx`, `TrioRound.tsx`, `WarpRound.tsx`, `BossRound.tsx`, `round.ts`, `clock.ts` | The four kinds of stop |
| `flick.ts`, `Heat.tsx`, `GoldStar.tsx`, `StarBadge.tsx`, `Whisper.tsx`, `Poke.tsx` | Throwing the bubble, how it burns on a streak, the star, Oo's tips, and poking Oo |
| `Reveal.tsx`, `RealPicture.tsx`, `photos.ts` | The true story, and its real picture |
| `Landing.tsx`, `Pilot.tsx`, `HuntPill.tsx`, `StoryRow.tsx` | The landing, Oo on it, "hunt one", and a story in a list |
| `Rush.tsx`, `RushEnd.tsx`, `MySky.tsx`, `Looks.tsx` | Rush and its end, My Sky, and Oo's looks |
| `Oo.tsx`, `Wear.tsx`, `NewLooks.tsx` | Oo, what it wears, and a new look being earned |
| `Glass.tsx`, `Portal.tsx`, `Bubble.tsx`, `Beams.tsx`, `Burst.tsx`, `BigType.tsx`, `Night.tsx`, `TopFade.tsx`, `WarpSky.tsx` | What it's all made of |
| `feel.ts`, `look.ts`, `motion.ts` | Touch and sound together; colors and lettering; movement |

On the server: `src/analysis/troolies.ts` and `src/server/troolies.ts` (this week's stories),
`src/server/troolies-pictures.ts` (the real pictures), each with its tests in `test/`.

## Trying a change

No iPhone needed for a first look (`scripts/troolies/`):

```
node scripts/troolies/preview.mjs <folder>            # the game as a web page, in a couple of seconds
node scripts/troolies/preview.mjs <folder> --debug    # the same, held to what an iPhone accepts
node scripts/troolies/robot.mjs <folder>              # plays a whole flight in it, with pictures of every screen
node scripts/troolies/robot.mjs <folder> --day=2027-01-04 --size=375x667    # as if it were that day, on that size of phone
```

The page is the app's own code, with small stand-ins for the iPhone's parts: no haptics, and Share
copies the words, or shows them to copy. Everything else about it (the flick, the sounds, what's kept)
is real, but for what needs a server: the week's stories and the real pictures. In the `--debug` page, a
script can put a pretend server on `window.trooliesServer` to see those too.

With `--debug`, since a browser draws nearly anything, every style the game uses also goes through React
Native's own code for iOS, every animation is held to what the iPhone's animation thread can run, and
glowing text has to have room for its glow (`scripts/troolies/iphone.mjs`). The robot counts whatever an
iPhone would leave out as a problem.

**What only an iPhone can say**, and hadn't been tried on one when this was written: how it feels in the
hand (the flick, the haptics), how smoothly it runs, how loud the sounds are, and VoiceOver.

## What test players said

All of them AI players (not people), each playing it through the screen as somebody else.

**The first three** (a 17-year-old gamer, a careful reader of 61 on a small iPhone, a game designer) loved
the flick, Oo's laser eyes and costumes, landing on an exact year, and the jokes. What they found dull or
confusing was changed: right and wrong that couldn't be told apart, a Big One that felt like a form,
losing without a laugh, a landing with nothing to come back for, and words that gave the answer away.

**A critic** then scored it: the first minute 9 out of 10, juice and humor 9, but variety from day to day
4: "every flight is the same eight stops in the same order with almost nothing at risk." So each day got
its own route, the star grew, Oo began to whisper and bluff, and The Big One became a dare. **A busy
parent** liked the punch lines and doubted they'd remember it in two weeks, down in Settings. **A
12-year-old** ("really fun, with school in the middle") asked to see the real pictures, and now can.

What the designer said not to do, and it hasn't been done: no clock on a flight, no coins, shop or
energy, no made-up percentages or pretend rivals, no longer flights, no quiz after the story, no scolding
for a day missed. What the critic said not to touch: no tutorial, with a story one second after FLY; the
flick; Oo's laser; the dial running from your year to the real one; ×5 snapping off on a miss; the jokes.

## Open questions and ideas

Questions for the owner, each with what it does until they say otherwise:

1. **Where should the game live later?** For now, the bottom of Settings, as asked. Two of the players
   said they would never have looked there, or would forget it.
2. **May Oo, the app's logo, bluff?** In the game only, it does.
3. **Should people who share a troonooz see each other's scores?** Not built. The same goes for how many
   people each story fools, which needs a count shared between players: nothing in the game is made up.
4. **How close to politics may a story get?** For now, not at all.
5. **Are up to about 12 cents a day all right for the week's stories**, on days someone plays? On.
6. **Always night, also in light mode?** Yes for now, unlike the rest of the app.
7. **A quiet reminder when the day's flight is ready?** Not built: the app's notifications are for reviews.

Ideas, the ones likely to add the most fun first:

- **Real or not?** A stop that shows a real photo or clip and asks if it's what it says.
- **Play while a review runs**: from HQ's in-progress block into a one-minute round, and back when it's done.
- **From your reviews**: rounds made from the claims your own reviews settled (`GET /api/claims` has them).
- **Dare a friend**: a link that opens the same flight, with your score to beat.
- **The Price Is Weird**: spin a dial to guess what something absurd sold for.
- **Your sky in the app's sky**: the stories you've uncovered shining among the stars behind HQ and the reviews.
