import { useEffect, useState, useCallback } from "react";
import { View, StyleSheet, FlatList, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../src/api";
import { colors, spacing } from "../src/theme";
import { formatDate } from "../src/cases";
import ScreenHeader from "../src/components/ScreenHeader";
import { Text, TextInput } from "../src/components/Type";

export default function Legal() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [docs, setDocs] = useState<any[]>([]);

  const load = useCallback(async (search?: string) => {
    try {
      const data = await api(`/legal${search ? `?q=${encodeURIComponent(search)}` : ""}`, { auth: false });
      setDocs(data);
    } catch {}
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <SafeAreaView edges={["bottom"]} style={styles.container} testID="legal-screen">
      <ScreenHeader title="Văn bản pháp luật" backTestID="legal-back" />

      <View style={styles.searchWrap}>
        <Ionicons name="search" size={18} color={colors.textMuted} />
        <TextInput
          testID="legal-search-input"
          style={styles.searchInput}
          placeholder="Tìm kiếm luật, nghị định, thông tư..."
          placeholderTextColor={colors.textMuted}
          value={q}
          onChangeText={setQ}
          onSubmitEditing={() => load(q)}
          returnKeyType="search"
        />
        {q.length > 0 && (
          <TouchableOpacity onPress={() => { setQ(""); load(""); }} testID="legal-clear">
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      <FlatList
        data={docs}
        keyExtractor={(i) => i.id}
        contentContainerStyle={{ padding: spacing.lg }}
        ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
        renderItem={({ item }) => (
          <TouchableOpacity
            testID={`legal-item-${item.id}`}
            style={styles.card}
            onPress={() => router.push({ pathname: "/legal-detail", params: { id: item.id } })}
          >
            <View style={styles.cardTop}>
              <View style={styles.codeBadge}>
                <Text style={styles.codeText}>{item.category}</Text>
              </View>
              <Text style={styles.codeMain}>{item.code}</Text>
            </View>
            <Text style={styles.cardTitle}>{item.title}</Text>
            <Text style={styles.cardSummary} numberOfLines={2}>{item.summary}</Text>
            <View style={styles.cardFoot}>
              <Text style={styles.cardMeta}>{item.issuer}</Text>
              <Text style={styles.cardMeta}>{formatDate(item.issued_date)}</Text>
            </View>
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          <View style={{ padding: spacing.xl, alignItems: "center" }}>
            <Text style={{ color: colors.textMuted }}>Không tìm thấy văn bản</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    margin: spacing.lg,
    paddingHorizontal: 12,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    gap: 8,
    borderRadius: 10,
  },
  searchInput: { flex: 1, paddingVertical: 12, color: colors.text, fontSize: 15 },
  card: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    borderRadius: 14,
  },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 },
  codeBadge: { backgroundColor: "#E3F0EB", paddingHorizontal: 8, paddingVertical: 2 },
  codeText: { color: colors.primary, fontSize: 13, fontWeight: "700" },
  codeMain: { color: colors.textMuted, fontSize: 13, fontWeight: "600" },
  cardTitle: { color: colors.text, fontWeight: "700", fontSize: 15 },
  cardSummary: { color: colors.textMuted, marginTop: 4, fontSize: 14, lineHeight: 21 },
  cardFoot: { flexDirection: "row", justifyContent: "space-between", marginTop: 8 },
  cardMeta: { color: colors.textMuted, fontSize: 13 },
});
