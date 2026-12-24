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
a row lights one again. Land with all three lit and it's a perfect flight. A flight never ends early:
you always reach the true story at the end.

## A flight

About three minutes, eight stops, the same for everyone each day:

| Stop | Round | What you do |
| --- | --- | --- |
| 1, 2, 4, 6 | **Troo or Lie** | A claim floats on glass with its picture in a bubble. Flick the bubble into the LIE portal (left) or the TROO portal (right), or tap a portal. |
| 3, 7 | **Pop the Lie** | Three statements about one story, two of them true. Tap the lie and Oo's beams burst it. |
| 5 | **Time Warp** | "When did this really happen?" Spin through the years and lock one in. The closer, the more points. |
| 8 | **The Big One** | One famous misunderstood story in three questions. Every right answer cracks it; at the end it bursts open on the true story. |

After every answer: the verdict stamped on the glass, a one-line punch, the true story in a sentence
or two, how the trick works ("Swapped photo: a real picture with the wrong story"), and a link to the
source. Tap to fly on.

Beside the daily flight: **Free Flight** (as many as you like, stories you haven't seen first, then
ones you missed), **Rush** (sixty seconds, swipe left for a lie and right for troo, three misses end
it), and **My Sky**, where every true story you've uncovered is a star in a globe you can spin; tap one
to read it again or share it.

## Scoring

- Troo or Lie: 100, plus up to 50 for speed. Pop the Lie: 200, plus up to 100. Time Warp: up to 300 by
  closeness, 500 for the exact year. The Big One: 150 a question, 300 more for all three.
- A streak multiplies: ×2 from two in a row, up to ×5. Each sphere still lit at the end adds 100.
- Points add up over time to a rank, from Rookie to Lie Detector.

## The stories

The built-in stories are in `mobile/src/lib/troolies/deck.json`, so the game works offline, instantly,
and at no cost. Each was researched and checked against the page it links to, and then checked a
second time by someone who wasn't told the answer.

Rules for every story: the answer is plainly true or plainly false as worded; a page people can open
backs it up; nothing about party politics, religion, war, or people getting hurt; no private people's
names; never unkind about people who believed it. `mobile/test/troolies-deck.test.ts` checks the
format, the lengths and the wording.

## Where things are

- `mobile/src/lib/troolies/`: the game with no screens in it (stories, picking a flight, scoring,
  what's kept on the iPhone, the 3D math), all unit-tested.
- `mobile/src/components/troolies/`: the screens.
