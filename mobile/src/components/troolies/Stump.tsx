import { useState } from "react";
import { Pressable, Share, Text, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { answerText, askText } from "../../lib/troolies/share";
import type { Story } from "../../lib/troolies/types";
import { feel } from "./feel";

/** The stories a friend has been asked about since the app was opened, and not told yet, as they were asked: next, they get the answer. */
const asked = new Map<string, Story>();

/**
 * "Stump a friend": the story as a question, without its answer. Once it has gone out, the button sends
 * the answer, for when they've guessed; and after that it's ready for the next friend.
 */
export function Stump({ story, style, word, max }: { story: Story; style?: StyleProp<ViewStyle>; word: StyleProp<TextStyle>; /** How much larger text may get. */ max: number }) {
  const [out, setOut] = useState(asked.has(story.id));
  const send = async () => {
    feel.tap();
    const sent = await Share.share({ message: out ? answerText(asked.get(story.id) ?? story) : askText(story) }).catch(() => null);
    if (!sent || sent.action === Share.dismissedAction) return;
    if (out) asked.delete(story.id);
    else asked.set(story.id, story);
    setOut(!out);
  };
  return (
    <Pressable
      onPress={() => void send()}
      accessibilityRole="button"
      accessibilityLabel={out ? "Send the answer" : "Stump a friend with this one"}
      accessibilityHint={out ? undefined : "Sends the question without the answer"}
      hitSlop={8}
      style={({ pressed }) => [style, { opacity: pressed ? 0.6 : 1 }]}
    >
      <Text maxFontSizeMultiplier={max} style={word}>
        {out ? "Send the answer" : "Stump a friend"}
      </Text>
    </Pressable>
  );
}
