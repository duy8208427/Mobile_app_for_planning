import { useEffect, useState } from "react";
import { View, StyleSheet, ScrollView, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams } from "expo-router";
import { getPermitById, type ConstructionPermit } from "../src/data/constructionPermits";
import { colors, spacing } from "../src/theme";
import ScreenHeader from "../src/components/ScreenHeader";
import { Text } from "../src/components/Type";

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

export default function BuildingPermitDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [permit, setPermit] = useState<ConstructionPermit | undefined>();
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!id) return setLoading(false);
    getPermitById(id)
      .then(setPermit)
      .catch(() => setPermit(undefined))
      .finally(() => setLoading(false));
  }, [id]);

  return (
    <SafeAreaView edges={["bottom"]} style={styles.container} testID="building-permit-detail-screen">
      <ScreenHeader title="Chi tiết GPXD" backTestID="building-permit-detail-back" />

      <ScrollView contentContainerStyle={{ padding: spacing.lg }}>
        {loading ? (
          <ActivityIndicator color={colors.primary} />
        ) : permit ? (
          <>
            <Text style={styles.title}>{permit.title}</Text>
            <Text style={styles.permitLine}>
              GPXD: {permit.permitCode} {permit.permitDate}
            </Text>

            <View style={styles.divider} />

            <Text style={styles.sectionTitle}>Thông tin giấy phép</Text>
            <View style={styles.card}>
              <DetailRow label="Mã giấy phép" value={permit.permitCode} />
              <DetailRow label="Ngày cấp" value={permit.permitDate} />
              <DetailRow label="Trạng thái" value={permit.status || "Đã cấp phép"} />
              <DetailRow label="Loại công trình" value={permit.projectType || "—"} />
            </View>

            <Text style={styles.sectionTitle}>Chủ đầu tư và địa điểm</Text>
            <View style={styles.card}>
              <DetailRow label="Chủ đầu tư" value={permit.investor} />
              <DetailRow label="Địa điểm" value={permit.address} />
              <DetailRow label="Quận/Huyện" value={permit.district} />
            </View>

            {permit.note ? (
              <>
                <Text style={styles.sectionTitle}>Ghi chú</Text>
                <Text style={styles.note}>{permit.note}</Text>
              </>
            ) : null}
          </>
        ) : (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>Không tìm thấy giấy phép</Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  title: {
    fontSize: 22,
    fontWeight: "700",
    color: "#14231F",
    lineHeight: 28,
  },
  permitLine: {
    fontSize: 15,
    fontWeight: "600",
    color: "#17604F",
    marginTop: 8,
  },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.md },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: colors.text,
    marginBottom: spacing.sm,
    marginTop: spacing.sm,
  },
  card: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderRadius: 14,
  },
  row: { marginBottom: spacing.sm },
  rowLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.textMuted,
    marginBottom: 4,
  },
  rowValue: { fontSize: 15, color: colors.text, lineHeight: 23 },
  note: { fontSize: 15, color: colors.text, lineHeight: 22 },
  empty: { padding: spacing.xl, alignItems: "center" },
  emptyText: { color: colors.textMuted },
});
