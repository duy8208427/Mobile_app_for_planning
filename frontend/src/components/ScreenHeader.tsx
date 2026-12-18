import type { ReactNode } from "react";
import { StyleSheet, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../theme";
import { Text } from "./Type";

/** Dark green bar with a back button. `back={false}` on tab screens. */
export default function ScreenHeader({ title, backTestID, back = true, right }: {
  title: string;
  backTestID?: string;
  back?: boolean;
  right?: ReactNode;
}) {
  const router = useRouter();
  const { top } = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingTop: top + 6 }]}>
      {back ? (
        <TouchableOpacity
          testID={backTestID}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          style={styles.back}
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)"))}
        >
          <Ionicons name="chevron-back" size={22} color="#fff" />
        </TouchableOpacity>
      ) : (
        <View style={{ width: 16 }} />
      )}
      <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
        {title}
      </Text>
      {right}
    </View>
  );
}

/** Taller bar for a home tab: small line above, large line below, logo on the right. */
export function HomeHeader({ over, title }: { over: string; title: string }) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={[styles.home, { paddingTop: top + 16 }]}>
      <View style={{ flex: 1 }}>
        <Text style={styles.over} numberOfLines={1}>
          {over}
        </Text>
        <Text style={styles.big} numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
      </View>
      <BrandMark />
    </View>
  );
}

/** The only place the app draws its logo. */
export function BrandMark({ size = 42 }: { size?: number }) {
  return (
    <View style={[styles.mark, { width: size, height: size, borderRadius: size * 0.26 }]}>
      <Ionicons name="map-outline" size={size * 0.52} color="#fff" />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", backgroundColor: colors.header, paddingBottom: 6, paddingRight: 16, minHeight: 56 },
  back: { width: 48, height: 44, alignItems: "center", justifyContent: "center" },
  title: { flex: 1, color: "#fff", fontSize: 17, fontWeight: "600" },
  home: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.header, paddingHorizontal: 16, paddingBottom: 16 },
  over: { color: colors.headerMuted, fontSize: 14 },
  big: { color: "#fff", fontSize: 22, lineHeight: 30, fontWeight: "700", marginTop: 1 },
  mark: { backgroundColor: "#1F5A4C", alignItems: "center", justifyContent: "center" },
});
