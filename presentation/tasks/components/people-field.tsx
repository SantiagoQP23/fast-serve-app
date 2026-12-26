import { useState } from "react";
import { Pressable, View } from "react-native";
import { typography } from "@/constants/theme";
import tw from "@/presentation/theme/lib/tailwind";
import Icon from "@/presentation/theme/components/icon";
import { ThemedText } from "@/presentation/theme/components/themed-text";

interface PeopleFieldProps {
  label: string;
  /** Names already picked, in order. */
  names: string[];
  placeholder: string;
  onPress: () => void;
  disabled?: boolean;
}

/** How many names fit before it says "+N". */
const SHOWN = 2;

/**
 * Looks like the app's Select (outlined, floating label, chevron) but holds
 * several people. Tapping it opens the picker the caller owns.
 */
export default function PeopleField({
  label,
  names,
  placeholder,
  onPress,
  disabled,
}: PeopleFieldProps) {
  const [pressed, setPressed] = useState(false);
  const value = names.length
    ? names.slice(0, SHOWN).join(", ") +
      (names.length > SHOWN ? ` +${names.length - SHOWN}` : "")
    : placeholder;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${names.length ? names.join(", ") : placeholder}`}
      accessibilityState={{ disabled }}
      style={[
        tw`flex-row rounded-md px-3 bg-surface-container-lowest border-primary`,
        {
          minHeight: 56,
          borderWidth: pressed ? 2 : 1,
          opacity: disabled ? 0.6 : 1,
        },
      ]}
    >
      <View style={[tw`flex-1`, { alignSelf: "stretch" }]}>
        <ThemedText
          numberOfLines={1}
          style={{
            position: "absolute",
            left: 4,
            right: 0,
            top: 9,
            fontSize: 11,
            fontFamily: typography.medium,
            color: pressed ? tw.color("primary") : tw.color("gray-500"),
            includeFontPadding: false,
          }}
        >
          {label}
        </ThemedText>
        <ThemedText
          numberOfLines={1}
          style={{
            fontSize: 16,
            fontFamily: typography.medium,
            marginTop: 25,
            marginLeft: 4,
            includeFontPadding: false,
            color: names.length
              ? tw.color("text")
              : tw.color("on-surface-variant"),
          }}
        >
          {value}
        </ThemedText>
      </View>
      {!disabled && (
        <Icon
          name="chevron-down"
          size={18}
          style={{ marginLeft: 8, alignSelf: "center" }}
          color={tw.color("on-surface-variant")}
        />
      )}
    </Pressable>
  );
}
