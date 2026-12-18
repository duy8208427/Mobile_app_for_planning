import { StyleSheet, Text as RNText, TextInput as RNTextInput, type TextInputProps, type TextProps } from "react-native";

/** Each weight of Be Vietnam Pro is its own font file, so a weight is turned into a family here. */
function family(weight: unknown): string {
  const w = weight === "bold" ? 700 : Number(weight) || 400;
  if (w >= 700) return "BeVietnamPro_700Bold";
  if (w >= 600) return "BeVietnamPro_600SemiBold";
  if (w >= 500) return "BeVietnamPro_500Medium";
  return "BeVietnamPro_400Regular";
}

function withFont(style: TextProps["style"]) {
  const { fontWeight, ...flat } = StyleSheet.flatten(style) || {};
  return { fontFamily: family(fontWeight), ...flat };
}

export function Text({ style, ...rest }: TextProps) {
  return <RNText {...rest} style={withFont(style)} />;
}

export function TextInput({ style, ...rest }: TextInputProps) {
  return <RNTextInput {...rest} style={withFont(style)} />;
}
