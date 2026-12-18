import { useEffect, useState } from "react";
import { View, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { loadPermits, type ConstructionPermit } from "../src/data/constructionPermits";
import { colors, spacing } from "../src/theme";
import ScreenHeader from "../src/components/ScreenHeader";
import { Text } from "../src/components/Type";

export default function BuildingPermits() {
  const router = useRouter();
  const [items, setItems] = useState<ConstructionPermit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    loadPermits(true)
      .then(setItems)
      .catch((e: any) => setError(e?.message || "Không tải được giấy phép"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <SafeAreaView edges={["bottom"]} style={styles.container} testID="building-permits-screen">
      <ScreenHeader title="Giấy phép xây dựng" backTestID="building-permits-back" />

      <FlatList
        data={items}
        ListHeaderComponent={
          loading ? (
            <ActivityIndicator color={colors.primary} />
          ) : error ? (
            <Text style={styles.infoLine}>{error}</Text>
          ) : items.some((p) => p.isDemo) ? (
            <Text style={[styles.infoLine, { marginBottom: spacing.md }]}>
              Danh sách đang là dữ liệu mẫu để demo, sẽ thay bằng dữ liệu giấy phép thật.
            </Text>
          ) : null
        }
        ListEmptyComponent={!loading && !error ? <Text style={styles.infoLine}>Chưa có dữ liệu giấy phép.</Text> : null}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: spacing.lg }}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        renderItem={({ item }) => (
          <TouchableOpacity
            testID={`building-permit-item-${item.id}`}
            style={styles.card}
            activeOpacity={0.85}
            onPress={() =>
              router.push({ pathname: "/building-permit-detail", params: { id: item.id } })
            }
          >
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.permitLine}>
              GPXD: {item.permitCode} {item.permitDate}
            </Text>
            <Text style={styles.infoLine}>
              <Text style={styles.label}>Chủ đầu tư: </Text>
              {item.investor}
            </Text>
            <Text style={styles.infoLine}>
              <Text style={styles.label}>Địa điểm: </Text>
              {item.address}
            </Text>
            <Text style={styles.infoLine}>
              <Text style={styles.label}>Quận huyện: </Text>
              {item.district}
            </Text>
          </TouchableOpacity>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  separator: { height: 12 },
  card: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    borderRadius: 14,
  },
  title: {
    fontSize: 16,
    fontWeight: "700",
    color: "#14231F",
    lineHeight: 22,
    marginBottom: 6,
  },
  permitLine: {
    fontSize: 15,
    fontWeight: "600",
    color: "#17604F",
    marginBottom: 8,
  },
  infoLine: {
    fontSize: 14,
    color: colors.textMuted,
    lineHeight: 23,
    marginTop: 2,
  },
  label: {
    fontWeight: "700",
    color: colors.text,
  },
});
