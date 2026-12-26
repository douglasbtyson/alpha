import { useEffect, useMemo, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import { hqLook } from "../../lib/travel";
import { planetOf, ruleFor } from "../../lib/troolies/days";
import { flightNumber, shortDay } from "../../lib/troolies/flight";
import type { Run } from "../../lib/troolies/game";
import { lineSize, lineWidth, type Layout } from "../../lib/troolies/layout";
import { billing } from "../../lib/troolies/lines";
import { LOOKS, tellsOfLook } from "../../lib/troolies/looks";
import { titleAt } from "../../lib/troolies/panel";
import { streakNow, type Progress } from "../../lib/troolies/progress";
import { commas } from "../../lib/troolies/share";
import { keepTurns } from "../../lib/troolies/store";
import type { Stray } from "../../lib/troolies/strays";
import { realLine, rumorLine, tagline } from "../../lib/troolies/taglines";
import type { Story } from "../../lib/troolies/types";
import { atStake, toBeat } from "../../lib/troolies/week";
import { Coming, type Next } from "./Coming";
import { feel } from "./feel";
import { useMoveOn } from "./hand";
import { GlassButton, buttonHeight } from "./Glass";
import { Close } from "./Hud";
import { GOLD, KIND_COLOR, LOST, N, SPHERE_COLORS, WON, ball, burnt, glowText, sciFi, numerals, useGrown, zeros } from "./look";
import { from01, useArrive, useFloat } from "./motion";
import { Oo, hangOf, useWorn } from "./Oo";
import { Planet, skinOf } from "./Planet";
import { RankBar } from "./RankBar";
import { Strays } from "./Strays";
import { Title, ooDown } from "./Title";

/** How many times the title screen has been come to today, since the app was opened: a new line under the title each time. */
const visits = { day: "", n: 0 };
function visit(today: string): number {
  if (visits.day !== today) Object.assign(visits, { day: today, n: 0 });
  return visits.n++;
}

/** How long until the next day's flight, in words. */
export function untilTomorrow(now: Date): string {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const min = Math.max(1, Math.round((next.getTime() - now.getTime()) / 60_000));
  const h = Math.floor(min / 60);
  return h ? `${h}h ${min % 60}m` : `${min}m`;
}

/**
 * The title screen: the game's name with Oo in the middle, today's flight as the day's own ringed
 * planet to tap (days.ts), the Big One it ends on, and three spheres under it, as at the top of
 * troonooz's pages: Rush, a free flight, and My Sky. Once today's is flown, the planet shows how it went, and what's under it is
 * tomorrow's, with how long until then. Under it all, for when there's company, is the way to the rounds for more than one (Together.tsx). Oo,
 * and the pill at the top right, lead to everything Oo can wear. A week that's over is announced in gold
 * right under the title, until you've been told what kind of flier you were (Week.tsx). Now and then a story
 * you've heard drifts by behind the planet (Strays.tsx): popped, it says its punch line where the line under the title was.
 */
export function Home({
  l,
  still,
  leaving,
  progress,
  today,
  daily,
  open,
  openFree,
  next,
  uncovered,
  total,
  rush,
  onDaily,
  onFree,
  onRush,
  onSky,
  onTogether,
  onLooks,
  onWeek,
  stray,
  onStory,
  onClose,
}: {
  l: Layout;
  still: boolean;
  /** You're backing out of the game: all but its name and the planet makes way. */
  leaving: boolean;
  progress: Progress;
  today: string;
  /** Today's stops, for the planet's moons. */
  daily: Story[];
  /** Today's flight, left partway. */
  open: Run | null;
  openFree: Run | null;
  /** Once today's is flown, tomorrow's. */
  next: Next | null;
  uncovered: number;
  total: number;
  rush: boolean;
  onDaily(): void;
  onFree(): void;
  onRush(): void;
  onSky(): void;
  onTogether(): void;
  onLooks(): void;
  /** To the week that's over; null when there's none to tell. */
  onWeek: (() => void) | null;
  /** The next thing to drift by, whose words fit where they're said. */
  stray(fits: (says: string) => boolean): Stray;
  /** To a story's star in My Sky. */
  onStory(story: Story): void;
  onClose(): void;
}) {
  const grown = useGrown(1.15);
  const loaded = useSciFi();
  const done = progress.days[today] ?? null;
  const streak = streakNow(progress, today);
  const [left, setLeft] = useState(() => untilTomorrow(new Date()));
  useEffect(() => {
    const t = setInterval(() => setLeft(untilTomorrow(new Date())), 20_000);
    return () => clearInterval(t);
  }, []);
  const [line] = useState(() => {
    // (What became of your last lie to Oo can wait until you know how the day got its name.)
    const beat = toBeat(progress.days, today);
    return tagline(today, visit(today), !progress.flights, done ? null : (atStake(progress.days, today) ?? (beat && (rumorLine(progress.rumor, today) ?? beat))), realLine(hqLook().reports, new Date()));
  });
  useEffect(keepTurns, []);
  const rise = useArrive(still, 620, 900);
  const low = useArrive(still, 1000, 700);
  // What the last thing that drifted by had to say, for as long as it takes to read it; then the usual line is back.
  const moveOn = useMoveOn();
  const [said, setSaid] = useState<{ n: number; is: Stray | null }>({ n: 0, is: null });
  const lineRoom = (l.cw - 24) / grown;
  const popped = (is: Stray) => {
    const n = said.n + 1;
    setSaid({ n, is });
    moveOn(() => setSaid((now) => (now.n === n ? { n: n + 1, is: null } : now)), SAID_MS);
  };

  const { moons, faces, stars } = useMemo(() => {
    const marks = done ? [...done.grid] : null;
    const went = daily.map((_s, i) => (marks ? marks[i] !== "⚫" : open && i < open.at ? open.marks[i]?.ok : undefined));
    // Where a gold star was put, if it was right. (There are two on Saturn's day.)
    const gold = marks ? marks.map((m) => m === "🟡") : (open?.marks.map((m) => Boolean(m.gold && m.ok)) ?? []);
    return {
      moons: daily.map((s, i) => (went[i] === undefined ? KIND_COLOR[s.kind] : went[i] ? WON : LOST)),
      // Once it's been told, a story rides around its planet.
      faces: daily.map((s, i) => (went[i] === undefined ? null : s.emoji)),
      stars: gold.flatMap((yes, i) => (yes ? [i] : [])),
    };
  }, [daily, done, open]);

  const s = l.small;
  const room = l.h - l.top - l.bottom;
  const title = Math.min(56, (l.cw - 44) / 6.7);
  const planet = Math.round(Math.min(s ? 138 : 206, l.cw * 0.5, room * 0.25));
  // The planet's small words.
  const small = Math.max(10.5, planet * 0.066);
  // From the top down, sharing out what room is left.
  // (The round for a room full of people comes once you've flown: the first time there's enough here.)
  const company = progress.flights > 0;
  // What today ends on is why to fly it: from the second flight on, by when "The Big One" means something.
  const end = daily[daily.length - 1];
  const boss = progress.flights && !done && !open && end?.kind === "boss" ? end : null;
  // (A small screen has room for it, or for what's different about the planet, and that's told on the way there too.)
  const both = boss !== null && l.h > 740;
  const tall = buttonHeight(l.h);
  const used = 44 + title * 1.3 + 30 + planet * 1.18 + tall + 5 + 24 + (both ? UNDER_H : 0) + 118 + 40 + (company ? TABLE_H + 8 : 0);
  const gap = Math.max(6, Math.min(34, (room - used) / 7));
  // On an iPad there's room to spare: it all sits lower.
  const y0 = l.hud.y + (s ? 34 : 40) + gap * 0.5 + Math.max(0, room - used - gap * 7) * 0.4;
  const hang = hangOf(useWorn()) * title * 0.94;
  const y = {
    title: y0,
    // (Lower for what hangs down under Oo: a mustache, a helmet's collar.)
    tag: y0 + title * 1.34 + Math.max(0, hang - 4),
    planet: y0 + title * 1.34 + 26 + gap * 1.2,
  };
  // Leaving the game lands its name on the card's in Settings.
  useEffect(() => {
    titleAt({ y: y.title, size: title });
    return () => titleAt(null);
  }, [y.title, title]);
  const yButton = y.planet + planet + planet * 0.12 + gap * 1.1;
  const yUnder = yButton + tall + 10;
  const yMenu = yUnder + 26 + (both ? UNDER_H : 0) + gap * 1.1;
  // Halfway between what's written under the spheres and the rank. (The smallest screen there is has room for one of the two.)
  const ranked = !company || l.h > 620;
  const menuEnd = yMenu + (s ? 98 : 111);
  const tableH = ranked ? TABLE_H : TABLE_LOW;
  const yTable = menuEnd + (l.h - Math.max(l.bottom, ranked ? 14 : 6) - (ranked ? (s ? 36 : 44) : 0) - menuEnd - tableH - TABLE_DEPTH) / 2;

  const n = flightNumber(today);
  // The day's planet comes with the second flight: the first has enough to take in.
  const planetToday = progress.flights ? planetOf(today) : null;
  const skin = done ? { ...skinOf(planetOf(today).id), ring: GOLD } : skinOf(planetToday?.id ?? null);
  const under = done ? "Tap the planet for its stories" : open ? `You’re at stop ${open.at + 1} of ${open.stops.length}` : planetToday ? ruleFor(planetToday, progress.flights) : `${daily.length} stories. Some troo, some lies.`;
  const fresh = tellsOfLook(progress, today);
  const looks = () => {
    feel.tap();
    onLooks();
  };
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {leaving ? null : <Close l={l} label="Leave Troolies" onPress={onClose} />}
      {/* (Not before there's one: "looks" means nothing until Oo has worn something you earned.) */}
      {progress.looks.length && !leaving ? (
        <Animated.View style={{ position: "absolute", right: l.w - l.left - l.cw + 16, top: l.hud.y + 7, opacity: low }}>
          <Pressable
            onPress={looks}
            accessibilityRole="button"
            accessibilityLabel={`Oo's looks: ${progress.looks.length} of ${LOOKS.length} earned${fresh ? ", one of them new" : ""}`}
            hitSlop={10}
            style={({ pressed }) => [styles.pill, { borderColor: withAlpha(fresh ? GOLD : N.accent, fresh ? 1 : 0.6), boxShadow: fresh ? `0px 0px 14px ${withAlpha(GOLD, 0.5)}` : undefined, opacity: pressed ? 0.6 : 1 }]}
          >
            <Oo size={13} still thick={false} wear={null} color={fresh ? GOLD : undefined} />
            <Text allowFontScaling={false} style={[sciFi(loaded, 0.6), { color: fresh ? GOLD : N.text, fontSize: 11.5 }]}>
              {fresh ? "NEW LOOK" : zeros(`LOOKS ${progress.looks.length}/${LOOKS.length}`, loaded)}
            </Text>
          </Pressable>
        </Animated.View>
      ) : null}
      <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, top: y.title }}>
        <Title size={title} still={still} room={y.title + ooDown(title) - l.top - 2} onOo={looks} />
      </View>
      {progress.flights && !still && !leaving ? <Strays l={l} y={y.planet + planet * 0.4} next={() => stray((says) => (lineWidth(says) + AROUND) * 13.5 <= lineRoom)} onPop={popped} /> : null}
      <Animated.View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, top: y.tag, alignItems: "center", opacity: rise }}>
        {onWeek && !said.is ? (
          <Pressable
            onPress={() => {
              feel.tap();
              onWeek();
            }}
            accessibilityRole="button"
            accessibilityLabel="Your week is in. See what kind of flier you were"
            hitSlop={10}
            style={({ pressed }) => [styles.pill, { height: 29, marginTop: hang > 4 ? 2 : -4, paddingHorizontal: 15, borderColor: GOLD, boxShadow: `0px 0px 14px ${withAlpha(GOLD, 0.5)}`, opacity: pressed ? 0.6 : 1 }]}
          >
            <Text allowFontScaling={false} style={[sciFi(loaded, 0.8), { color: GOLD, fontSize: 12.5 }]}>
              YOUR WEEK IS IN
            </Text>
          </Pressable>
        ) : (
          <Said key={said.n} first={!said.n} is={said.is} line={line} room={lineRoom} onStory={onStory} />
        )}
      </Animated.View>

      <Animated.View style={{ position: "absolute", left: l.cx - planet / 2, top: y.planet, opacity: rise, transform: [{ scale: from01(rise, 0.5, 1) }] }}>
        <Pressable
          onPress={() => {
            feel.tap();
            onDaily();
          }}
          accessibilityRole="button"
          accessibilityLabel={done ? `Today's flight, flown: ${commas(done.score)} points, ${done.lit} of 3 lights on. See how it went.` : open ? "Go on with today's flight" : `Today's flight, number ${n}. ${planetToday ? `${planetToday.name}: ${ruleFor(planetToday, progress.flights)}` : ""}`}
          style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.96 : 1 }] })}
        >
          <Planet size={planet} skin={skin} moons={moons} faces={faces} stars={stars} still={still}>
            <Text allowFontScaling={false} style={[sciFi(loaded, 0.6), styles.on, { fontSize: small }]}>
              {done ? "FLOWN TODAY" : (planetToday?.name ?? "TODAY’S FLIGHT")}
            </Text>
            <Text allowFontScaling={false} style={[sciFi(loaded, 0.5), styles.on, { color: "#ffffff", fontSize: planet * 0.18, lineHeight: planet * 0.29 }]}>
              {done ? numerals(done.score, loaded) : zeros(shortDay(today), loaded)}
            </Text>
            {done ? (
              <View style={{ flexDirection: "row", gap: planet * 0.045, marginTop: planet * 0.012, marginBottom: planet * RAISED }}>
                {SPHERE_COLORS.map((color, i) => (
                  <View key={color} style={i < done.lit ? ball(color, planet * 0.095, 0.5) : burnt(color, planet * 0.095)} />
                ))}
              </View>
            ) : open || streak > 1 ? (
              <Text allowFontScaling={false} style={[sciFi(loaded, 0.6), styles.on, { fontSize: small, marginBottom: planet * RAISED }]}>
                {open ? `STOP ${open.at + 1} OF ${open.stops.length}` : zeros(`${streak}-DAY STREAK`, loaded)}
              </Text>
            ) : null}
          </Planet>
        </Pressable>
      </Animated.View>

      <Animated.View style={{ position: "absolute", left: l.left + 24, width: l.cw - 48, top: next ? yButton + HINT_H : yButton, opacity: low, transform: [{ translateY: from01(low, 26, 0) }] }}>
        {next ? (
          <Coming {...next} streak={streak} small left={l.cw < 340 ? left.split(" ")[0]! : left} width={l.cw - 48} />
        ) : (
          <GlassButton
            main
            title={open ? "FLY ON" : "FLY"}
            onPress={() => {
              feel.tap();
              onDaily();
            }}
          />
        )}
      </Animated.View>
      {/* (Once it's flown, right under the planet it's about, not under the little one of the day to come.) */}
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: l.left + 20, width: l.cw - 40, top: next ? yButton - 17 : yUnder, alignItems: "center", opacity: low, transform: [{ translateY: from01(low, 26, 0) }] }}>
        {boss ? (
          <Text maxFontSizeMultiplier={1.15} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.under, { color: "#ffffff", fontWeight: "700", lineHeight: UNDER_H, fontSize: lineSize(billing(boss, today) + boss.title, (l.cw - 40) / grown, styles.under.fontSize, 12) }]}>
            <Text style={{ color: KIND_COLOR.boss }}>{billing(boss, today)}</Text>
            {boss.title}
          </Text>
        ) : null}
        {boss && !both ? null : (
          <Text maxFontSizeMultiplier={1.15} numberOfLines={1} style={styles.under}>
            {under}
          </Text>
        )}
      </Animated.View>

      <View style={{ position: "absolute", left: l.left + 8, width: l.cw - 16, top: yMenu, flexDirection: "row", justifyContent: "space-evenly" }}>
        <MenuOrb i={0} color={SPHERE_COLORS[0]} mark="60" title="RUSH" sub={progress.best.rush ? `Best ${commas(progress.best.rush)}` : "60 seconds"} label="Rush: as many as you can in 60 seconds" small={s} width={Math.min(112, (l.cw - 16) / 3)} still={still} disabled={!rush} onPress={onRush} />
        <MenuOrb i={1} color={SPHERE_COLORS[1]} mark="∞" title="FREE FLIGHT" sub={openFree ? `At stop ${openFree.at + 1}` : progress.flights ? "Pick a topic" : "More stories"} label={`Free flight: more stories${openFree ? `. You’re at stop ${openFree.at + 1} of the one you left` : progress.flights ? ", about what you like" : ", any time"}`} small={s} width={Math.min(112, (l.cw - 16) / 3)} still={still} onPress={onFree} />
        <MenuOrb i={2} color={SPHERE_COLORS[2]} mark="✦" title="MY SKY" sub={uncovered ? `${uncovered} of ${total} found` : "Your stories"} label={`My Sky: ${uncovered} of ${total} true stories uncovered`} small={s} width={Math.min(112, (l.cw - 16) / 3)} still={still} onPress={onSky} />
      </View>
      {company ? (
        <Animated.View style={{ position: "absolute", left: l.left + 24, width: l.cw - 48, top: yTable, opacity: low, transform: [{ translateY: from01(low, 26, 0) }] }}>
          <Pressable
            onPress={() => {
              feel.tap();
              onTogether();
            }}
            accessibilityRole="button"
            accessibilityLabel="Play together: for two to eight people and one phone"
          >
            {({ pressed }) => (
              <>
                <View pointerEvents="none" style={[styles.table, StyleSheet.absoluteFill, { top: TABLE_DEPTH, bottom: -TABLE_DEPTH, backgroundColor: mix(COMPANY, "#000000", 0.66), borderColor: withAlpha(mix(COMPANY, "#000000", 0.4), 0.9) }]} />
                <View style={[styles.table, styles.tableFace, { height: tableH, transform: [{ translateY: pressed ? TABLE_DEPTH - 1 : 0 }] }]}>
                  <Text allowFontScaling={false} style={{ fontSize: 25, lineHeight: 34, letterSpacing: -3 }}>
                    🤜🤛
                  </Text>
                  <View style={{ flex: 1 }}>
                    <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={[sciFi(loaded, 0.7), { color: "#ffffff", fontSize: l.cw < 340 ? 12.5 : 14 }]}>
                      PLAY TOGETHER
                    </Text>
                    <Text allowFontScaling={false} numberOfLines={1} style={{ color: N.text2, fontSize: l.cw < 340 ? 12 : 13.5, fontWeight: "600", marginTop: 2 }}>
                      2 to 8 people, one phone
                    </Text>
                  </View>
                  <Text allowFontScaling={false} style={{ color: mix(COMPANY, "#ffffff", 0.45), fontSize: 24, lineHeight: 28, fontWeight: "700" }}>
                    ›
                  </Text>
                </View>
              </>
            )}
          </Pressable>
        </Animated.View>
      ) : null}
      {ranked ? (
        <Animated.View pointerEvents="none" style={{ position: "absolute", left: l.left + 24, bottom: Math.max(l.bottom, 14) + (s ? 0 : 8), opacity: low }}>
          <RankBar points={progress.points} width={l.cw - 48} still={still} />
        </Animated.View>
      ) : null}
    </View>
  );
}

/** The color of the way to the rounds for company: warm, and neither a lie's nor a troo's. */
const COMPANY = N.hue.orange;
/** How tall it is (`low`: on the smallest screen there is), how thick, and how tall a line under FLY is. */
const TABLE_H = 56;
const TABLE_LOW = 46;
const TABLE_DEPTH = 5;
const UNDER_H = 22;
/** What's said right under the planet once it's flown, over the day to come. */
const HINT_H = 22;
/** Three lines on the planet sit higher on it, clear of its ring and of what rides by on that (a share of the planet, under them). */
const RAISED = 0.27;

/** How long what drifted by has the line under the title (ms), and how much room its picture and its "›" take there, in shares of the size of its words. */
const SAID_MS = 9500;
const AROUND = 2.8;

/** The line under the title: the visit's own, or, for a while, what something that drifted by had to say; a tap on that opens the story it's from. */
function Said({ first, is, line, room, onStory }: { first: boolean; is: Stray | null; line: string; room: number; onStory(story: Story): void }) {
  const v = useArrive(first, 0, 420);
  if (!is) {
    return (
      <Animated.Text maxFontSizeMultiplier={1.15} style={[styles.tag, { opacity: first ? 1 : v, fontSize: lineSize(line, room, styles.tag.fontSize, 13) }]}>
        {line}
      </Animated.Text>
    );
  }
  const { emoji, says, story } = is;
  return (
    <Animated.View style={{ opacity: v, transform: [{ translateY: from01(v, 7, 0) }] }}>
      <Pressable
        disabled={!story}
        onPress={() => {
          feel.tap();
          if (story) onStory(story);
        }}
        accessibilityRole={story ? "button" : undefined}
        accessibilityLabel={story ? `${says} See the story` : says}
        hitSlop={{ top: 9, bottom: 7, left: 10, right: 10 }}
        style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
      >
        <Text maxFontSizeMultiplier={1.15} numberOfLines={1} style={[styles.tag, { color: "#ffffff", fontSize: Math.max(13, Math.min(styles.tag.fontSize, room / (lineWidth(says) + AROUND))) }]}>
          {emoji}
          {"  "}
          {says}
          {story ? <Text style={{ color: N.link }}> ›</Text> : null}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

/** One of the three spheres under the planet: where it goes is written in it and under it. */
function MenuOrb({ i, color, mark, title, sub, label, small, width, still, disabled, onPress }: { i: number; color: string; mark: string; title: string; sub: string; label: string; small: boolean; width: number; still: boolean; disabled?: boolean; onPress(): void }) {
  const loaded = useSciFi();
  const size = small ? 50 : 60;
  const v = useArrive(still, 1050 + i * 110, 700, true);
  const bob = useFloat(still, 2800 + i * 350, i * 450);
  return (
    <Pressable
      disabled={disabled}
      onPress={() => {
        feel.tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({ width, alignItems: "center", opacity: disabled ? 0.4 : pressed ? 0.75 : 1, paddingVertical: 4 })}
    >
      <Animated.View style={{ transform: [{ scale: from01(v, 0, 1, true) }, { translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [-3, 3] }) }] }}>
        <View style={ball(color, size, 0.42)} />
        <View style={styles.inBall}>
          <Text allowFontScaling={false} style={[mark === "60" ? sciFi(loaded, 0) : { fontWeight: "900" }, { color: "#06101f", fontSize: size * (mark === "60" ? 0.35 : 0.5), lineHeight: size * 0.62 }]}>
            {mark === "60" ? zeros(mark, loaded) : mark}
          </Text>
        </View>
      </Animated.View>
      <Animated.View style={{ opacity: from01(v, 0, 1), alignItems: "center", marginTop: small ? 6 : 9 }}>
        <Text allowFontScaling={false} numberOfLines={1} style={[sciFi(loaded, 0.7), { color: "#ffffff", fontSize: 11.5 }]}>
          {title}
        </Text>
        <Text maxFontSizeMultiplier={1.15} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.sub}>
          {sub}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  table: { borderRadius: 18, borderWidth: 1.3 },
  tableFace: { flexDirection: "row", alignItems: "center", gap: 13, paddingLeft: 16, paddingRight: 15, borderColor: withAlpha(COMPANY, 0.8), backgroundColor: mix("#0b1220", COMPANY, 0.24), backgroundImage: "linear-gradient(172deg, rgba(255, 255, 255, 0.2) 0px, rgba(255, 255, 255, 0.04) 24px, rgba(255, 255, 255, 0) 48px)", boxShadow: `0px 0px 16px ${withAlpha(COMPANY, 0.28)}` },
  pill: { flexDirection: "row", gap: 9, height: 30, borderRadius: 15, paddingHorizontal: 12, alignItems: "center", justifyContent: "center", borderWidth: 1.2, backgroundColor: withAlpha("#0b1220", 0.6) },
  tag: { color: N.text2, fontSize: 16.5, fontWeight: "600" },
  on: { color: withAlpha("#ffffff", 0.92), ...glowText("#000000", 7, 0.75, { down: 1 }) },
  under: { color: N.text2, fontSize: 15, fontWeight: "600" },
  inBall: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  sub: { color: N.text2, fontSize: 13, marginTop: 2 },
});
