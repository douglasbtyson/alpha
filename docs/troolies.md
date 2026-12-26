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
Leaving, the screen shrinks away behind you into the very card you tapped, its name landing on the card's
own name, as Settings comes back around it (`FLY`, `wayOut`, `outAt` in `lib/troolies/panel.ts`).

**Oo**, the two overlapping rings of the troonooz logo, is alive here: a pair of goggles that looks at
whatever you're doing, blinks, widens at a surprise, shoots lies down with its eye beams, and winks when
you're right, and the wink is the logo's check. Oo is also the double O in the title. Poke it: whatever it has on, it
does something silly with.

**The three spheres** at the top are your shields and your rating. A miss puts one out; three right in
a row lights one again, and you see it coming: each right answer makes an ember in it grow (`coming` in `game.ts`, `Orb` in `Hud.tsx`; a player with two right on Moon Day
had one light and thought they'd done something wrong). With all three out you fly on by Oo's headlights, in the dark, until three in a row
light one. A flight never ends early: you always reach the true story at the end. (A **perfect flight** is every
stop right, and all three of The Big One's questions: `perfect` in `game.ts`.)

**Heat.** Two right in a row and everything pays double, up to five times. You see it before you read it:
the bubble grows a tail of light, then sparks, then fire, and at ×5 it burns gold (`HEAT` in `Heat.tsx`).
It's the only thing that multiplies points, and there is no clock on a flight: speed belongs to Rush.

**Gold is right, violet is wrong. Green and rose only ever mean troo and lie.** Someone who called a lie
a lie got it right, so nothing about winning may be drawn in the lie's color (`WON`, `LOST` in `look.ts`).

## A flight

About three minutes and seven or eight stops, dealt by the day (stories you've already had are swapped for
new ones). Eleven kinds of stop, one of them only on Lie-day:

**The very first flight is picked by hand, and the same for everyone** (`FIRST_FLIGHT` in `flight.ts`): the
Louvre's password, Glasgow's Wonka event, the eagle in Montreal, the first "OMG", the officer who turned into a
frog, a trick your own memory plays, and Jimothy the raccoon. They're the stories the two readers laughed at
and would retell the most, and someone's first minute shouldn't hang on what the day happened to deal. It's the game at
its plainest: seven stops, with no star, no Ballpark, no Fix the Fib, no planet's rule and one Big One (`gently`
sees to that for any other flight someone starts with). The star comes with the second flight. From the third on there's
Fix the Fib, Your Turn to Lie and Smells Fishy on their days, and the way to a look you still need; and Chicken or Egg
comes with the eighth, something new for the second week, Twisted with the eleventh, and Tall Tale with the fifteenth,
for the third. (Lying to Oo and sniffing at posts used to wait for weeks two
and three. They're what players like best, and one said they might have quit before they got there. Two new games on one
flight are one too many, though, so a third flight with a post aboard keeps its Fix the Fib for the next: `fibless`.)

| Round | What you do |
| --- | --- |
| **Troo or Lie** | A claim floats on glass with its picture in a bubble. Flick the bubble into the LIE portal (left) or the TROO portal (right), or tap a portal. |
| **Pop the Lie** | Three statements about one story, two of them true. Tap or flick the lie and Oo's beams burst it. A story you may never have heard of says what it is under its title, in one short line (`setup`). |
| **Fix the Fib** | A sentence in big letters, all of it true but for one bit, which is a lie. Three or four of its bits are glass tiles; tap the one that's bent. A first tap on a true bit only turns it green, and there's one more. |
| **Your Turn to Lie** | Lie-day only, in Fix the Fib's place. A sentence that's all true, with three tiles; tap one and it turns over to a lie, then TELL OO. The odd bit Oo never forgets, and it has something to say about it; the dull one it doesn't notice. Two tries. |
| **Time Warp** | "When did this really happen?" Spin through the years, with what those years had flying past (the telephone, flying saucers, disco, pagers), and lock one in. There are two shots: after a first one that's out, it's LATER! or EARLIER!, and what it ruled out goes dark. The closer, the more points; the dial then runs from your year to the real one. A year or two too far makes a light flicker, and it holds (`warpAlmost`). |
| **Ballpark** | "How many KitKats got stolen?" A number on a dial of tens, hundreds, thousands and millions, with that many of the thing piling up in the sky as you turn it. Half to double counts, and there are two shots: after the first, it's HIGHER! or LOWER!. |
| **Chicken or Egg** | Two glass eggs, each with a thing in it: the Oreo and sliced bread. Tap the one that came first. Both shake, the older one hatches with its year, then the other. |
| **Smells Fishy** | A social media post, made up by the game, that spreads a rumor people really shared. Three bits of it give it away: tap them, and out of each jumps a fish. A bit that's fine only says so, and the post gets shared some more; three of those, and it's everywhere. |
| **Tall Tale** | A fire out in space, with Oo behind it, retelling a Big One you've met: four lines, one after another, with a lie in one of them, or in two, or in none. After each it's LIAR! or GO ON…, and there's no going back to a line. A lie pays the moment it's caught, and with both out the rest just comes. One that got by only comes out at the end; doubt two true ones, and Oo won't tell the rest. |
| **Twisted** | A true story you haven't heard, with all three of its bits wrong, each on a wheel, like a combination lock. Turn them: on each is what's so, and a lie you might believe. LOCK IT IN, and Oo listens for the click, then says how many are right and not which. Three tries. |
| **The Big One** | Always last: a fight with a planet that's hiding a famous misunderstood story, over up to three questions. Throw the bubble at one of three glass answers, straight ahead or to either side; every right one cracks the planet. |

**The Big One is a dare** (`bombPays` in `game.ts`). The first two right, and you hold the **truth bomb**, beside
the last question, and it's **double or nothing**: throw the bomb now for a sure 600, or answer for 1,200, where a miss makes it a dud. (It used to be a sure
300 against 900, and nobody ever took it: a bet is only one when both sides tempt you. Then 600 against 900, and somebody took it and found the next day that the last question had
paid its own 150, times the streak, on top: "I took the worse deal because of what it said." So once you hold the bomb, the last question pays nothing of its own, `bossPays`: what the
card says is all there is. Going on is the better bet when you're surer than half, about how sure the test players were.) Either way
the planet bursts open on the true story, and whoever threw the bomb can still read the question they skipped
(but it takes all three questions to make a flight perfect, so a run of perfect flights ends there).
Miss along the way, and the last question is the last chance: right, and the bomb goes off after all, for 300;
wrong, and the planet gets away. Its name is on the title screen, under FLY, from the second flight on: it's what
you're flying toward. The planet is ringed and lit from behind like an eclipse, with the truth glowing through its
crust, brighter with each crack (`Whopper` in `BossRound.tsx`). One you've met is promised as "It's back: …" (`billing`). All three right is answered with a line of that
story's own (`won`): "Three for three. Click your heels."

**Each question has three answers** (since December 26, 2026). With two, a guess was a coin flip: three test players
in a row won nearly every one by picking the better story, and then the bomb was no bet at all. The three stand the way
the bubble can be thrown: one straight ahead, over the other two, which are on either side of the way to it. A throw
goes to the one ahead when it's headed up and leans less than about 20 degrees (`flickAhead`, `FLICK.wide` in
`space.ts`), and what's lit while the bubble is dragged is always what letting go would hit (`aims` in `flick.ts`); a tap
on an answer does as well. The widest is the one ahead, so the longest answer of the three, or nearly, goes there. On
an iPhone shorter than 600 points (`TIGHT`) three answers leave no room for the iPhone's larger letters. A Big One from
the week's news can still have a question with two, side by side.

**The last question is the hardest, and the end card adds something** (since December 26, 2026). A player got all fifteen
questions of five Big Ones right and never threw the bomb: "By question three the story has shown me where it's going." So a
round ends on the question its first two don't help with: not where the wolf's photo came from (in this game, AI), but what
became of the man who made it. And the card at the end no longer tells the three answers over again: it has the punch line and one
thing they didn't say (`adds` in the deck, about 80 letters; a test compares it with the questions four words at a time). My Sky, the
landing's list and a friend still get the whole `story`.

**A Big One you've met comes back for ROUND TWO** (`again` on each in the deck; `secondRound` in `deck.ts`): the same
story with three other questions, another punch line, and the rest of what's known about it, so nobody wins it by
remembering where the answers were. The first time, you learned that Pixar really deleted most of "Toy Story
2"; the second, how the computer that saved it got back there (belted into a Volvo). If you cracked it then, it
comes with bandages on, and it says when: "You cracked it on Jan 3. Three new questions." A third meeting has the
first questions again, and so on, by how often *you* have met it, whatever the day dealt. A flight keeps it as
`toy-story-2-deleted+`. (A planet that got away the first time comes back with its second round too.)

**Ballpark's numbers are the punch line** (`ballpark.ts`, `Dial.tsx`, `Swarm.tsx`, `BallparkRound.tsx`): 413,793
KitKat bars, $12.1 million for a gold toilet, 20,000 emus. The dial runs on powers of ten, so a flick goes
from dozens to millions, and what's counted swarms in rings the bigger the number gets. The number comes up
to the real one by itself at the end, and says how far off you were in words ("3.4 times too low"). Many of
its questions come from a story in the deck told another way: a day's flight keeps the two four days apart or more,
and a Free Flight a week (`of` on a guess, `spoils`; `TOLD`, `AHEAD`), and none is on the very first flight. The same
goes for the forty Time Warps made of a year another story tells (`of` on a warp): the week you learn that Bigfoot's hair
was a deer's isn't the week you're asked when the FBI found out.

**A dial's arrows** (Ballpark's and Time Warp's) take one step at a tap; held down, the dial runs on that way, at a walk and then faster, until the finger
lifts (`HELD` in `dial.ts`, `Nudge` in `Dial.tsx`). Somebody in their second week said the arrows crept.

**After a first shot that's out, a dial stays where it is** (`yearsFree`, `yearShut` in `warp.ts`; `freeOf`, `shutAt` in `ballpark.ts`). What that shot
ruled out is dark, and there's nothing to lock in there: the button says "FLY LATER ›" or "‹ GO LOWER" until you've moved it. It used to glide by itself to
where what's open begins, with LOCK IN lit up, and that's a good place to be: for somebody whose first guess is about right, pressing it again without a thought won
four to six times in ten. A newcomer saw it after four wrong first guesses: "each time the dial moved itself to a winning spot."

**Fix the Fib is a word hunt** (`fib.ts`, `FibRound.tsx`): "Scientists taught **hamsters** to **drive** in
about **ten lessons** each." Which bit gives you pause? Oo's eyes fire at the one you tap; the fib bursts, and the
truth drops into its place in gold: goldfish. It's the one stop where you put something right instead of
calling it, and where knowing half the story helps. Finding it on the second tap pays half and still counts as
right. The answer card has the whole sentence across its picture, the fib struck out and the truth beside it.
- **A fib is another telling of a Troo or Lie** (`fib` on a claim in `deck.json`: `"Scientists taught
  [hamsters|goldfish] to [drive] in about [ten lessons] each."`): the bits in brackets, and the bent one with
  what's so after the bar. Its story, its star in My Sky and what's kept about it are the claim's own; a flight
  keeps it as `goldfish-drivers*`. 43 stories have one, and those have their day as a Fix the Fib, never as a
  Troo or Lie; Rush, the table, a Face-Off and a rematch still do that. One a day, but on Thor's Day and, once
  there are Chicken or Eggs (`EGG_FOR`), on Whensday; and later on, a Twisted has its seat on two more.
- **What makes a good one** (a test player tried 72 of them): three or four suspects, one of them the lie, and a truth
  stranger than the lie. A fib that only changes a number falls flat, unless the number is the joke. The lie is in
  each of the four places about equally often, never in the same one two days in a row, and nothing about how long or
  how odd a bit is says which it is, nor whether it's a number (for a while a number was never the lie, and a player
  who noticed had one suspect fewer every day); the tests hold the deck to that.
- **Leave the odd bit true, and bend the plain one next to it.** Two readers who were told only how the quiz goes found the
  lie at the first tap in 26 and 18 of the 43 (guessing would find 11), and 14 of them both did: "$878 for a Cheeto", "tasted
  like pizza", "for ten minutes". Where the lie stood in for the one odd thing in the sentence, it was the one thing in it that
  wasn't odd. So 12 of those now go: a shuttle bus in Hawaii that means "knowledge" (it means "quick"); a man who rigged a
  controller to drive his electric scooter, "and wound up in control of thousands of others" (that part's so; it was his robot
  vacuum). And two that were a modest number now overshoot (nine weeks, ten days). Two new readers found 20 and 13.

**Your Turn to Lie is Fix the Fib turned around** (`bend.ts`, `BendRound.tsx`). Oo has lied all flight; now you get to.
"In **Gainesville**, Georgia, it's illegal to eat **fried chicken** with **a fork**": one lie has to get past Oo, who
half remembers the story. It looks the other way while you're at it (and peeks), then reads along the tiles and stops
at yours. Bend the odd part and it says the lie back: "YOUR MOUTH? Good thing I don't have one." Bend the dull part
and it swears it was there: "SAVANNAH. I'm still paying the fine." That's the joke, and it's the lesson: a real fake is
a true story with one dull bit changed, and nobody checks the map. (Games where people make up a fake themselves are
the ones that studies found to help them spot one.) The answer card strikes your lie out, and one fold says how it got by.
While Oo reads, the page says so ("SHH. OO'S READING. Act natural.") and a white ring goes along the tiles with its eyes;
then it says out loud whether it fell for it: "OO BOUGHT IT" in gold, or "OO'S NOT BUYING IT" in violet.
- **The sentences are Fix the Fib's own**, with the truth in and other bits on tiles (`bend` beside the `fib` in
  `deck.json`: `[your mouth|a fork|Good thing I don't have one.]`, a lie, what's so and what Oo says to it; the one that gets by
  has what nobody checks first: `[Savannah|Gainesville|map: I'm still paying the fine.]`, one of `SLIPS`). A flight
  keeps it as `chicken-fork-law^`. A new `fib` needs its `bend` too, and behind each of the two odd lies a plain one for Pass the
  Lie (`[your mouth|a fork|Good thing I don't have one.|your hands]`).
- **45 other stories have a sentence like that too, for Pass the Lie alone** (a `bend` of their own in `deck.json`: its `say`,
  and a punch line and other words for what's so where they're needed). That round goes through seven a game, and on a
  flight those stories stay the Troo or Lies they are.
- **What a plain lie needs**, going by the one who checked all 129: it's false beyond arguing (killer whales *are* dolphins; whatever
  circles the Sun *is* a satellite); nothing else in the sentence rules it out (no nephew of a man born in 1790 made it to 2025, and a film doesn't win
  an Emmy); it reads right in its place; it's unkind to nobody; and it isn't always the tamer or the earlier one of the two, or that's what people learn.
- **Three tiles, one that gets by**: a place, a date, a number, a name. Its lie has to be plainly false and easy to
  believe; the other two should be a sentence somebody would laugh at before Oo opens its mouth ("Pictures of cats
  with tiny mortgages"). A lie that's true of somebody, or that steps on the punch line, is no good.
- **Nothing moves when a tile turns over**: it's as wide as the longer of its two sides (`widest`). So that a short word
  in a wide tile doesn't give away that there's something longer behind it, a long lie is written a little smaller
  (`lieSize`, down to 70 percent, never under 12 points on the smallest iPhone).
- Telling can't be taken back: leave while Oo listens, and it's told again when you're back (`toldSoFar`; a lie that was
  caught is kept twice, as it's told and once Oo has had its say, so its comeback is never missed). Caught both
  times, it costs a light like any miss, but the story never counts as one that fooled you: you were told what's so. A
  friend gets it as the Fix the Fib.
- **A lie Oo bought makes the rounds**: for three days it's the line under the title. Saturday, "I told everyone “San Diego.”" Sunday,
  "Everyone says “San Diego.”" And only on Monday, "Wait. It was “Seattle”?" (`rumorLine` in `taglines.ts`; `rumor` in `progress.ts`).
- It comes from somebody's third flight on (`BEND_FROM`); until then Lie-day has the Fix the Fib (`known`).

**Time Warp gives you something to go by** (`warp.ts`, `WarpRound.tsx`, `Dial.tsx`). It was one shot in the dark once, and it was the weakest stop there
was: "a cold guess… I had no way in" (somebody in their second week, 6 of 10, where the Ballpark had an 8).
- **Two shots, like the Ballpark**, and the same calls: LATER!, EARLIER!, or WAY either way when the year was so far off that it's worth nothing.
  With two of them, "near enough" is narrower than it was: 6 years on a dial of a hundred (it was 10). Somebody with no idea at all, who only ever goes
  for the middle, gets just under half of the 80 like that; it would have been seven in ten.
- **The years have things in them** (`ERAS`): a kite in 1752, railways in 1830, a flying saucer in 1947, a mirror ball in 1977, toilet paper in 2020. They ride the
  tunnel's wall toward you as you turn, and past, and when the dial runs on to the real year they whoosh by. Only pictures, never a word, and never the
  story's own emoji or one of its props, which would tell. Not with Reduce Motion.

**Chicken or Egg is two surprises and the gap between them** (`eggs.ts`, `EggRound.tsx`, `Egg.tsx`): "Which came
first?" The fax machine or the telephone? The fax, by 33 years. It's the quickest stop there is, and the wait while
both eggs shake is the fun of it. Five days a week, in place of another kind of stop (`EGG_FOR` in `days.ts`; what it stands
in for is kept as `instead`, for someone too new to have met it: `EGGS_FROM`, `known`). It pays like a Troo or Lie; the
star and Oo's help aren't for it.
- **It was there every day once, and that was too much.** Somebody in their second week met it, a Twisted and a Smells Fishy on all three
  mornings they flew: "it came all three mornings". So Sun Day and Thor's Day go without, and have their Pop the Lie back; Sun Day has
  its third Troo or Lie back, too, in place of a post, since that's the day Oo will help you with every one of them.
- **It's made only of years the game's stories already tell**, 48 pairs of them (`eggs` in `deck.json`; `of` says which
  story each year is from, and the opened story links to the page behind each one). So a pair stays four
  days clear of a story that gives one of its years away, before it or after it, and a week on a Free Flight
  (`tellersOf`, `justTold`, `comingUp` in `flight.ts`). The same goes for any two stories that tell each other's number
  (`numberTold`): a Ballpark or a Time Warp and the story it comes from, or two pairs with a year in common. A Free Flight has a pair only
  when there's one that's new to you, or that you haven't had for weeks.
- **A hunch is worth nothing**: three judges who didn't know the answers said which one they'd have guessed, and how
  sure they were. In the pairs that were kept, the hunch is right for 22 of 48. Which side is first says nothing
  either.
- **To add one**: at the end of the list, two names of 42 letters at most that nobody could argue about ("the first
  spam email selling something", not "spam"), the years at least one apart (a few is better), and a punch line on the
  two together.

**Tall Tale is the one for whoever knows the story** (`tale.ts`, `TaleRound.tsx`, `Campfire.tsx`; from somebody's fifteenth
flight on, `TALE_FROM`). Everything else in the game asks about something you may never have heard of. This one goes by
what you've learned here: it's of a Big One you've met, and it's what a friend does who has read it too. "P.T. Barnum wants
him, gets a no, and makes a copy out of concrete." Plaster, wasn't it?
- **It's told, not shown**: a line at a time comes up out of the flames, and the words come one after another, with a
  breath at each comma. A touch anywhere hurries it on. LIAR! and GO ON… sleep until the last word.
- **What's at stake is said before it starts**, somebody's first three times (`Rules`): "Catch a lie, and it pays on the spot. Doubt the
  truth twice, and I'm done talking."
- **There may be no lie at all**, or two, so doubting costs something: 50 points for the first true line you call a lie, and the
  whole tale for the second, "NO MORE STORY". What Oo says to a call is a joke of its own for each line, one for when it's so and
  one for when it's caught. Somebody's very first tale has exactly one lie, because that's what the game is, and their second has none,
  or nobody believes the "or none". From then on, of every six tales one has none, three have one and two have two, never the same
  three times running (`liesIn`). In 20 of the 30 tales the last line can be bent, so where there's one lie it's the earlier of the two
  that's bent more often than not (`twistOf`), or doubting whatever comes last would pay.
- **A lie pays as it burns** (100, times the streak: `earn` in `game.ts`), whatever gets by you later; the end pays another 100, or
  200 when there was nothing to catch. So what's at stake shows, and "That's one. There might be another" is a real question. With one
  of two caught and no true line doubted, the light only flickers (`almost`). Once both are out there's nothing left to ask, so the
  rest of it just comes (`LIES`).
- **Nothing is given away before its end**: a line that's let go only dims, Oo keeps a straight face, and the letters are the
  same size however it's told. Then every line gets its mark, one by one, and a lie that got by burns up, with the truth in its place.
- **It's another telling of the Big One**, kept as `chess-robot@2`: the number says which lines were bent. How you did says nothing about the
  Big One, which comes around for its second round as it would have; all that's kept is the day it was told (`tale` in `Met`), so
  that neither comes within ten days of the other (`TALE_APART`): what one tells, the other asks.
- **It has the seat of the Pop the Lie** on Moon Day, Whensday and Saturn Day (`TALE_ON` in `days.ts`), the days with no post
  to sniff at and no lie of your own to tell; where the Pop the Lie is the week's or the day's own, a Troo or Lie's. What was there goes
  with it (`instead`), for somebody who hasn't flown long enough. The ones Oo hasn't told you yet come first.
- **To write one** (`tale` on its Big One in `deck.json`; the one for Christmas has none): `opens`, always true, 90 letters at most; four lines of 86 at
  most, two of them with a bit in brackets, `[the lie|what's so]`; and what Oo says, 44 at most, when it's doubted and so (`so`),
  and when it's caught (`caught`). The lie has to be false beyond arguing, sound no odder than the truth, and not be ruled out by any other
  line; and every other line has to be so to the letter, because somebody will call it. It also has to be something a person remembers, or
  half remembers: which animal, who did it, how it ended. A changed number or date is a coin flip, and nobody enjoys losing one. Its
  punch line and its story are its own.

**Twisted is a story put back together** (`twisted.ts`, `TwistedRound.tsx`; from somebody's eleventh flight on, `TWISTED_FROM`).
It's a puzzle, and a joke: "The tall fence at the 2026 spelling bee halftime show was made of trained dogs." You go by what sounds
right, and then by what the lock tells you.
- **It's a story you haven't heard** (`dailyFlight` in `flight.ts`): on Sun Day and Troosday the one the Fix the Fib whose seat it has
  would have told, while that's new; otherwise the new one that's farthest off in the days to come, so no other flight goes without its
  own. At first it was the other way around, a story you'd been told weeks ago, from the twenty-second flight on. Somebody in their
  fourth week opened every one at the first try, because they remembered it. Only when the new ones run out, after two months or so,
  is it the one you were told the longest ago of those that haven't come back this way. The line under the title says which:
  "It came out of a group chat." or "In a group chat since Dec 2."
- **A tap on each never opens it**, nor gets all three wrong (`twistFrom`): of the eight ways the wheels can come up, those two aren't dealt.
- **It starts as nonsense, and you know it**: all three wheels are wrong, and rose, the color of a lie. The first turn of each has what Oo
  says to that lie ("TRAINED DOGS? And not one of them barked."), and from then on the wheel goes back and forth between two
  things, both of them believable. The button counts down ("2 TO TURN") and becomes `LOCK IT IN` once all three are turned.
- **Both things can be read at once**: under a turned wheel is the other one it has, small ("or **Siri**"), and a tap on that turns the wheel
  too. Before, you had to turn a wheel to compare them, and the player who asked for this had turned some of them four times. It goes
  up into the wheel as the wheel turns, dims while Oo listens, and leaves once it's settled (`underOf`, `lineOf`, `thickOf`; `fibSize` counts
  the room it takes).
- **The rule is told before the first try, not after it**: "Every bit is wrong. Turn them all.", then, once one is turned, "ONE OR THE OTHER: One of
  the two is true. Tap to switch.", and once all are, that Oo will say how many are right.
- **Nothing Oo says gives another wheel away.** On Lie-day the rest of the sentence is there to be read, and its comebacks play with
  it ("FRIDA KAHLO. I was looking for Narnia." in front of a closet full of fur coats). On a lock the fur coats are what's to be
  found, so about a third of the bits have another line for it, the fifth thing in their brackets (`mum` on a `Part`; "I was hiding in there, too.").
- **Then you know how many, and not which**: a lamp for each that's right, always filled from the left. Every try stays written under
  the lock with its lamps, since working it out is the game, and holding it in your head isn't; the same one can't be locked in
  twice ("TRIED THAT"). Somebody who knows nothing can still open six
  of eight by thinking, and with one bit known it always can be opened.
- **It pays by the try**: 300, 200, 100 (`twistedPoints`). Out of tries, the wrong wheels turn violet and then round to what's so.
  **With all but one of them right on any of the three, the light flickers and holds** (`nearly`, `almost`): on any of them, since whoever works it
  out like a puzzle often gives up a right wheel to learn something, and ends on a worse one than they had. No points for it, and
  what's said is "SO CLOSE: You had two of them." The dull bit's "Nobody checks the map" is only for a lock that stayed shut.
- **On Troosday Oo can't swear to the dull lie**, as it does on the other days ("I'm still paying the fine."): it never lies there. "I'd swear to
  it. Not today, though." (`unsworn` in `lines.ts`).
- **It's another telling of a Troo or Lie**, kept as `emu-war%5`: the number says which of the two things each wheel shows first
  (`TWISTS`), so nothing gives it away. The sentence and two of the three lies are the ones of Your Turn to Lie and Pass the Lie
  (`bend`); on a dull bit, where there was only one lie, the third is there for this. A new story counts as met from then on: it's a star
  in My Sky, and one that wouldn't open got you, so it's back for a rematch. For one you knew, how you did says nothing about the story
  itself, which comes around as it would have; all that's kept is the day (`twisted` in `Met`), so that neither comes within ten days
  of the other.
- **It has the seat of the Fix the Fib** on Sun Day and Troosday and of the Ballpark on Thor's Day (`TWISTED_FOR` in `days.ts`), the
  days with no tale and no lie of your own to tell.
- **Nothing about it gives the truth away.** Two readers went by gut feeling alone. On the 176 wheels with an odd bit, the odder of the two things was
  the true one on 87; they picked right on 87 of those, and on 49 of the 88 dull ones, which opens 13 of 88 locks at the first try, about what a coin
  would.
- **A wheel's third thing** has to be false beyond arguing, fit the sentence, and be something a person could misremember. As the
  words on a wheel differ in width, all three wheels are as wide as the widest thing on them, so nothing gives itself away by a gap.

**Smells Fishy takes a sharp eye, not a good memory** (`fishy.ts`, `posts.json`, `FishyRound.tsx`, `PostPicture.tsx`).
"This February has FOUR of every day. Once in 823 years!", says Fun Fact Fairy, and you're to send it to 8 friends for
good luck. The board behind it says 28 ÷ 7 = 823. Knowing the story is no help: everything there is to know is on the
screen, which is what makes it a change from the rest. It's also what troonooz does with a screenshot, as a game.
- **Everything on it can be tapped** but the rumor itself (and what's plainly the rumor in the picture: `free`. It's what
  anybody taps first, so that costs nothing, and Oo says so: `star` in `lines.ts`), and Oo
  has a word on all of it, fishy or not. There's no clock. How many times it has been shared is at its foot, and each
  wrong tap sends that up: 1,508, 55,796, 2.1 million, everywhere.
- **The post is ours, the rumor isn't**, and the answer card says so. So that no post could be anybody's, every account has
  a "~" in its name and every link a hyphen in its ending (no app and no website allows those), a phone number starts with
  +00, and no real news outlet, company or person is ever the one posting.
- **It's another telling of a Troo or Lie**, one that's a lie and has no Fix the Fib (its key in `posts.json` is the claim's
  id). The story, its star in My Sky and what's kept about it are the claim's own; a flight keeps it as `second-moon#`, and a
  friend gets it as the Troo or Lie. It has the seat of a Troo or Lie on Troosday and Thor's Day
  (`FISHY_FOR` in `days.ts`), never the first stop's or that of a story of the week, and keeps what was there as `instead`, for
  somebody who hasn't landed two flights yet (`FISHY_FROM`, `known`). Posts you haven't had come first, and of
  stories you've never met, or not for weeks (`gives` in `flight.ts`). A post that gets away isn't a story that fooled
  you, and catching one doesn't settle it with a story that did (`withTold` in `progress.ts`).
- **VoiceOver plays it too**: whatever can be tapped is read out, and what's said of a thing in the picture gives nothing
  away ("a white bear", not "the same bear, now white"), but for a word on a sign, which is spelled out so that a wrong
  one can be heard (`aloud`).
- **What makes a good one**: three bits of different kinds, each with its reason on the post or in plain sense (a traffic
  light with red, yellow and green all on, a sign that says the opposite, a witness who saw a pigeon), and five or more that
  only look a little odd. Something odder than the clues that isn't one is unfair: make that the clue. So the tower in the post
  about Paris gives it away, because the emoji is Tokyo's.
  No kind of bit is always the fishy one, except a link: under a post like these it's always worth a second look. The
  tests hold the posts to that, and to nothing in a picture covering something else, on any size of iPhone.
- **What Oo says to a tap is a joke, not a ruling.** "Allowed", "fair question" and "nothing wrong with that" were most of
  what it had for the bits that are fine, until a comedy writer (an AI) counted. "Hearts are allowed" is now "Same, and I
  don't even have one." It doesn't read the bit back either, since the answer card prints the bit right before the line:
  under DO NOT TUOCH, "Good news: nobody tuoched it."

**The picture is the reveal** (`Reveal.tsx`, `Scene.tsx`). After every answer, two beats. First how it went
("BUSTED"), and the glass turns over with nothing on it but the story's own photo, filling the card: what was
said across its top, with its ✓ or ✕, and a one-line punch across its foot. A second and a half later the photo
draws back and the true story comes in under it, a sentence or two. That's the moment someone turns the phone
around and says "look at this," so the card has to make sense to the person it's turned to. Whatever else there
is waits behind one tap: the two troo ones, or how the trick works ("How it fools people ▾", or "How it got you ▾"); what's folded
out scrolls into view by itself. Pop a true one, and why it was true is right there, marked YOUR PICK (over the story
on the smallest iPhones, where it would sit out of sight under it). Under it all,
the page that settles it, and Stump a friend. A miss is told as a miss, kindly and with a joke, and never looks
like a win. What's stamped and said comes around in turn, and
goes on from there the next day (`said` in what's kept), so nothing repeats for a while (`lines.ts`).

**Nothing talks over the joke.** Under the stamp there's only what happened, in plain words, where there's anything to say: "First
try.", "By 33 years.", "1 of 3 right, in the end." Most stops used to have a remark of their own there, another each time ("Straight
to spam.", "The universe gets bored."). With the stamp above it and Oo's bubble beside it, the punch line came fourth. "They'd fit any
story, so they fit none," said a newcomer who had laughed at nearly every punch line: "Cut the remark. Let the joke land first."

**What's asked is set in lines about as long as each other** (`Even.tsx`; `evenWidth` in `layout.ts`): left alone, more than two claims in five
had a line much shorter than the others, such as a lone "“LOUVRE.”" under a full one. It's given only as much width as it takes for no more lines
than it had, by letters a little wider than the iPhone's, and never less than its longest word. A joke's line breaks where a sentence ends (`inTwo`), and
"Mr. Peanut", "$2 million", and "July 4" stay in one piece (`unstranded`, `titled`).

**The real picture** comes up close with a tap, and is in the opened story later too (`RealPicture.tsx`). Your
troonooz server reads it from the page that settles the story: the picture that page names for itself, at no
cost and with no Claude (`src/server/troolies-pictures.ts`, `GET /api/troolies/picture`, kept in
`data/troolies-pictures.json`). Logos, icons, stand-ins and the one share card some sites put on every page
("og-image.png") don't count as photos, and neither does anything small. Reading them has been tried on the few
real pages the building session could reach (nodejs.org, pypi.org, ubuntu.com), not yet on the stories' own; a
site that turns robots away gives none.

**With no photo, the game draws the scene itself**, and lets it tell the joke: the story's emoji, big, floating in
a glow among stars (gold when you got it, violet when it got you), with two or three more popping
out from behind it that show how it really went. The bear gets a helmet and a medal, the banana a strip of tape and
somebody's grin (`props` on every story in `deck.json`; `PROPS` in `Scene.tsx`). They give the answer away, so
nothing shows them before it.

**The gold star.** You carry one star a flight (two on Saturn), for the Troo or Lie you're surest of: put
it on before you answer. Right pays 1,000 more, and a little on top for every one you hold it past (1,100, then
1,200); wrong burns it. (It used to grow from 400 to 1,500, so everybody always held it for the last one. Now it
belongs on the claim you're surest of, wherever that comes.) The last claim of the flight
says it's the last chance to use it (`star` in `SCORE`, `canStar`, `lastStar`).

**"You sure?"** On about one flight in three, from your seventh on, Oo stops your answer just short of the
portal, throws it back to you, and asks (`sureAt`, `willAsk` and `SURE` in `game.ts`, `Sure` in `Whisper.tsx`). Same answer, or
switch? **It asks whether you're right or not**, looking you straight in the eye, so being asked tells you nothing: all
it can do is make you doubt what you know. That's the oldest trick there is, and here you feel it work. Four ways it can
go, each with its own stamp and its own word from Oo (`swayed` in `lines.ts`): stuck to it and right (DIDN'T BLINK:
"Fine. You knew."), stuck to it and wrong ("You said TROO. Twice."), switched and saved (NICE SAVE), or talked out of a
right answer (YOU FOLDED: "You had it the first time." "I'd have asked either way."). It pays the same as any other answer.
The day decides where: at a Troo or Lie it picks, never the first, or wherever your gold star goes ("Star and all?"; the
star stays on, whichever you say). Not on Lie-day, nor on a rematch, nor where Oo has just told you the answer. The star
can go on after it has asked, too. Leaving doesn't get you out of it: the first answer is kept (`locked`, `SAID`), and it's
still asking when you're back. A second week-long critic had got 70 of 70 right and asked for "a flight that can beat me";
this is for them. (It came on three flights out of five at first, always to the star, always in the same words, and it
said the very first time that it would have asked either way. A test player felt "real doubt, half a second" that once, and
never again. So it's rare now, it has five ways to say it, and only somebody it has talked out of a right answer is told.)

**Ask Oo.** Once a flight, on a Troo or Lie, you can ask: "Hmm… Let me think." Then: "Psst. It's troo. Would I
lie to you?" Now and then it would, and then its eyes dart to the portal that's right. An answer that Oo
gave you pays half; a bluff you saw through pays in full (`tipsFor`, `SCORE.asked`, `Whisper.tsx`), but not on Lie-day, when it only bluffs, and says so. It's never
said unasked: when Oo still whispered by itself, watching its eyes answered 6 of one test player's 14 Troo or
Lies for them. A claim you've asked about can't carry the star. On the very first flight, Oo only answers from the
third claim on, and it's always a bluff: that's how you get to know Oo. On Troosday its offer says "Can't lie. Ask me.", since by the stop where it counts, the
day's rule was three stops ago. What it swears by ("Cross my goggles.",
"99% sure. Ish.") and what it says once it's caught are another line each time (`oath`, `called`, `bluffed` in
`lines.ts`), and never tell which it is. In the game only: nothing Oo says here is what a review says.

**Stump a friend.** Every true story can be sent as a question, without its answer; tapped again, once
they've guessed, it sends the answer (`Stump.tsx`, `askText` and `answerText` in `share.ts`). What's
shared from a landing is read in one glance, and carries a question too, the one that fooled you, never its
answer (`flightText`, `dareOf`):

```
Troolies, Dec 25: 6 of 8
🟡🟡🟣🟣🟡🟡🟡🟡

This one fooled me. Troo or lie?
“A coyote in Arizona pressed a crosswalk button 147 times to cross the road safely.”
Take a guess. No looking it up!
```

A Big One goes out as its best question, with what there is to choose from (`dare` on it in the deck). And a true story
you bent on Lie-day goes out bent, once Oo has bought it: "🤥 I changed one bit of a true story. Which one?" (`asYours`).

**Rematches.** A Troo or Lie that has fooled you every time so far comes back: on a day's flight, from your fifth on
and at least three days later, in the place of any but the last (`withRematch`, one a flight), and as the first Troo or
Lie of a Free Flight. **Nothing says so until you've answered**, and about half of them are told the other way around, so
it's the story you have to remember, not which button it was. Beating it is stamped REVENGE ("It got you on Dec 28."), and
losing again AGAIN?! (`isRematch`). It used to be marked REMATCH from the start, "This one got you on Dec 28.", with no
star and no asking Oo: four free wins, a test player said, since there were only two answers to begin with. Now your star
can go on it, too: that's what having learned it is worth. Someone who gets most of them right hardly ever sees one;
someone who's fooled a lot has one on most days, and gets to settle it.

**The landing.** Oo lands with you (`Pilot.tsx`): two bows for a perfect flight, crooked and smoking after a
crash. One dry line says how it went, true of that very flight: the one that got away, the star that burned, Oo's
lie you bought, what you did with that day's rule ("Oo couldn't lie all day, and you never asked."), or how many
lights were left (`landings.ts`: about 175, taking turns, so none is back within days). A small arrow nods over tomorrow's card until the page has been scrolled (`MoreBelow`), since the list of stories starts half hidden under it. Then your score, and that it's your best yet, or how close it came, but only when it was close: nobody
wants to hear by how much they missed. A day's flight is measured against your best on the same planet (`bestOn` in
`week.ts`), and from your second week on the title screen says what there is to beat ("Troosday best: 4,450. Beat
it."). A perfect flight can hardly be beaten, so then it says "Again?", and from three perfect flights in a row on it counts
them, there and on the landing: "4 perfect in a row. No pressure." (`atStake`). It's what somebody who never misses has to
lose; once it's over, nothing is said. Then every story you flew past, the ones that fooled you marked, and tomorrow's planet
with its Big One by name (`Coming.tsx`; the title screen says how long until it's there, too). After the day's flight the way on is home: the title
screen then shows tomorrow in FLY's place, so the day's flight is something to come back for, and Free
Flight and Rush are beside it for anyone who wants more now.

## Every day has its planet

The days of the week are named after the Sun, the Moon and five planets, so each day's flight goes to
its own, with its own colors, its own route (which stops, in which order: `ROUTES`), and one thing that's
different there. It changes what you know or what you carry, never what an answer pays. (A Free Flight into
open space shuffles its stops, always with a Troo or Lie first and a Big One last: `anyRoute`; one back to a planet
takes that planet's route.)

| Day | Its name here | What's different |
| --- | --- | --- |
| Sunday | SUN DAY | Ask Oo on every Troo or Lie; of every two answers one is a bluff. Watch its eyes. |
| Monday | MOON DAY | It starts in the dark. The first right answer lights a sphere, the next light takes two in a row and the last one three, and the sky brightens a little with every right answer on the way. |
| Tuesday (Mars) | TROOSDAY | Oo can't tell a lie: ask it once, and it's true. |
| Wednesday (Mercury) | WHENSDAY | Two Time Warps. |
| Thursday (Jupiter) | THOR'S DAY | Lightning strikes twice: two Big Ones. |
| Friday (Venus) | LIE-DAY | Oo only lies today, so asking it is a trick question. Before The Big One, it's your turn to. |
| Saturday (Saturn) | SATURN DAY | Two gold stars. |

The title screen floats at the day's planet, which has a moon for each of its stops. As you fly, each moon
becomes the picture of the story you found there, glowing gold or violet by how it went (`faces` in
`Planet.tsx`), so by the end the day's stories circle the planet you got them from.

**A day's twist reaches every stop, not just one.** Oo talks on the days that are about it (`voiceOf` in `lines.ts`,
`OoVoice` in `Oo.tsx`): on Lie-day it has something untrue to say after each answer ("I'm a duck, by the way."), on
Troosday something true ("I'm mostly two circles."), and in the dark on Moon Day something nervous ("Is that your
elbow?"). And Moon Day's dark is one lamp for
every kind of stop (`Lamp` in `Night.tsx`, `gloom` in `round.ts`): with no sphere lit there's only the glow of Oo's
headlights, with one the stop is dim, with two nearly day. (Every right answer used to light one, and for anybody good the
dark was over after three stops: `relightAfter` in `game.ts`.)

It's said under FLY and as the flight starts. A Free Flight goes back to a planet you've flown on its day,
or out into open space (`freePlanet`). The names, routes and what's said of each day are in `days.ts`; what a day
changes is a few short functions in `game.ts` (`starsOn`, `relightAfter`, `startRun`, `tipsFor`).
Flying on all seven days earns Oo a ring like Saturn's.

**A few days of the year have something of their own** (`special.ts`), and nothing says so beforehand: fireworks
behind the title screen and the landing on New Year's Eve, New Year's Day and July 4 (`Fireworks.tsx`; not with Reduce
Motion); a hat for the holidays and one for New Year's (`inItsDays` in `looks.ts`); and on April 1 the day's flight
first lands in a crash with nothing right, "0 of 8 right. Nobody has ever done that before.", and owns up after three
seconds or a tap (`AprilFools.tsx`), unless it really did crash. The joke under the title and the line at the landing
have a few of those days too (`DAY_LINES`, `DAY_LANDINGS`: February 2 is "Haven't we landed this one before?").

**Thirteen days a year have a story of their own** (`calendar.ts`): Punxsutawney Phil's on Groundhog Day, the first Super
Bowl on Super Bowl Sunday, how London woke up without alarm clocks on the day the clocks change, the BBC's spaghetti trees on April 1,
the rabbits on the trampoline at Easter, the lines nobody says in "Star Wars" on May 4, who really signed on July 4, the lost Moon
tapes on July 20, cat pictures from the 1870s on Cat Day, the Martians on October 30, a man who photographed ghosts on
Halloween, the White House raccoon on Thanksgiving, and the day after it, how Black Friday got its name. Its card
says which day it is, where the week's news says THIS WEEK; a Big One says it on the title screen too ("Tonight: The night Martians
landed"). It opens the day's Troo or Lies, or is its Pop the Lie or its last Big One; the week's news doesn't push it out, and nothing
stands in for it. It waits for its day: the daily flights and their rematches don't use it up in the 24 days before (`waits`,
`withRematch` in `flight.ts`), and Free Flights, Rush and the rounds with somebody else leave it alone for the last two weeks
(`comingUp`), since a story had less than two weeks before its day isn't told on it. By its day you've often met it, so
it's told the other way around, or it's the Big One's second round. A day with two stories has the
one you haven't had. To add a day, add a line to `DAYS`: a story that's really about that day, by a name people know it by.
No days of any religion's or party's own story, and none that needs explaining (Easter is about rabbits).

**The title's jokes and Oo's lines take turns**, and whose turn it is is kept, also as the game or the app goes out of sight
(`keepTurns` in `store.ts`). It was only kept with the next answer, so the last joke of a day came back the next morning: one player
had the same one four days running. **The joke under the title knows your real reviews** (`realLine` in `taglines.ts`): the second time you come to the title screen
in a day, it may say "You caught 3 real lies this week.": how many of your own reviews of the last seven days troonooz
found untrustworthy, from the list HQ last had on the phone. With three or more reviews and not one lie, "5 reviews, no lies. Suspicious." It says how many and never what they were about, and nothing when there's nothing to say.

## Your week

A week runs from Sun Day to Saturn Day, and once it's over Oo tells you what kind of flier you were (`week.ts`,
`Week.tsx`). Its seven planets light up one by one with your scores. Then you say it yourself first: three kinds
of flier in their costumes, "ONE OF THESE WAS YOU. Two are lies. Tap yourself." (`WhichOne.tsx`). Oo shoots the two
lies one after the other, yours last if it was one, and whoever is left steps forward ("YOU KNOW YOURSELF", or
"THAT WAS SOMEBODY ELSE"). Then the name drops in gold, with Oo dressed for it, and Oo says why:

- THE TIME TRAVELER: "6 of 6 Time Warps right. So who wins the next World Series?"
- THE BELIEVER: "You said troo 22 times out of 30. Lies love you."
- Oo'S BEST FRIEND: "I bluffed, and you believed me 4 times. I feel awful. Mostly."

Under it: how many you got right, the kind of lie that got you most, and one story to tell at dinner. SHARE sends the name, the reason and
"What would you be?".

- **It goes by nothing but what you did.** A small tally is kept as each flight lands (`withFlight`). Each of the 26
  kinds has a rule for when it's so (`how`), and what Oo says has the numbers it goes by (`says`); a test holds every
  line to them. What stood out the most wins, but something you've been lately has to stand out more to be
  told again (`AGAIN`): forty made-up players over eight weeks never heard the same thing twice running.
- **The two lies are lies**, by the same numbers (`lineUp`): kinds you plainly weren't that week, only of things that
  came up in it (nobody who never saw a lock takes themselves for the Locksmith), dressed unlike you and each other, and one of
  them your opposite when you have one: the Believer is up against the Doubter. Fewer than two such lies, and
  it's told right away, after "THIS WEEK, YOU WERE…". There's nothing to win: a player who gave this page a 6 called
  it "a smile and ten seconds", and it's there to make them a part of it.
- **It comes once.** On Saturday, when the day's flight has landed, the way on is YOUR WEEK in place of FLY HOME; in the
  week after, it's a gold pill under the title, and the card in Settings says it's in. Leave before you've picked, and it waits for you. A tap hurries it along. From the
  second time on, everybody you've been so far stands under it in a row, like an old class photo, each in its costume and the newest in gold: "4 of
  26 kinds so far" (`Selves.tsx`).
- **What got you most, you can get even with**: "Stretched stories got you twice.", and GET EVEN is a hunt (below)
  that goes on until you've caught as many as got you: "1 back. 1 to go!", and in the end "You and stretched stories
  are even." (`evenText`). Leave it when you like: what you caught has counted. A look earned on the way is a
  surprise. Nothing depends on it, and it isn't kept once you fly home.
- **Nobody is scolded.** A day you didn't fly is only a dark spot, "better than last week" is said and worse isn't, and a
  week with fewer than three days or twelve stops flown (`ENOUGH`) isn't told at all, or mentioned.

A new kind of flier is one line in `FLIERS`: what it's called, what Oo wears, when it's so, and what Oo says.

## Beside the daily flight

**No story comes back the day it was told**, in any of these: not the story, not the one a year or a number of it is from, and not another
about the same thing (`toldOn`, `ALIKE` in `flight.ts`), whether it was told on a flight or by somebody at a table. Where there's nothing else
left, those go last. And a flight to a subject leaves alone a Big One that Oo retold by the fire this week (`byTheFire`).

- **Free Flight**: as many as you like, stories you haven't seen first, then ones you missed. It asks
  **Where to?** first (`Where.tsx`): ten bubbles, one for each subject, with how many of its stories are new
  to you (`untoldOf`), or ANYWHERE, or on with one left partway. "More to come" means the only new ones left are
  waiting for a day's flight or their time of year; a bubble turns gold once it's all found. On a very first
  visit it just flies.
- **Payback** (`payback` in `flight.ts`): once four stories have fooled you and never been put right, there's an eleventh bubble at
  Where to?, a boxing glove: "6 got you" (never more than "20+": there'd be no end in sight). It flies back to
  up to seven of them, the oldest first, a kind of stop that got you between every two Troo or Lies, and ends on a Big One that got away, or
  on an old one's other round. The Troo or Lies are told either way around, so remembering the button is no use: it's the
  story you have to have kept, and trying to remember is what makes it stick. "It got you on Jan 4", says each card, "WE'RE EVEN". It
  leaves alone what the coming week's flights have, and it lands on lines of its own ("Debts paid. The lies would like to be friends.").
- **Rush**: a minute on the clock, swipe left for a lie and right for troo; three misses end it. The clock
  stands still while a story's punch line shows, big. It deals mostly stories you've met, the ones that
  fooled you first, and one new one in four (`rushClaims`), so it's about how much of it stuck, and doesn't
  use up the flights' stories. **Nothing you heard only days ago is in it**: a story that fooled you is due three days after you last heard it, one you got right after five (`RUSH_RESTED`), and until enough of them
  are, the rest are new. ("The jokes were new, but there was nothing left to guess," said a player whose second Rush was half yesterday's. Measured since: none of the second day's
  cards were heard the day before, where it had been half of them.) The one the time runs out on is told all the same, and counts as heard (`rushLate`). **An old story comes with
  another joke**: the one you haven't heard for longest (it comes turned around where that telling has a punch line of its own), and one that has only what you've
  heard in the last two weeks waits behind the rest, unless it's one that fooled you. ("Old story, new joke: great. Same joke: no.") **And a Pop the
  Lie you've popped has three cards in it**, one for each thing it says, each with a picture and a joke of its own (`icon` and `quip` in
  `deck.json`, `asSaid` in `deck.ts`): "Some Navy submarines aim their periscopes with Xbox controllers." TROO: "Mom was wrong. It was job
  training." That's 156 more, in stories you know already. A Rush has one of each, the three taking turns (`saidNext` in `flight.ts`), and how the
  stop itself went stays as it was, for its comeback, its rematch and its star: all that's kept is how many were told, and when (`said` in `Met`). A tap still
  meant for the countdown, or for the claim the time ran out on, isn't an answer, and the end screen's buttons wait a
  moment: they come up right under a swiping thumb. **About half of the ones you've met come back flipped** (see the stories,
  below), and where that's what got you, it says so (`turnedAround` in `lines.ts`): "You know this one. Oo turned it around!" **Go past your best
  with the clock still running and the score turns gold** ("NEW BEST!", `passes` in `game.ts`), and stays gold: from there every right one is a new best. (It used to have a line for getting it
  right, too, "Upside down, and you knew it.", which nobody understood.) It starts again at once, and its end shows the best of what you
  just learned.
- **My Sky**: every true story you've uncovered is a star in a globe you can spin, each subject a
  constellation with a glowing cloud of its own color, brighter the more of it you've found. **Its stars draw a
  picture**, line by line as you find them: a camera for photos, a rocket for space, a shark for nature, a robot for
  AI (`figures.ts`, `Drawing.tsx`; ten of them, the outline first and then what's inside, turning to gold once the
  whole subject is uncovered). When a flight begins one, gets it a quarter further or finishes it, the landing draws the new part
  as you watch and says how it's coming along ("So far, just a fin. Stay calm."); a tap opens My Sky on it. **Each picture has a
  stunt** (`stunts.ts`, `Stunt.tsx`): tap its name and the shark swims off and comes back with a CHOMP!, the rocket loops the loop, a coin
  drops in the pig (CLINK!), the pizza is tossed and the old temple gets down on its knees and up again (MY KNEES!). It does it as My Sky opens on it, too, and
  small, without a word, on the landing that drew a part of it. A story
  you knew
  is a gold star and one that got you a violet one, as everywhere in the game; it opens on the last one you
  found, which sparkles. Tap a star to read it again or share it. **Tap a constellation's name to fly there**: a
  flight all about that subject, as far as there are stories (`steered`), and never only lies: Pictures has little
  else, so there about half are told the other way around (`evened`). A star still hidden says which
  of this week's flights it's on, or **Fly to find it** takes you to its corner (`fliesOn`, `flyThere`). A
  free flight left partway is given up for it, and what it had earned counts. **A Big One you cracked is a planet
  there**, the planet of the day you cracked it on (its card says which), and one still hidden has a faint
  ring. The first one ever cracked says so on its story. **See the list** has the same stories to read down, under
  ten headings; once there are more than a screenful, they start folded, and a tap opens one.
- **Things drift by on the title screen** (`strays.ts`, `Strays.tsx`), one at a time, slowly, behind the day's planet, from your second
  visit on: a story you've heard, as its emoji. Tap it and it pops, and its punch line stands under the title for a few seconds, with a "›"
  that opens My Sky on its star. Hearing how one ended is how it sticks, and wondering which one that was is half the fun. Every
  other one is a story that fooled you, and every third is lost property ("So that's where they go.", says a sock). Nothing from today's
  flight, nor from the coming week's: that would give an ending away. None with Reduce Motion.
- **Hunt one**: from Oo's Looks and the landing, for a look that takes one more of some kind of lie, and from Your
  week, to get even. A line-up (`hunt.ts`, `Hunt.tsx`): three things people say, one of them the kind you're after ("Find the AI fake."),
  and the other two true. A true story that could be taken for that kind (one *about* an AI fake, say) is never one
  of the two (`tooClose`). One tap, its story, and HUNT AGAIN until the look is earned, how far you've got at
  the top the whole way. (It used to be a whole flight with one such lie hidden somewhere along it, and never
  said when it had gone by: a player called that the game's worst moment.)

## Lie to the Table

For a room full of people and one phone (`table.ts`, `Table.tsx`): two to eight of you, from **Play Together**, the
wide button at the foot of the title screen (`Together.tsx`), there once you've flown a flight.

1. **Everybody picks a hat**, one of Oo's looks: you're the Pirate, the Clown, or on Christmas Eve, the Elf.
   No names to type. Then DEAL, or the link over it, **Or only lies about ourselves**: the whole game
   without a script (step 7), which is what one table would have picked for a third game.
2. **The phone goes to the Pirate**, and a card for their eyes only says which of the three things is the
   lie, and what Oo dares them to do as they read: "Nod wisely after each one.", "Whisper one. Don't say
   why.", or, now and then, the best of them: "Don't read the lie. Make up your own!" Not that one? A tap
   brings another. (Between two of you it's never the best of them: the other one taps the three as they're
   printed, and the one nobody read out would be the lie.)
3. **All three are read out loud**, off three cards big enough to be seen across a table. Three, two, one,
   fingers up: everybody shows the number they don't believe. From the second turn on there may be no lie
   at all, and then it's a fist. (Two of you don't count: the other one taps the card.)
4. **Oo burns the lie.** Its beams go along the three cards, back, and burn one down to ashes; or all three
   light up green, one by one.
5. **Who got fooled?** Everybody who didn't say 2: tap their hats, with the fingers still in the air, or it's
   nobody, or everybody. The points land where they go as you tap: a point for whoever had the phone for each
   one they fooled, a point on every hat they didn't, and one for the dare if the table says they did it
   (`scores`).
6. **The true story**, short enough to read out loud, with the other two under it, and a tap on
   either tells that one in full ("How does a marathon take 54 years?"). The count can still be put right.
   The phone goes on, with everybody's points on the screen.
7. **The last lap has no script**: three things about yourself ("The worst thing you ever ate"; three others,
   if you'd rather), one of them made up, for double. Everybody's points go out of sight before it, and only
   whoever has the phone is told where they stand ("Fool everybody, and the lead is yours."). Or straight on
   to the crown.

Then everybody's place is told from the last one up, and the crown comes down on whoever has the most points
(the better liar, if it's a tie); the biggest liar and the most trusting get a mention. Everybody reads once
and then has the last lap; with two of you that's once and twice (`lapsFor`). Play Again starts with somebody
else, and what a table has heard doesn't come back while there's anything it hasn't.

The stories are the deck's own Troo or Lies, so nothing had to be written for it: three on one subject,
never the ones waiting on a flight, and the ones nobody has met first (`dealTable`). **The lie isn't the most
normal-sounding of the three any more often than chance has it**: the first players found out that it was
nearly always the boring one, and then they never missed. So two readers who didn't know the answers judged
how likely each of the 201 sounds (`sounds` in the deck, 0 to 100) and how much a mixed table would enjoy it
(`fun`, 1 to 5), and the deal goes by that: the lie is as often the likeliest of the three as the least likely
and the one between, and the first turn is one of the silliest.

What the table was told is in My Sky afterward, neither right nor wrong, and none of it changes your points or
your streak. A table left with the ✕ goes on where it was (until the app is closed); left after the lie has
burned, it goes on with the count, so nobody gets three things everybody knows. The iPhone's screen stays on
while it's open.

## Pass the Lie

For exactly two people and one phone (`pass.ts`, `PassTheLie.tsx`), also from Play Together: what you do to Oo on Lie-day, done to
the person next to you.

1. **Two hats.** Tap a face for another one, ⇄ to trade places. Whoever is on the left lies first.
2. **You get a true story in one sentence**, with three bits of it on tiles, while the other one looks away and hums something
   (`AWAY`: something else to do each turn). A tap turns a bit into a lie. The first is one of Oo's jokes ("BOLD MOVE": "Two
   tortoises flew around the *block* in 1968"), a second tap has one somebody might believe ("SNEAKY": "around the *Moon twice*"), and a
   third puts the truth back; the bit nobody checks, a place or a date, has only the plain kind. A tile stays where it is whatever's on
   it (`heldStill`), or the second tap would miss. Or you **write your own**, or **leave it all true** and just look guilty: a pill for
   each is right under the sentence, always. Over it stands what to do with your face: "Now look worried about another bit." (`COACH`)
3. **The phone goes over.** The other one reads it, asks whatever they like, tries what Oo suggests ("Ask the Pirate to point at
   the lie.", `GRILLS`), taps the bit they don't believe, and burns it; or says "It's all true", and "I BELIEVE YOU". One try.
4. The truth drops into its place, and the answer card has the whole story, and under it **the jokes that weren't told**, with what Oo
   makes of them ("What the Elf could've said: SUSHI? After 3,700 years? I'll bet."; `unsaid`): only the liar ever saw them, and
   they're too good for one person. (On a small iPhone they're folded away under "Lies not told".) Whoever holds the phone is the next liar.

Everything the two of them are told to do is dealt with the sentences (`LINES`): never the same one twice in a game, and none of
them in the next one while there are others left.

Three laps, on which everybody lies once; on the last of them Oo has no lies left: it's your own words or none. **Getting away with
it is 2 points, catching it is 1**, with the running score at the top of each answer card, and the start page has all the rules there are.

**Then there's always one last lie, and it can steal the crown** (`lastLiar`): "Get this one by, and the crown's yours." It goes to
whoever is behind (dead even, to whoever Oo's coin comes up for), and it isn't for points: get it by the other one and you've won,
don't, and they have. So there's something to win until the end, and it never ends in a tie. What's fair about it is that **the further
ahead somebody is, the more tries they have to catch it**: two with one lie's lead, three with any more (`triesOf`). Of made-up games
between two people as good as each other, about one in four is stolen. Then the crown, with how it was won ("STOLEN WITH ONE LAST LIE",
"SAW THROUGH THE LAST LIE": `kingFor`).

Under the crown, in frames, hangs **every lie that fooled somebody**, Oo's too, and every one in somebody's own words, caught or not
(`framed`): THE WINNING LIE, if there's one, then the HALL OF SHAME, "IT WAS TRUE!" for a true story that got burned, and "NICE TRY".
**Next: 2 of 5** has the ones behind it, and **Stump a friend** sends the one that's up to somebody who wasn't there.

**Nothing but your face may give a lie away.** One you type is put the way the sentence needs it (`neat`: its capital, its quotes and
period, "an" before "octopus" and before "FBI agent", and no second "a" in "his a hat"); it's no longer than fits the tile on the smallest
iPhone (`LONGEST`, `WIDEST`); and the glass the finder looks at is as tall as what was told, not as what's so. What's true already isn't
taken for a lie (`isTrue`), also when it's only spelled another way ("Haagen Dazs", "10" for "ten") or called something else ("bus" for "shuttle
bus": the bend's `same`, a list for each of its bits).

There are 88 sentences, enough for a dozen games: the 43 of Fix the Fib and Your Turn to Lie, and 45 written for this round.
None you've heard at a table lately is dealt, and none a flight has coming up (`dealPass`). What was told is in My Sky afterward, neither right nor wrong; your points and your streak stay as they are. Left with
the ✕, it goes on where it was, from behind a cover, so nobody sees the other one's lie.

## Face-Off

For exactly two people (`faceoff.ts`, `FaceOff.tsx`), also from Play Together: the phone lies flat between you, each of
you has half of it the right way up, and both halves have the same claim. **The first hand down says it for both of you.**
Right, and the light is yours; wrong, and it goes across the net. First to five.

- **There's time to read before anybody can slap**: LIE and TROO are dark and asleep at first, for as long as the claim
  takes to read (`readingTime`), fill up with a line of light, and wake all at once, bright, with a jolt you see, hear and
  feel. Too soon, and that side's stay asleep a second longer ("TOO SOON").
- **Oo is the referee**, in a cap, lying on its side in the middle with an eye on each of you, and spins around to whoever
  slapped, a little longer when it could settle the game. If nobody dares, it says "Well?" after 8 seconds, and gives the
  answer after 15, for nobody's light (`TIMES`).
- Each side is told in its own words (`saysTo`): "GOT IT!" here and "TOO SLOW" there, "OOPS" here and "HOW KIND" there, with
  the reason under it, so nobody has to work out whose light it is and why (`whyTo`): "You said LIE. Your light." here,
  "They said LIE first." there, or, when the other hand came down a moment later, by how much: "0.19 seconds late". The
  light flies over and keeps a white ring until the next claim.
- Then what it was, with the story's punch line, on both halves. It goes on by itself after long enough to read it out
  loud, or once both of you have touched it.
- Before a light that could settle it there's a breath: "ONE MORE LIGHT" on one half, "STOP THEM" on the other, or
  "NEXT ONE WINS" on both. Whoever loses starts the next one a light up, which is what REVENGE is for.
- At the end the winner's half lights up in their color, with a crown, and the other goes dark.
- DONE leads to the score ("BLUE WINS, 5 TO 2") and the stories you slapped at, to be read together, each with the light it
  gave away in the color of whoever got it. They're in My Sky afterward, like the table's, and it changes nobody's points or
  streak. A story that once got you still got you on that day, however often it's told to you since (`answeredOn`).

It deals the deck's own Troo or Lies, those short enough to be read upside down across a table and fun enough to laugh at
(`dealFaceOff`), never one that's waiting on a flight; those you've met are told the other way around every other time, or
whoever owns the phone would always win. Left with the ✕, it goes on where it was, until the app is closed. Two hands can
come down at once, which iOS only tells apart by touches, not by taps: so the pads listen for the touch itself (`onHand`),
and it's the one thing here most worth trying on a real iPhone.

## Scoring

- Troo or Lie: 100. Chicken or Egg: 100. Pop the Lie: 200. Fix the Fib and Your Turn to Lie: 200, or 100 on the second try. Smells
  Fishy: 200, less 50 for each wrong tap. Tall Tale: 100 for each lie as it's caught, and
  100 more at the end, or 200 when there was none; 50 less with one true line called a lie. Time Warp: up to
  300 by closeness and 500 for the exact year, half on the second shot. Twisted: 300, 200, or 100, by the try. Ballpark: up to 300 by closeness and 500 on the nose (within a tenth), half
  on the second shot. The Big One: 150 a question, plus the bomb: 1,200 for all three (the last question then pays nothing of its own), 600 thrown before the last one, or
  300 on the last chance.
- An answer Oo gave you pays half. A streak multiplies: ×2 from two in a row, up to ×5; the star's points and the
  bomb's aren't multiplied. Each sphere still lit at the end adds 500.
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
- **Each has a little act** (`antics.ts`; `Poke.tsx` plays it): poke Oo and it honks its clown nose, takes off under its
  propeller hat, does a barrel roll in its pilot's cap or goes once around its own rings, with two lines to say by turns
  ("Liftoff!", "Please remain seated."). It does it by itself, without a word, as you put one on, as one is won on an answer
  card, and one after the other on the landing. (The page was the dullest of all to someone in their third week: 5 out of 10.)
- **To add one**: its line in `looks.ts` (what it takes, and how far it reaches above Oo, so there's room
  for it on every screen), its drawing in `Wear.tsx`, made of plain rounded shapes, and its act in `antics.ts`. What was
  already done counts the day it's added.

## The stories

460 come with the app, in `mobile/src/lib/troolies/deck.json`, so the game works offline, at once, and
at no cost: 201 claims (106 troo, 95 lies; 43 of them also a Fix the Fib and a Your Turn to Lie, 45 others also a sentence for Pass the Lie, 32 others also a Smells Fishy), 52 trios, 80 warps (40 of them made of a year one of the others tells), 48 guesses (Ballpark),
31 big ones (30 of them also a Tall Tale), and 48 pairs (Chicken or Egg) made of years the others tell too. About a third of them are about things that
went around in 2024, 2025 and 2026.

**How long they last.** From the third week on, a week of daily flights uses 19 claims, 2 posts, 3 fibs (one of them yours to bend), 3 Twisteds, 4 trios, 5
warps, 3 guesses, 5 pairs, 3 tales and 8 big ones, so the first big ones come around again after not quite four weeks (for their second
round, so their questions last twice as long), claims and trios after seven, pairs and fibs after ten, and warps, guesses and posts after
fourteen or more. For somebody who flies every day, one stop in five has been told before in week five, half of them in week eight, and three
in four in week ten. Free Flights and Rush use them up sooner. More big ones are what would make it last longest.

**A story that comes back has another punch line** (`back`, on every one but the Big Ones, which have a second round, and Pop the Lie; `toldAgain` in `deck.ts`, `punched` in `flight.ts`): "SPF Hippo. No bottle
needed." the first time, "Don't lend a hippo your towel." the second. Whichever way it's told, on a day's flight, in a Rush, or as a
Fix the Fib, a post, or a Twisted; and on the dials and the pairs, which come back soonest in a Payback. So a rematch is one more joke, and not the one you know. Each is made only of what its story says, 48 letters
at most, and different from every other in the deck; a Troo or Lie's has to follow the story told either way around. **From then on it's always the joke you haven't
heard for longest**: the day you last heard each is kept (`jokes` on `Met`, `jokeOf` in `deck.ts`), wherever that was, at the table or beside a lie in the hunt too, and
118 of the 201 have a third, for when they're told the other way around. A Pop the Lie comes back with the joke its lie has as a card in a Rush. So somebody who flies and plays a Rush of 25 every single day hears
one again within two weeks about once a month. (It used to count tellings, and by the fourth week that was eleven a day.)

**Nothing comes back too soon.** From the second time through on, each eighth of a list is shuffled on its own
(`PARTS` in `flight.ts`), so a story waits until seven eighths of the others have had their turn; and a story you
had lately somewhere else (a Rush, a free flight, the table) gives its place to a new one, or, once there are none,
to the one you haven't had for longest (`RESTED`). In months of pretend play nothing returned within three weeks;
before this, it could be the very next day. On Free Flights a story that got you is left alone for a week before it
comes for you again (`SORE`), but for the day's rematch. Two friends begin on the same flights, and share most of them for the first
month (six stops in seven, when each misses a day in ten); by the third it's about half, since what each has had, and got wrong, moves the rest
around. Two who never miss a day share two in three then. Twisteds and posts are shared the least.

**Every Troo or Lie can be told the other way around** (`flip` in `deck.json`: the same story, the opposite
answer, in 82 letters at most). "Australia once sent soldiers to fight emus, and the soldiers won" is also
"Australia sent soldiers to fight emus, and the emus won". Without it, a story you've met is only a button
you remember; with it, you have to know the story. Stories that come back are told flipped about half of the
time in Rush and on Free Flights (`retold`), and the days' own on every other time through the deck, the same
for everyone. Never a new one, or one at the table, and nothing says so until it's answered: then
it says Oo flipped it, and that's the joke. The answer card has what was asked across the top of its picture, with
a ✓ or a ✕, over the flip's own punch line (`punch`, where the story's wouldn't follow) and the one story, so the
story has to read well after either telling. The flips were checked twice: with the true story beside them, and blind. Of 201, the blind check agreed
with 198 and couldn't tell on 3. About 110 were then reworded, because they could be argued or gave themselves
away, and 79 of those were checked blind again: two came back the other way and were reworded once more, and that
last wording, like fifteen small fixes made after it, had no blind check of its own. Guessing from the words
alone is right on about half of them (47%). The stories turned around later (see below) were checked blind too:
76 of 76 statements and 6 of 6 rounds came back as they are here, and one lie the checker still wouldn't swear to
was taken back.

**How they were checked.** Each was researched with web searches and links to the page that settles it.
Every answer was then checked twice more by someone given only the statement, not the answer; two
reviewers went through the details of every true story, and what they doubted was fixed or softened; and
the statements reworded since were checked blind once more. So were all 43 Fix the Fib sentences (someone who
wasn't told picked the same lie in every one) and the 93 questions of The Big One with their newest answers
(the same answer every time); seven of those were then reworded, only to be clearer, and that wording had no
check of its own. No check contradicted an answer; a few, mostly odd news from late 2026, came back as "can't tell". **The checks went by what the searches showed
of each page, and by what the checkers knew: the pages themselves couldn't be opened from the session
that wrote them.** The 45 sentences made for Pass the Lie alone say only what their stories' checked texts say. Someone
with those texts went through them for words that promise too much and for lies that might be true after all, and had
25 notes ("a bed that holds 441 pounds can also hold 220, so that's no lie"); all were taken in, and the new wording had
no check of its own. For Twisted, a reader with the same texts went through all 264 wheels of the 88 sentences: nothing in a true
sentence or its story to correct, and 34 things on wheels made fairer (a "wrong" one that might be so, one that was the truth in other
words, one the rest of the sentence ruled out). A comedy editor rewrote 68 of the 88 punch lines that go with it. The 48 pairs of Chicken or Egg use only years from those stories, and three judges who weren't told
put every pair in the same order; 13 names were then made clearer, with no check of their own. Ballpark's 48 numbers come from the same checked stories and the notes made then.
If someone reports a story as wrong, open its page first.

**Everything was checked once more as it read on December 25, 2026**, by checkers who weren't told the answers and went by
what they knew, without looking anything up. Not one answer came back the other way. Of the 201 claims, told both ways,
389 of 402 came back the same and 13 as "can't tell"; of Pop the Lie's 156 statements, 145 and 11 (nearly all of those are
stories from 2026, which rest on the searches alone). All 43 fibs, 48 pairs, 186 questions of The Big One and 40 years came
back the same, and so did 44 of Ballpark's 48 numbers, with the other four within a tenth. Then three readers went through
what's told after each answer. They had 28 notes, none about an answer: 23 lines were made truer or clearer ("The glow was
free" about a uranium kit, when uranium ore doesn't glow), and five were left as they are. One more reader then went
through those and every other line reworded that day, 57 in 34 stories: none was false, and seven were made plainer. Two
details that reader couldn't tell either way: that the young man lost to the chess robot "twice", and that "more than 300
people" joined the wolf hunt. Both rest on the searches made when the stories were written.

**The Big Ones' second round was made without a search**: only from what the checked story texts already say, and a few
things anybody can look up (NASA was founded in 1958). Someone who had those texts went through all 372 of its lines three
times: none of the 93 answers was wrong, and about 50 lines were put right or made plainer (a made-up answer that was
true after all, a reason that said more than its story does). Someone who had neither the texts nor the answers then
picked the same 87 of 93, which says the answers are right, and also that they were too easy to guess; about 60 made-up
answers have been rewritten since. A small model that saw only the wording of all 186 questions, each with two
answers, then guessed 73% of the first round's right where it didn't know, and 65% of the second's, and could hardly
ever say what gave one away: so the second round gives less away than the first.

**The third answers were made without a search, too**: each is false by what the checked texts say, or beyond arguing. A
reader with those texts went through all 186 questions, and again through the 60 that were changed after. It found
about a dozen that somebody could have argued for (a spider may well take you for furniture; most people did take the
Martians for a show; some pilots did hunt by moonlight), and they're gone, along with the ones nobody would pick. Two readers
then saw the answers alone, without the questions: the first picked 153 of the 186 right ones, and after 59 questions had been
changed a fresh one picked 132, so there's still something to go by, but less. A last fact reader, new to all of them, went
through the 186 as they stand: no wrong answer is plainly right, and nine that a well-read player might have argued with
were swapped (that the carrot story was meant for the enemy's spies: many books say so, though the museum's expert doesn't).

**How the jokes were picked.** A comedy writer went through every punch line and story, and two readers (15
and 68) through all of them again; the ones that fell flat were rewritten from the same facts. A judge who
wasn't told which version was which then picked the new one 119 times out of 152; where the old one won, or the
judge had a better word, the best of both was kept. What works on both readers: what a funny friend would say
next, with a straight face, about something everyday in the story ("The tank was the car."), or a detail so odd it
needs no help ("Scientists kept a sheep quiet for seven months."). What doesn't: one more dry fact, a second "no",
saying the answer again, a name or a date nobody has mentioned yet, a pun for its own sake, and keeping the best line
for the small print.

Rules for every story: the answer is plainly true or plainly false as worded; a page people can open
backs it up; nothing about party politics, religion, war, or people getting hurt; no private people's
names; never unkind about people who believed it. A Troo or Lie can carry `sounds` and `fun` for Lie to the
Table (what they are is told there); without them the deal goes by its level.

**Wording can give an answer away.** Three test players noticed, on their own, that long odd details
meant troo and "first", "only" and "officially" meant lie. The statements were rewritten so that guessing
from the words alone is barely better than a coin flip (59%; it was 65%). When adding stories, write the
lies with the same care for detail as the true ones, and keep them certainly wrong. **The Big One's wrong
answers have to be believable**: they were jokes for a while (a chess machine run by "magnets and a monkey"),
and a joke is never the answer. Now they're things that could well have happened, though they didn't: always
tapping the odd one is right about a quarter of the time, and a gut feeling (a small Claude's, where it said it was
guessing) 28 times out of 51 in the first round and 42 out of 58 in the second. The answer that
makes the better story was right too often as well (14 times out of 15 for one player), so about 60 of the made-up
ones were rewritten to be good stories themselves; and which side the true one is on, which is shorter, and yes or
no say nothing (a test holds the deck to that, in both rounds). What gave the second round away, so watch for it: a
made-up answer with a "no" in it, a place or a name on the true one only, a made-up number ten times the true one, a
price that ends in .50, and a true answer that nobody would think of making up. A true answer mustn't hedge either
("There's no proof it did", "A live fish, likely a shark"): careful is how the truth talks, and a player picked it every
time. No question that can be answered with yes or no, and no round that ends on a price or a bare year: the last one is
what the truth bomb is bet on, so it has to be something you can turn over in your mind. **With three answers there's more
to watch for**: the two wrong ones have to be two different ideas (two kinds of Martian, and the truth is the odd one
out), and neither is there only for a laugh; the true one was the plainest of its three nearly half the time, so now
and then a wrong one has to be plainer still; where they're numbers, the true one was the middle one 13 times in
24, and answers in two sentences ("Nothing. It was only a rumor") were wrong eight times out of nine, which a test
watches now. And a wrong answer to one question mustn't give away the next. **A dial can, too**: the answer used to be a little past
the middle of nearly every Time Warp, so staying put was a good guess. Now it's in each fifth of the dials about
equally often, and where a dial starts is drawn by lot (`startYear`). **So can its picture**: the emoji in the bubble shows what the
story is about, never how it ends (no 🚫, and no 🤖 on a video that turns out to be AI's). How it ends is what its
`props` are for. **And so can its wording**: a price to the dollar ("$87,840"), "according to one police report", "in April" (of an April Fools'
joke), and "cheated" were each the whole answer to somebody.

**Neither a gut feeling nor its opposite wins.** For a while, anything that sounded nuts was troo and anything
everybody knows was a lie, and a player who noticed got 22 of 23 right. So 37 stories were turned around. Eighteen
wild truths are now told as wild lies, with the truth as the punch line ("The Polish army once had a general who
was a bear." "Don't be silly. He was a corporal."). Nineteen myths are now told as the truth behind them ("Black
Friday got its name from the Philadelphia police."), and the myth is their other telling, with its `trick`
(`flip.trick`), so it can still be hunted for. Going by how likely readers find each one (`sounds`), or against it,
now gets about half of them right. And because the next player still did well on "if my mom told me, it's a lie",
17 everyday sayings that hold up were turned to troo, so whatever a claim sounds like (likely, could be, or nuts),
about half of them are true: the tests hold each of the three to that. When adding stories, add odd lies and
plain-sounding truths too, not only the other two kinds.

A Pop the Lie a reader may never have heard of has a `setup`: what it is, in one line of 44 letters at
most that gives none of the three away ("Reporters let an AI run a vending machine."). A Pop the Lie's story is about its lie, and each true statement can carry a `note` with its own short
"wait, really?". `ours` marks a lie that was written for the game and isn't one that went around, in a Pop the Lie or a
Troo or Lie: "Oo made that up", it says after it, so the game never says people fell for it.

**To add stories**, put new ones at the **end** of their list in `deck.json`, one to a line, in the
form `types.ts` describes (a Troo or Lie with its `flip`, every story with its `props`). The first time through a
list, the days' flights take its stories in order, so adding at the end leaves the days already dealt as they were; put
one in the middle, and two people with different versions of the app get different flights. **After that, any new story
deals the days to come anew**: from January 19, 2027 for Big Ones, March 13 for Time Warps, and between February 6 and
18 for the rest. So do a change to `months` or `ROUTES`, and giving a Troo or Lie a `fib`, at any time. None of it hurts
anybody (a flight that's begun keeps its stops); friends on two versions just can't compare notes until both have
updated. `months` keeps a story to its time of year (once Christmas is over it's January: `monthOf`). `mobile/test/troolies-deck.test.ts` checks the format, that every line fits its place on a small
iPhone, the spelling and the typeset quotes, and that no day in the first weeks repeats a story or has
two claims on one topic.

**What a new story needs.** In brackets, the most letters it may have; `npx vitest run test/troolies` in `mobile` says what's missing or too long.

| A new… | needs |
| --- | --- |
| story of any kind | an `id`, which never changes; `emoji`, what it's about and never how it ends; `props`, 2 or 3 emoji that show how it really went, all different, none the story's own, no flags, and no 📅 beside a story with a date in it (an iPhone's says July 17); `topic`; `punch` (48); `story` (170); `source`, with a `name` (32) and the page that settles it. One about something the deck has already goes on the `ALIKE` list in `flight.ts`, so the two never meet on one day |
| Troo or Lie (`claims`) | `say` (90); `troo`; `level`; `sounds` and `fun`; a `trick` when it's a lie, and `ours` when Oo made that up; `flip`, the same story with the opposite answer (`say`, 82, a `trick` when that one is the lie, and a `punch` where the story's wouldn't follow); and `back`, its second punch line (48), which has to follow the story told either way around |
| …that's a Fix the Fib too | `fib.say` (120): one sentence with 3 or 4 bits in brackets, one of them bent, `[the lie\|what's so]`; and `fib.bend`, the same sentence for the next row. From then on it's never a Troo or Lie on a day's flight |
| …with a sentence to bend | `bend.say`, or `fib.bend`: exactly three bits in brackets. Two odd ones, `[a joke\|what's so\|Oo's comeback\|a lie somebody might believe]`, and a dull one, `[a lie\|what's so\|map: Oo's line\|a third choice]` (or `date`, `number`, `price`, `name`, `detail`). Every lie false beyond arguing (18), Oo's lines (36); a fifth part is what it says on the lock where its comeback would give another bit away |
| …that's a Smells Fishy too | a post in `posts.json`, by the claim's `id`: three bits that give it away, a "~" in every account's name, a hyphen in every link's ending |
| Pop the Lie (`trios`) | `title` (30); three `says` (72), one of them the `lie`, the other two with a `note` (60); on each of the three its Rush card: an `icon`, one emoji of what it says, and a `quip` (48), its joke, for somebody who sees nothing but that sentence and its answer (the lie's is also what the Pop the Lie ends on when it comes back, so the `story` has to follow either); and `alone` (82), the sentence by itself, where it leans on the title ("It's the only planet with rings"); `trick`; `setup` (44) unless everybody knows what it's about |
| Time Warp (`warps`) | `say` (90), without the year; `year`; `from` and `to`, 15 to 130 years apart; `of` when another story tells it too; and `back`, its second punch line (48), which its `story` has to follow as well: watch what an "It" or a "He" at its start points to |
| Ballpark (`guesses`) | `say` (90); `n` and its `unit`; `from` and `to`; `pile`, what's being counted; `of` when another story tells it too; and `back` (48) |
| Chicken or Egg (`eggs`) | `first` and `then`, each with an `emoji`, a `name` (42), the `year`, and the story it's from (`of`), which has the page that settles it; and `back` (48) |
| The Big One (`bosses`) | `title` (30); `intro` (130); three `steps`, each an `ask` (90) that isn't yes or no, three `options` (34; the first has the most room, so the longest or nearly), which is `right` (0 to 2), and a `because` (130); `dare`, its best question for a friend (150); `won` (42); `story` (260); `adds` (170), what the end card tells in its place when the story only tells the three answers over; `again`, a second round of the same; and `tale`, for the campfire (see Tall Tale). The last question is the hardest |

**The first weeks were put in order by a search**, before anyone had flown them: from December 26, 2026 on, three
stories a day about something from 2024 on, the ones readers found the most fun first, a mix of answers every day
with neither one usually coming first, jokes built alike two weeks apart, and what's told on everybody's first
flight kept out of the way. The two days before that took the rest.

**Stories to look up next.** Only names of stories the game doesn't have: nobody has checked a word of them, so
none goes in before a page settles it and a second look agrees. The Big Ones run out first.

- *Big Ones*: Canada's maple syrup heist; the Bloop, the sea's loudest mystery; Death Valley's sliding rocks;
  Sandy Island, on the map and not in the sea; Agloe, the town a mapmaker made up; Clever Hans, the horse that
  did sums; the 1980 Boston Marathon's surprise winner; who made the crop circles; the Berners Street hoax; the Max Headroom TV break-in; the dress, blue or white.
- *Troo or Lie, Pop the Lie*: the Great Wall from space; what color the Statue of Liberty was; Betty Crocker;
  wombats' cubes; bats' eyesight; bulls and red; swallowed gum; 10,000 steps a day; the map of the tongue; where
  Caesar salad, croissants, French fries and Panama hats come from; baby birds and your hands.
- *Time Warp, Ballpark*: the last Blockbuster; the first webcam and its coffee pot; Tetris; the Rubik's Cube;
  how many times lightning hits the Empire State Building; how long the shortest scheduled flight takes.

**The ten tricks** (`tricks.ts`) are how lies work, each with one line on catching it next time: Old
news, Swapped photo, Made with AI, It was a joke, Missing half, Bent numbers, Fake quote, Made up,
Stretched, Scam bait. The game counts which ones get past you, and Your Week says which got you most. That's where
the learning that lasts is: games that show players how misinformation is made have been found to [make
them better at spotting it](https://pmc.ncbi.nlm.nih.gov/articles/PMC6952868), and the effect fades,
which is why this one is made to be played again.

## This week's stories

Your troonooz server adds stories from the news, marked THIS WEEK in the game, up to three in a day's
flight, for nine days (`src/analysis/troolies.ts`, `src/server/troolies.ts`, `GET /api/troolies`), and
**about every other day a Big One**, for the flight to end on.

- **Three looks, because a wrong answer in a game about truth is the worst thing that could happen.** One
  Claude searches for what people have been getting wrong lately and writes up to 7 claims and 2 trios (5
  and 1 when it writes a Big One too); a second is given only the statements and a Big One's questions,
  without the answers, and looks each one up for itself. Only what both agree on, and what the second
  finds fit for all ages, goes on; a story's page has to have come up in the searches. A third then opens
  those pages and reads whether they bear out everything the game tells once a round is answered: the
  punch line, the story, a trio's notes, what's said after each of a Big One's questions. A round with a
  line its page doesn't bear out is left out (a trio only loses the note). When the third look fails, the
  first two stand, and the log says so.
- **BIG NEWS** is what a Big One from the news is called, and "Big news: …" on the title screen and on the
  plate that tells what tomorrow brings. It flies from the day after it was found (`found`), so the day before
  can promise it, and takes the place of the day's last Big One, which keeps for another time (never a
  Christmas one's). It's flown once: there's no second round, and no free flight takes it. The server asks for
  one when the newest it has is 40 hours old, so with somebody playing daily it's three or four a week, and
  the built-in ones last about twice as long before their second rounds. It has to be whole: three questions,
  each answer short enough for its button (a question goes with one wrong answer when the other doesn't fit), the
  right ones never all in one place, and none given away before it's asked (`givenAway`), or it's left out. **The one marked as the story's `twist` is asked last**, wherever it was written (asked
  only to put the best one last, a small Claude ended a story about hot springs that aren't there on what people look for in the river; asked which one is the twist, it knew). **Four are written and three are played**: in a rehearsal one question that
  slipped took the whole Big One with it, so now it's only dropped while three good ones are left (`asPlayed`; the
  right answers' places are laid out so that any three of them mix: `PLACED`). The critic who played into week five asked for this first: "Put
  new Big Ones in weeks four and five, some of them from this month."
- **They're written by the same rules as the built-in ones**: the first Claude is told what readers liked in a
  punch line, that a lie gets the same odd details as a true one, that the emoji never shows the ending, and
  to give each of a trio's true statements its own `note`, and a trio about something people may have missed a
  line that says what it is (checked like the rest; one that doesn't hold up is left out, and the round stays).
  It's also told that a gut feeling shouldn't win, so some lies are as wild as the wildest true ones; a lie it
  wrote itself comes marked (`ours`), and the game owns up to it on the card. It picks each story's `props` too;
  without at least two good ones, the scene has only the story's emoji.
- **It has been rehearsed, since it couldn't be tried** (`scripts/troolies/rehearse.mts`): a small Claude was given the
  very words each of the three looks is asked, with some thirty pages written up like news stories in place of the web. The
  first time, the facts were right and the jokes were flat ("The stamps cost 53 cents."), every note was missing, and
  a Big One was thrown out over the word "Cryptocurrency". What fixed it: telling the writer *how* to write one, step by
  step, with flat lines beside better ones; and finding that the SDK's helper (`betaZodOutputFormat`) leaves out what's
  said of a field that may be missing, so nobody had ever told it what a note is for (`asked` in `troolies.ts` now shows
  every field with its description). From the third time on, everything written was fit for the game, the other two looks
  took out the few lines the pages didn't bear out, and the jokes were ones to keep ("Monet was unavailable for
  comment."). With three answers to a question it was rehearsed once more: two good wrong ones each time, and the second
  look agreed on all four. To change a prompt, rehearse it again.
- **What it costs**: up to about 13 cents a look-up, nearly all of it searches (a cent each, at most 5
  and then 7; the third look only opens pages), at most once every `TROONOOZ_TROOLIES_HOURS` (20; `0` turns it off), and only while
  someone plays: when the game is opened, and when HQ is opened within three days of a game. One
  look-up serves everyone on the same troonooz. A look-up that fails is tried again after 30 minutes,
  then an hour, and so on. The model is `TROONOOZ_TROOLIES_MODEL` (the find model, unless set).
- The game never waits for them, and plays just as well without them (or without a server at all).
- Demo mode has sample ones. **No real look-up had been made when this was written** (there was no
  Claude key where it was built, only the rehearsals above): the first one is worth looking at in the server's log, which says
  how many were written, how many held up, and what each left-out one got wrong.

## Things it promises

- **Nothing is lost by leaving.** Every answer counts the moment it's given (`afterAnswer`, `withOpen`):
  leave with the ✕, get a call, or let the iPhone close the app, and the flight goes on from the next
  stop; left after its last answer, it lands by itself the next time. An answer you've seen can't be
  given again.
- **It knows what day it is.** A title screen left open overnight turns to the new day's planet by itself or as
  the app comes back (`useToday`). A day's flight left partway is over with its day, and what it had earned
  counts, once. The very first flight is told only once: left partway, the next day brings that day's own.
- **Nothing pulls you out.** A review that finishes while you play is announced over the game, by the
  same glass notice as elsewhere; HQ, underneath, doesn't open it by itself (`trooliesOpen()` in
  `history.tsx` and `_layout.tsx`). Tapping the notice, a notification or the Share sheet leaves the
  game, and your place in it is kept. In a Face-Off, at Lie to the Table and in Pass the Lie the notice waits until you've
  left the round (`holdNotice` in `lib/newReviews.ts`): it would come up right under the far side's hand, and a table
  passing the phone around needn't read what its owner has had reviewed.
- **The day's flight is never spoiled**: Free Flight and Rush stay away from the stories in the next
  seven days' flights (`comingUp`). It's the same for everyone with the same stories, and it flies once: after
  that, a tap on its planet shows the landing again.
- **A failure stays inside it.** Whatever goes wrong in the game closes the game, never the app: `Fence.tsx`
  leaves out what can't be drawn (it's around everything the game draws and stays when that goes, so an
  error while the game is taken down ends up there too), and `guard` (`snag.ts`) takes the errors nobody
  caught (in a tap, a timer, at the end of an animation) while the game is on screen; on an iPhone those
  close the whole app. After either, nothing of the game is drawn until it's opened again.
  Its card in Settings then says "Something broke. Your stars didn't." with a line to pass on: where in the
  game it was, the story's id included, and the error. Opened again, it starts afresh. An iPhone's own
  crash (a native one, a style iOS refuses) can't be caught this way.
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
| `hunt.ts` | A hunt's line-up: one lie of the kind a look needs, and two true ones beside it |
| `game.ts` | The rules: points, the streak, the spheres, the star, asking Oo, where Oo asks if you're sure, how far a flight has got. All the numbers are at the top, in `SCORE` and `RUSH` |
| `figures.ts` | The ten pictures My Sky's stars draw, and how much of each is there |
| `stunts.ts` | What each of the ten does when it comes alive: its moves, what flies off it, and the word it cries |
| `eggs.ts` | Chicken or Egg: which came first, by how much, and what's said about it |
| `fib.ts` | Fix the Fib: how a sentence is written with its fib in it, and laid out in lines so a tile is never cut by the screen's edge |
| `bend.ts` | Your Turn to Lie: the same sentences with lies to pick from, what Oo says to each, and what nobody checks |
| `fishy.ts`, `posts.json`, `picture.ts` | Smells Fishy: the posts, what a tap on each bit of one comes to, and where things go in its picture |
| `tale.ts` | Tall Tale: which lines are bent, how a telling stands after each call, how it went in words, and where the fire, Oo and the lines go |
| `twisted.ts` | Twisted: what's on each wheel, how the lock stands after each try, which bit held you out, and where everything goes |
| `warp.ts` | Time Warp: its two shots, and what flies past as the years go by |
| `dial.ts` | How a dial runs on while one of its arrows is held down |
| `ballpark.ts` | Ballpark: the dial of powers of ten, what counts as close, the swarm, and how a big number is written |
| `table.ts` | Lie to the Table: the hats, the dares, dealing the turns, the last lap, and everybody's points |
| `pass.ts` | Pass the Lie: who lies when and with whose lies, what's typed made to fit its sentence, the points, what Oo has to say, and which lie ends up framed |
| `faceoff.ts` | Face-Off: whose light it is, how long there is to read, which claims are dealt, where everything goes on half a phone, and what each side is told |
| `days.ts` | Each day's planet: its name, its route, and what's said of it (what it changes is in `game.ts`) |
| `special.ts` | The few days of the year with fireworks, and April 1 |
| `calendar.ts` | The thirteen days a year with a story of their own, the ones that move worked out for any year |
| `week.ts` | Your week: what's kept of it, the 26 kinds of flier and when each is so, and what there is to beat on each planet |
| `progress.ts`, `store.ts` | What's kept on the iPhone, and keeping it |
| `fresh.ts`, `useFresh.ts` | This week's stories from the server |
| `useToday.ts` | What day it is, also in a game left open past midnight |
| `photos.ts` | The real pictures, asked for once each |
| `space.ts` | The 3D math: the stars, the flick, the tunnel of years, the globe, things bursting |
| `layout.ts` | Where everything goes on a screen, and how wide its words are: the whole of an iPhone's, and on an iPad a page as wide as a phone and as tall as the largest one (`PAGE`), in the middle of the sky |
| `panel.ts`, `useOpen.ts` | Whether the game is open, from anywhere in the app: `openTroolies()`, `closeTroolies()`, `trooliesOpen()` |
| `snag.ts` | What happens when something in the game fails |
| `looks.ts`, `antics.ts` | What Oo can wear, and what earns it; and the act it does with each |
| `lines.ts`, `landings.ts`, `taglines.ts` | What's stamped and said after an answer; what's said as you land; the small joke under the title, a new one each visit (a day's first says how the day got its name) |
| `strays.ts` | What drifts by on the title screen |
| `share.ts`, `quotes.ts` | What's shared; typeset quotes |

`mobile/src/components/troolies/`: the screens.

| File | What it is |
| --- | --- |
| `TrooliesCard.tsx` | The way in, at the bottom of Settings (`SettingsBody.tsx`). `troonooz://troolies` opens it too |
| `WithTroolies.tsx` | Flying in through the app and back out of it, around everything (`_layout.tsx`) |
| `Fence.tsx` | Keeps a failure of the game's inside the game |
| `Game.tsx` | The game: one sky and the places in it |
| `Home.tsx`, `Planet.tsx`, `Title.tsx`, `RankBar.tsx`, `Coming.tsx`, `Strays.tsx` | The title screen, tomorrow's flight on it, and what drifts by |
| `Flight.tsx`, `Hud.tsx`, `Act.tsx` | A flight, the row at its top, and how a place arrives and passes |
| `ClaimRound.tsx`, `TrioRound.tsx`, `FibRound.tsx`, `BendRound.tsx`, `EggRound.tsx`, `FishyRound.tsx`, `TaleRound.tsx`, `TwistedRound.tsx`, `WarpRound.tsx`, `BallparkRound.tsx`, `BossRound.tsx`, `Head.tsx`, `round.ts` | The eleven kinds of stop, and the heading most of them share |
| `Egg.tsx` | A glass egg, and how it shakes and hatches |
| `PostPicture.tsx` | The picture on a Smells Fishy's post: a place, and what's in it |
| `Campfire.tsx` | The fire a Tall Tale is told by: two logs, the flames, and the sparks that rise from it |
| `Dial.tsx`, `Swarm.tsx` | The dial Time Warp and Ballpark turn, with what's called out after a first shot; and Ballpark's pile of whatever is being counted |
| `flick.ts`, `Heat.tsx`, `GoldStar.tsx`, `StarBadge.tsx`, `Whisper.tsx`, `Poke.tsx` | Throwing the bubble, how it burns on a streak, the star, asking Oo (and Oo asking you), and poking Oo |
| `Reveal.tsx`, `Scene.tsx`, `RealPicture.tsx`, `photos.ts` | The answer card: the picture it opens on, the punch line and the true story; and its photo up close |
| `Landing.tsx`, `Pilot.tsx`, `HuntPill.tsx`, `StoryRow.tsx`, `Stump.tsx` | The landing, Oo on it, "hunt one", a story in a list, and "Stump a friend" |
| `Fireworks.tsx`, `AprilFools.tsx` | The days with something of their own |
| `Week.tsx`, `WhichOne.tsx`, `Selves.tsx` | Your week, as it's told; the three you pick yourself out of first; and everybody you've been so far, in a row |
| `Where.tsx`, `Hunt.tsx` | Where a free flight goes, and a hunt |
| `Rush.tsx`, `RushEnd.tsx`, `clock.ts`, `MySky.tsx`, `Drawing.tsx`, `Stunt.tsx`, `Looks.tsx` | Rush, its end and its clock, My Sky, the pictures in it and how they come alive, and Oo's looks |
| `Table.tsx`, `TableTurn.tsx`, `TableEnd.tsx`, `TableBits.tsx` | Lie to the Table: the hats and whose turn it is; a turn, from the card for one pair of eyes to who fell for it; the last lap and the crown; and what they share |
| `PassTheLie.tsx`, `PassTurn.tsx`, `PassFrame.tsx`, `Pass.tsx` | Pass the Lie: the hats and how it goes; bending a sentence and finding the lie in it; the framed one under the crown; and the cover the phone is handed over with, which Lie to the Table has too |
| `Together.tsx`, `FaceOff.tsx`, `FaceOffEnd.tsx` | What there is to play with somebody else; a Face-Off, both halves of it; and its score, with the stories to read |
| `Oo.tsx`, `Wear.tsx`, `NewLooks.tsx` | Oo, what it wears, and a new look being earned |
| `Glass.tsx`, `Portal.tsx`, `Bubble.tsx`, `Beams.tsx`, `Burst.tsx`, `BigType.tsx`, `Even.tsx`, `Night.tsx`, `TopFade.tsx`, `WarpSky.tsx` | What it's all made of |
| `feel.ts`, `look.ts`, `motion.ts`, `hand.ts` | Touch and sound together; colors and lettering; movement; and what waits for a finger to lift |

On the server: `src/analysis/troolies.ts` and `src/server/troolies.ts` (this week's stories),
`src/server/troolies-pictures.ts` (the real pictures), each with its tests in `test/`.

## Trying a change

No iPhone needed for a first look (`scripts/troolies/`):

```
node scripts/troolies/preview.mjs <folder>            # the game as a web page, in a couple of seconds
node scripts/troolies/preview.mjs <folder> --debug    # the same, held to what an iPhone accepts
node scripts/troolies/robot.mjs <folder>              # plays a whole flight in it, with pictures of every screen
node scripts/troolies/robot.mjs <folder> --day=2027-01-04 --size=375x667    # as if it were that day, on that size of phone
node scripts/troolies/robot.mjs <folder> --table=4 --pass --faceoff    # and then a round of Lie to the Table, with four people, a Pass the Lie, and a Face-Off
node scripts/troolies/robot.mjs <folder> --pass --steal    # a Pass the Lie whose last lie gets by, and steals the crown
node scripts/troolies/robot.mjs <folder> --around     # and then around My Sky, and through Oo's looks
node scripts/troolies/robot.mjs <folder> --day=2027-01-12 --flown=20 --week --stray   # and a week that's over first, and something that drifts by
node scripts/troolies/robot.mjs <folder> --rush       # and then a Rush, until the time runs out
node scripts/troolies/robot.mjs <folder> --text=1.25  # with text as large as an iPhone set to larger text would draw it
```

(`--text`, and the checks of what an iPhone would draw differently, only work on a page made with `--debug`.)

The page is the app's own code, with small stand-ins for the iPhone's parts: no haptics, and Share
copies the words, or shows them to copy. Everything else about it (the flick, the sounds, what's kept)
is real, but for what needs a server: the week's stories and the real pictures. The row of planets under the card
looks ahead to any day of a fourth week, with the days before it flown by somebody made up (`peek.js`), so nobody has to
wait for Friday to lie to Oo; your own game is put aside, and comes back untouched. In the `--debug` page, a
script can put a pretend server on `window.trooliesServer` to see those too.

With `--debug`, since a browser draws nearly anything, every style the game uses also goes through React
Native's own code for iOS, every animation is held to what the iPhone's animation thread can run, and
glowing text has to have room for its glow (`scripts/troolies/iphone.mjs`). The robot counts whatever an
iPhone would leave out as a problem.

The other way around, something can be right on an iPhone and stand still in a browser: one animation repeated with
`Animated.loop` runs once there and stops. `forever` in `motion.ts` repeats it in both.

The robot flies in Chromium. The page was also played through once in Safari's engine, which is what opens it on an
iPhone (WebKit's Linux build, from Ubuntu's `webkit2gtk-driver`; December 25, 2026): a first flight, a Lie-day, the table
and a Face-Off, with no errors and nothing drawn differently.

### The stand-in iPhone

A web page isn't what an iPhone runs. So there's a stand-in for one (`scripts/troolies/phone/`): it takes the game's
real iPhone bundle, with React Native's own renderer, animations and touch handling in it, and runs it in Node against a
native side made here: layout by Yoga, the engine React Native lays out with, UIKit's rules for what a finger
hits, and time that runs as fast as the computer can. A flight takes about half a minute, and it needs no browser.

```
npm install --no-save yoga-layout@3 fontkit@3           # once, in the main folder (they stay out of package.json)
node scripts/troolies/phone/bundle.mjs <folder>         # the game as an iPhone gets it; again after every change
node scripts/troolies/robot.mjs <folder> --iphone       # plays it there, with any of the robot's options
node scripts/troolies/robot.mjs <folder> --iphone --draw --tell=words,taps,speak,work    # draws every screen, and says what's
                                                        # cut with "…", small or covered, read by VoiceOver, and redrawn
```

A word an iPhone would break in two, a line it would leave out (a line of text whose box is even a little too low
isn't cut there: it's gone), or the game's own lettering cut short counts as a problem ("NOT FOOLED" at a table for two was only "NOT" on
most iPhones, so give raised letters a size that fits: `wordWidth`). That's how it was found that the golden words of an opened Twisted
would have been missing on every iPhone, with nothing to see of it in a browser. **Run it after any change to the
screens.** It's still no iPhone: its letters are about as wide as an iPhone's, not the same (`--wider=1.05` tries it
with less room to spare), its emoji have no shape of their own, and it says nothing of how smoothly it runs or how it feels.

**A finger whose view is taken away before it lifts counts as a problem, too.** An iPhone tells the app about a finger through the
view it came down on. Once that's gone, React Native 0.88 drops the rest of what the finger does, its lifting included, so
whatever was holding it is never let go of, and the next tap, anywhere, does nothing. In a browser there's no trace of it. That's how
two of them were found: RUSH AGAIN ignored its first tap after the time had run out, and a card flicked up by a thumb that lingered left the next
stop dead. So what changes the screen as a finger comes down or moves, or by itself, and not as a finger lifts, waits for the lift:
`useOnceLifted` in `hand.ts`, and `useMoveOn` for a timer, such as the one that brings the answer card. (A second and a half at most, and once: a
thumb that only rests there doesn't hold up every stop.) A page-wide touch that hurries things on stays where it is and lets
touches through, rather than coming and going. The robot plays with a finger that takes long to lift (`--hold=250`), with a thumb that comes
down again between taps and rests (`--rest=1000`), and names what goes away by itself where something listens to a finger
(`--tell=taken`). It's worth knowing for the rest of the app, where a swipe across a review once folded it and froze (it may have been
this; nobody has checked).

**What only an iPhone can say**, and hadn't been tried on one when this was written: how it feels in the
hand (the flick, the haptics), how smoothly it runs, how loud the sounds are, and VoiceOver. One good sign
for how smoothly: on an iPhone a glow (`boxShadow`) is a layer with a mask of its own, which its graphics chip
draws again on every frame while the stars move behind it. The game's screens have 1 to 45 of those, over at most
two and a half screens' worth of glass; the app's own HQ and reviews have 83 to 105, over five to eight.

## What test players said

All of them AI players (not people), each playing it through the screen as somebody else. What each one found, their marks
(the low ones too), and what was changed for it are in [troolies-players.md](troolies-players.md). Look a stop up there before
changing how it works: much of what may seem odd in it is there because somebody tripped on the plain way.

In short, what they love is the writing, Oo, being fooled fairly, and lying to each other. What would lose them is an answer that
the words give away, winning without trying, the same line twice, waiting, rules that pile up, and running out of stories.

## Open questions and ideas

Questions for the owner, each with what it does until they say otherwise:

1. **Where should the game live later?** For now, the bottom of Settings, as asked. Four of the players
   said they would never have looked there, would forget it, or would tire of going there.
2. **May Oo, the app's logo, bluff?** In the game only, it does.
3. **Should people who share a troonooz see each other's scores?** Not built. The same goes for how many
   people each story fools, which needs a count shared between players: nothing in the game is made up.
4. **How close to politics may a story get?** For now, not at all.
5. **Are up to about 13 cents a day all right for the week's stories**, on days someone plays? On.
6. **Always night, also in light mode?** Yes for now, unlike the rest of the app.
7. **A quiet reminder when the day's flight is ready?** Not built: the app's notifications are for reviews.

Ideas, the ones likely to add the most fun first:

- **Real or not?** A stop that shows a real photo or clip and asks if it's what it says.
- **Play while a review runs**: from HQ's in-progress block into a one-minute round, and back when it's done.
- **From your reviews**: rounds made from the claims your own reviews settled (`GET /api/claims` has them).
- **Dare a friend**: a link that opens the same flight, with your score to beat.
- **Harder for someone who never misses**: only on free flights and in Rush, or the day's flight wouldn't be the same for
  everybody. Not by picking what sounds least like its answer: then the opposite of how it sounds is always right.
- **You've been**: a place to see everybody you've been at any time, as a collection of 26 to fill. Now they only stand in a row at the end of a week (`weeks.been`).
- **Your sky in the app's sky**: the stories you've uncovered shining among the stars behind HQ and the reviews.
