import { StyleProp, ViewStyle } from "react-native";
import tw from "@/presentation/theme/lib/tailwind";
import { ThemedView } from "@/presentation/theme/components/themed-view";
import IconButton from "@/presentation/theme/components/icon-button";
import type { IconName } from "@/presentation/theme/components/icon";

export interface IconButtonGroupItem {
  icon: IconName;
  accessibilityLabel: string;
  onPress: () => void;
  disabled?: boolean;
}

interface IconButtonGroupProps {
  items: IconButtonGroupItem[];
  /** Icon size; 22 by default. */
  size?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * A few icon actions side by side in one rounded pill on the surface color,
 * e.g. + and ⋮ at the top right of a header.
 */
export default function IconButtonGroup({
  items,
  size = 22,
  style,
}: IconButtonGroupProps) {
  return (
    <ThemedView
      style={[
        tw`flex-row items-center gap-2 px-2 py-1 rounded-full bg-surface`,
        style,
      ]}
    >
      {items.map((item, index) => (
        <IconButton
          key={`${item.icon}-${index}`}
          icon={item.icon}
          size={size}
          variant="text"
          accessibilityLabel={item.accessibilityLabel}
          disabled={item.disabled}
          onPress={item.onPress}
        />
      ))}
    </ThemedView>
  );
}
