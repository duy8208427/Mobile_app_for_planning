import { StyleProp, ViewStyle } from "react-native";
import { WebView } from "react-native-webview";

type Props = { html: string; style?: StyleProp<ViewStyle>; onMessage?: (data: string) => void };

// Native (Android/iOS): render the self-contained MapLibre page in a WebView.
// The web build uses MapHtmlView.web.tsx, since react-native-webview has no web support.
export default function MapHtmlView({ html, style, onMessage }: Props) {
  return (
    <WebView
      originWhitelist={["*"]}
      source={{ html }}
      style={[{ flex: 1 }, style]}
      onMessage={(e) => onMessage?.(e.nativeEvent.data)}
    />
  );
}
