import * as Haptics from "expo-haptics";
import { Platform } from "react-native";
import { gameSound } from "../../lib/sound";

const buzz = (what: () => Promise<void>) => {
  if (Platform.OS === "ios") void what().catch(() => {});
};

/** What each moment of Troolies feels and sounds like: a touch from the iPhone and a sound from the starship (lib/sound.ts), together. */
export const feel = {
  /** A year going by on the dial, a side of the screen waking up. */
  tick() {
    buzz(() => Haptics.selectionAsync());
  },
  /** Something picked up, or a button. */
  grab() {
    buzz(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
  },
  tap() {
    buzz(() => Haptics.selectionAsync());
    gameSound("zap");
  },
  right(times = 1) {
    buzz(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
    gameSound("right", times);
  },
  wrong() {
    buzz(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error));
    gameSound("wrong");
  },
  beam() {
    buzz(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
    gameSound("beam");
  },
  burst() {
    buzz(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy));
    gameSound("burst");
  },
  /** The stamp coming down on a story: TROO or LIE. */
  stamp() {
    buzz(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy));
  },
  /** On to the next stop. */
  hop() {
    buzz(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
    gameSound("warp");
  },
  /** The gold star, as it's put on an answer and as it's won. */
  gold() {
    buzz(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
    gameSound("gold");
  },
  win() {
    buzz(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
    gameSound("win");
  },
};
