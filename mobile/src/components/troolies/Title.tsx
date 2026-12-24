import { Animated, View } from "react-native";
import { BigType } from "./BigType";
import { N } from "./look";
import { from01, useArrive } from "./motion";
import { Oo, ooWidth } from "./Oo";

/** How wide the name is drawn, for lettering `size` tall. */
export const titleWidth = (size: number) => size * 6.7;

/** The game's name in raised lettering, with Oo as its double O: TR, the goggles, LIES. */
export function Title({ size, still, arrive = true, mood = "calm" }: { size: number; still: boolean; arrive?: boolean; mood?: "calm" | "wink" | "wow" }) {
  const left = useArrive(still || !arrive, 420, 700, true);
  const right = useArrive(still || !arrive, 520, 700, true);
  const drop = useArrive(still || !arrive, 700, 700, true);
  const eye = size * 0.94;
  return (
    <View accessible accessibilityRole="header" accessibilityLabel="Troolies" style={{ flexDirection: "row", alignItems: "center", justifyContent: "center" }}>
      <Animated.View style={{ opacity: from01(left, 0, 1), transform: [{ translateX: from01(left, -90, 0, true) }] }}>
        <BigType text="TR" size={size} color={N.accent} silent spacing={size * 0.04} />
      </Animated.View>
      <Animated.View style={{ width: ooWidth(eye), marginLeft: size * 0.02, marginRight: size * 0.1, marginTop: size * 0.05, opacity: from01(drop, 0, 1), transform: [{ translateY: from01(drop, -120, 0, true) }] }}>
        <Oo size={eye} still={still} mood={mood} />
      </Animated.View>
      <Animated.View style={{ opacity: from01(right, 0, 1), transform: [{ translateX: from01(right, 90, 0, true) }] }}>
        <BigType text="LIES" size={size} color={N.accent} silent spacing={size * 0.04} />
      </Animated.View>
    </View>
  );
}
