/** What can be told from the stand-in's tree at any moment: words an iPhone would cut, buttons nothing can reach, and what VoiceOver would read. */
const inside = (n, of) => {
  for (let at = n; at; at = at.parent) if (at.tag === of.tag) return true;
  return false;
};
const pad = (p, s) => Number(p[`padding${s}`] ?? p[/Top|Bottom/.test(s) ? "paddingVertical" : "paddingHorizontal"] ?? p.padding ?? 0);
const onScreen = (phone, b) => b.x + b.width > 0 && b.x < phone.width && b.y + b.height > 0 && b.y < phone.height;

/**
 * Texts that don't fit where they are: cut with "…", as some are meant to be, or with something `lost`: a word broken in two,
 * a line there's no room for, or the game's own lettering cut short ("NO…" for NOT FOOLED), which never is on purpose.
 */
export function cutWords(phone, least = 0.2) {
  const out = [];
  for (const n of phone.all()) {
    if (!phone.isText(n) || phone.seen(n) < least) continue;
    const words = phone.textOf(n).trim();
    if (!words || !onScreen(phone, phone.boxOf(n))) continue;
    const p = n.props;
    const room = n.frame.width - pad(p, "Left") - pad(p, "Right");
    const m = phone.measured(n, room + 0.34);
    const tall = n.frame.height - pad(p, "Top") - pad(p, "Bottom");
    const say = (what, lost = false) => out.push({ lost, what: `${what}: “${words.slice(0, 60)}”` });
    if (m.cut) say(`cut to ${p.numberOfLines} line(s) of ${room.toFixed(1)} points`, /orbitron/i.test(String(p.fontFamily)));
    else if (m.broke) say(`a word broken in two in ${room.toFixed(1)} points`, true);
    // (TextKit leaves out a line that doesn't fit in its box, even by a little: it isn't cut, it's gone.)
    else if (m.height > tall + 0.4) say(`a line left out: ${m.height.toFixed(1)} points high in ${tall.toFixed(1)}`, true);
    if (p.adjustsFontSizeToFit && m.scale < 1) say(`shrunk to ${m.scale.toFixed(2)}`);
  }
  return out;
}
/** Buttons that are there to see but whose middle a finger can't hit, and those that are small. */
export function hardToTap(phone) {
  const out = [];
  for (const n of phone.all()) {
    if (n.props.accessibilityRole !== "button" && !n.props.onClick) continue;
    if (n.props.accessibilityState?.disabled || phone.seen(n) < 0.5) continue;
    const b = phone.boxOf(n);
    if (!onScreen(phone, b)) continue;
    const name = n.props.accessibilityLabel ?? phone.textOf(n);
    const got = phone.at(b.x + b.width / 2, b.y + b.height / 2);
    if (!got || !inside(got, n)) out.push(`covered: “${String(name).slice(0, 40)}” by ${got ? `${got.name} ${got.props.accessibilityLabel ?? phone.textOf(got).slice(0, 30)}` : "nothing"}`);
    const given = n.props.hitSlop ?? {};
    const s = typeof given === "number" ? { left: given, right: given, top: given, bottom: given } : given;
    const [w, h] = [b.width + (s.left ?? 0) + (s.right ?? 0), b.height + (s.top ?? 0) + (s.bottom ?? 0)];
    if (Math.min(w, h) < 40) out.push(`small: “${String(name).slice(0, 40)}” ${w.toFixed(0)}×${h.toFixed(0)}`);
  }
  return out;
}
/** What VoiceOver would stop at, from the top down: UIKit's elements, as React Native makes them (an accessible view speaks for everything in it). */
export function spoken(phone) {
  const out = [];
  let modal = null;
  for (const n of phone.all()) if (n.props.accessibilityViewIsModal && n.shown) modal = n;
  const go = (n) => {
    if (!n.shown || n.props.accessibilityElementsHidden || n.props["aria-hidden"] || Number(phone.live(n, "opacity") ?? 1) < 0.01) return;
    const text = phone.isText(n);
    if (n.props.accessible === true || (text && n.props.accessible !== false)) {
      const inner = [];
      const gather = (k) => {
        if (!k.shown || Number(phone.live(k, "opacity") ?? 1) < 0.01 || k.props.accessibilityElementsHidden) return;
        if (phone.isText(k)) inner.push(k.props.accessibilityLabel ?? phone.textOf(k));
        else for (const j of k.kids) gather(j);
      };
      if (!text) n.kids.forEach(gather);
      const words = n.props.accessibilityLabel ?? (text ? phone.textOf(n) : inner.join(", "));
      const b = phone.boxOf(n);
      out.push({ words, role: n.props.accessibilityRole ?? (text ? "" : "?"), hint: n.props.accessibilityHint, state: n.props.accessibilityState, x: b.x, y: b.y, seen: phone.seen(n), on: onScreen(phone, b) });
      return;
    }
    if (!text) n.kids.forEach(go);
  };
  (modal ? [modal] : phone.root.kids).forEach(go);
  return out.filter((e) => e.on).sort((a, b) => a.y - b.y || a.x - b.x);
}
