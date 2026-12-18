import { useCallback, useEffect, useState } from "react";
import { View, StyleSheet, FlatList, TouchableOpacity, RefreshControl } from "react-native";
import ScreenHeader from "../../src/components/ScreenHeader";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../../src/api";
import { colors, spacing } from "../../src/theme";
import { useRouter, type Href } from "expo-router";
import { caseDetailHref, formatDateTime } from "../../src/cases";
import { Text } from "../../src/components/Type";

export default function Notifications() {
  const router = useRouter();
  const [items, setItems] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api("/notifications");
      setItems(data);
    } catch {}
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const markAll = async () => {
    try {
      await api("/notifications/read-all", { method: "POST" });
      load();
    } catch {}
  };

  const onPress = async (item: any) => {
    if (!item.read) {
      try {
        await api(`/notifications/${item.id}/read`, { method: "POST" });
      } catch {}
    }
    if (item.related_case_id) {
      router.push(caseDetailHref(item.related_case_id));
    } else if (item.related_report_id) {
      router.push({ pathname: "/report-detail", params: { id: item.related_report_id } });
    } else if (item.related_violation_id) {
      router.push({ pathname: "/violation-detail", params: { id: item.related_violation_id } } as unknown as Href);
    } else if (item.type === "violation_alert") {
      router.push("/violations-map" as Href);
    } else {
      load();
    }
  };

  return (
    <View style={styles.container} testID="notifications-screen">
      <ScreenHeader
        title="Thông báo"
        back={false}
        right={
          <TouchableOpacity onPress={markAll} testID="mark-all-read-button" style={styles.markBtn}>
            <Text style={styles.markAll}>Đánh dấu đã đọc</Text>
          </TouchableOpacity>
        }
      />
      <FlatList
        data={items}
        keyExtractor={(i) => i.id}
        contentContainerStyle={{ padding: spacing.md }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="notifications-off-outline" size={36} color={colors.textMuted} />
            <Text style={styles.emptyText}>Chưa có thông báo nào</Text>
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            testID={`notification-item-${item.id}`}
            style={[styles.card, !item.read && styles.cardUnread]}
            onPress={() => onPress(item)}
          >
            <View style={[styles.dot, { backgroundColor: item.read ? "transparent" : colors.alert }]} />
            <View style={{ flex: 1 }}>
              <Text style={styles.itemTitle}>{item.title}</Text>
              <Text style={styles.itemBody} numberOfLines={2}>{item.body}</Text>
              <Text style={styles.itemTime}>{formatDateTime(item.created_at)}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  markBtn: { minHeight: 44, justifyContent: "center" },
  markAll: { color: "#fff", fontWeight: "500", fontSize: 14 },
  card: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  cardUnread: { backgroundColor: colors.primarySoft, borderColor: colors.primarySoft },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 7 },
  itemTitle: { fontWeight: "600", color: colors.text, fontSize: 15, lineHeight: 22 },
  itemBody: { color: colors.text, fontSize: 14, lineHeight: 21, marginTop: 2 },
  itemTime: { color: colors.textMuted, fontSize: 13, marginTop: 6 },
  empty: { alignItems: "center", padding: spacing.xl, gap: 8 },
  emptyText: { color: colors.textMuted },
});
