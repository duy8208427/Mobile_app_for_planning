import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../src/api";
import { colors, spacing } from "../src/theme";
import ScreenHeader from "../src/components/ScreenHeader";
import { Text } from "../src/components/Type";

type AdministrativeProcedureDetail = {
  id: string;
  title: string;
  category: string;
  order: number;
  content?: string | null;
  required_documents?: string[];
  processing_time?: string;
  fee?: string;
  receiving_agency?: string;
  legal_basis?: string[];
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.sectionCard}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

export default function AdministrativeProcedureDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [detail, setDetail] = useState<AdministrativeProcedureDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;
    const loadDetail = async () => {
      if (!id) {
        setError("Thiếu mã thủ tục");
        setLoading(false);
        return;
      }
      setLoading(true);
      setError("");
      try {
        const data = await api(`/administrative-procedures/${id}`);
        if (!mounted) return;
        setDetail(data as AdministrativeProcedureDetail);
      } catch (e: any) {
        if (!mounted) return;
        setError(e?.message || "Không tải được chi tiết thủ tục");
        setDetail(null);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    loadDetail();
    return () => {
      mounted = false;
    };
  }, [id]);

  return (
    <SafeAreaView edges={["bottom"]} style={styles.container} testID="administrative-procedure-detail-screen">
      <ScreenHeader title="Chi tiết thủ tục" backTestID="administrative-procedure-detail-back" />

      {loading ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={styles.stateText}>Đang tải chi tiết...</Text>
        </View>
      ) : error || !detail ? (
        <View style={styles.centerState}>
          <Ionicons name="alert-circle-outline" size={26} color={colors.alert} />
          <Text style={styles.stateText}>{error || "Không tìm thấy thủ tục"}</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.topCard}>
            <Text style={styles.categoryText}>{detail.category}</Text>
            <Text style={styles.titleText}>{detail.title}</Text>
            {detail.content ? <Text style={styles.summaryText}>{detail.content}</Text> : null}
          </View>

          <Section title="Hồ sơ cần nộp">
            {(detail.required_documents && detail.required_documents.length > 0
              ? detail.required_documents
              : ["Đang cập nhật"]).map((item, idx) => (
              <View key={`${item}-${idx}`} style={styles.bulletRow}>
                <Text style={styles.bullet}>•</Text>
                <Text style={styles.bulletText}>{item}</Text>
              </View>
            ))}
          </Section>

          <Section title="Thời hạn xử lý">
            <Text style={styles.infoText}>{detail.processing_time || "Đang cập nhật"}</Text>
          </Section>

          <Section title="Lệ phí">
            <Text style={styles.infoText}>{detail.fee || "Đang cập nhật"}</Text>
          </Section>

          <Section title="Cơ quan tiếp nhận">
            <Text style={styles.infoText}>{detail.receiving_agency || "Đang cập nhật"}</Text>
          </Section>

          <Section title="Căn cứ pháp lý">
            {(detail.legal_basis && detail.legal_basis.length > 0 ? detail.legal_basis : ["Đang cập nhật"]).map(
              (item, idx) => (
                <View key={`${item}-${idx}`} style={styles.bulletRow}>
                  <Text style={styles.bullet}>•</Text>
                  <Text style={styles.bulletText}>{item}</Text>
                </View>
              )
            )}
          </Section>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, paddingBottom: spacing.xl },
  topCard: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#DFE7E3",
    borderRadius: 14,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  categoryText: { color: "#17604F", fontWeight: "700", fontSize: 13, marginBottom: 6 },
  titleText: { color: "#14231F", fontSize: 19, fontWeight: "700", lineHeight: 26 },
  summaryText: { color: "#53645E", marginTop: 8, lineHeight: 23 },
  sectionCard: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#DFE7E3",
    borderRadius: 14,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  sectionTitle: { color: "#14231F", fontWeight: "600", fontSize: 16, marginBottom: 6 },
  bulletRow: { flexDirection: "row", alignItems: "flex-start", marginTop: 4 },
  bullet: { color: "#14231F", marginRight: 8, lineHeight: 23 },
  bulletText: { color: "#53645E", flex: 1, lineHeight: 23 },
  infoText: { color: "#53645E", lineHeight: 23 },
  centerState: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: spacing.lg },
  stateText: { color: colors.textMuted, textAlign: "center" },
});
