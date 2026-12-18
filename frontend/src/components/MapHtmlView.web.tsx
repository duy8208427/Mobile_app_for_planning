import { createElement, useEffect, useRef } from "react";
import { StyleProp, View, ViewStyle } from "react-native";

type Props = { html: string; style?: StyleProp<ViewStyle>; onMessage?: (data: string) => void };

// Web: same MapLibre page as the native WebView, shown in a sandboxed iframe.
export default function MapHtmlView({ html, style, onMessage }: Props) {
  const frame = useRef<HTMLIFrameElement | null>(null);
  useEffect(() => {
    if (!onMessage) return;
    const listen = (e: MessageEvent) => {
      if (e.source === frame.current?.contentWindow && typeof e.data === "string") onMessage(e.data);
    };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, [onMessage]);
  return (
    <View style={[{ flex: 1 }, style]}>
      {createElement("iframe", {
        ref: frame,
        srcDoc: html,
        title: "Bản đồ",
        sandbox: "allow-scripts",
        style: { border: 0, width: "100%", height: "100%" },
      })}
    </View>
  );
}
