import { Alert, Platform, type AlertButton } from "react-native";

/**
 * react-native-web ships Alert.alert as an empty function, so on web every
 * confirmation and error alert silently did nothing (plans/app-en-web.md).
 * This maps it to the browser's own dialogs:
 * - zero or one button: window.alert, then that button's onPress;
 * - two or more: window.confirm. OK runs the last button that isn't
 *   "cancel", Cancel runs the "cancel" button (or the first one).
 * Three-way alerts lose their middle option on web; none use one today.
 */
const webAlert = (
  title: string,
  message?: string,
  buttons?: AlertButton[],
) => {
  const text = [title, message].filter(Boolean).join("\n\n");
  if (!buttons || buttons.length <= 1) {
    window.alert(text);
    buttons?.[0]?.onPress?.();
    return;
  }
  const cancel =
    buttons.find((button) => button.style === "cancel") ?? buttons[0];
  const confirm =
    [...buttons].reverse().find((button) => button !== cancel) ??
    buttons[buttons.length - 1];
  if (window.confirm(text)) confirm.onPress?.();
  else cancel.onPress?.();
};

export const installWebAlert = () => {
  if (Platform.OS !== "web") return;
  Alert.alert = webAlert as typeof Alert.alert;
};
