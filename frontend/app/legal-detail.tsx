import { useEffect, useState } from "react";
import { View, StyleSheet, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams } from "expo-router";
import { api } from "../src/api";
import { colors, spacing } from "../src/theme";
import { formatDate } from "../src/cases";
import ScreenHeader from "../src/components/ScreenHeader";
import { Text } from "../src/components/Type";

export default function LegalDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [doc, setDoc] = useState<any>(null);

  useEffect(() => {
    if (id) api(`/legal/${id}`, { auth: false }).then(setDoc).catch(() => {});
  }, [id]);

  return (
    <SafeAreaView edges={["bottom"]} style={styles.container}>
      <ScreenHeader title="Chi tiết văn bản" />
      <ScrollView contentContainerStyle={{ padding: spacing.lg }}>
        {doc && (
          <>
            <View style={styles.codeBadge}>
              <Text style={styles.codeText}>{doc.category}</Text>
            </View>
            <Text style={styles.code}>{doc.code}</Text>
            <Text style={styles.title}>{doc.title}</Text>
            <View style={styles.metaRow}>
              <Text style={styles.meta}>Cơ quan: {doc.issuer}</Text>
              <Text style={styles.meta}>Ngày: {formatDate(doc.issued_date)}</Text>
            </View>
            <View style={styles.divider} />
            <Text style={styles.sectionTitle}>Tóm tắt</Text>
            <Text style={styles.body}>{doc.summary}</Text>
            <Text style={styles.sectionTitle}>Nội dung</Text>
            <Text style={styles.body}>{doc.content}</Text>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  codeBadge: { alignSelf: "flex-start", backgroundColor: "#E3F0EB", paddingHorizontal: 10, paddingVertical: 4 },
  codeText: { color: colors.primary, fontSize: 13, fontWeight: "700" },
  code: { color: colors.textMuted, marginTop: 8, fontWeight: "600" },
  title: { fontSize: 22, fontWeight: "700", color: colors.text, marginTop: 4 },
  metaRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 12 },
  meta: { color: colors.textMuted, fontSize: 13 },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.md },
  sectionTitle: { fontSize: 16, fontWeight: "600", color: colors.text, marginTop: spacing.md, marginBottom: 6 },
  body: { color: colors.text, fontSize: 15, lineHeight: 22 },
});
