import { Text, type StyleProp, type TextProps, type TextStyle } from "react-native";
import { evenWidth, wordsSize } from "../../lib/troolies/layout";
import { unstranded } from "../../lib/troolies/quotes";
import { MAX_TEXT, useGrown } from "./look";

/** A sentence in heavy lettering, `size` large in a room `room` points wide, in lines about as long as each other (`evenWidth`). `centered`: they're set around the room's middle. */
export function Even({ children, room, size, lead, grows = MAX_TEXT, centered, style, ...rest }: { children: string; room: number; size: number; /** From one line to the next (points). */ lead: number; /** How much larger the iPhone's own setting may make it. */ grows?: number; centered?: boolean; style?: StyleProp<TextStyle> } & Omit<TextProps, "style" | "children">) {
  const grown = useGrown(grows);
  // (In a narrow room, words held to each other may not fit on a line, and then they aren't.)
  const held = unstranded(children);
  const said = wordsSize(held, room / grown, size, 1) < size ? children : held;
  return (
    <Text maxFontSizeMultiplier={grows} {...rest} style={[{ color: "#ffffff", fontWeight: "800" }, style, { fontSize: size, lineHeight: lead, maxWidth: evenWidth(said, room, size * grown) }, centered ? { textAlign: "center", alignSelf: "center" } : null]}>
      {said}
    </Text>
  );
}
