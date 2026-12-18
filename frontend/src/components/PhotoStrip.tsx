import { useState } from "react";
import { Image, Modal, Pressable, ScrollView, StyleSheet, TouchableOpacity, View } from "react-native";
import { colors } from "../theme";
import { Text } from "./Type";

/** Hàng ảnh nhỏ, chạm vào để xem ảnh lớn. */
export default function PhotoStrip({ photos, label }: { photos?: (string | null | undefined)[]; label?: string }) {
  const [big, setBig] = useState<string | null>(null);
  const list = (photos || []).filter(Boolean) as string[];
  if (!list.length) return null;
  return (
    <View style={{ marginTop: 6 }}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
        {list.map((p, i) => (
          <TouchableOpacity key={i} onPress={() => setBig(p)} accessibilityLabel={`Xem ảnh ${i + 1}`}>
            <Image source={{ uri: p }} style={styles.photo} />
          </TouchableOpacity>
        ))}
      </ScrollView>
      <Modal visible={!!big} transparent animationType="fade" onRequestClose={() => setBig(null)}>
        <Pressable style={styles.backdrop} onPress={() => setBig(null)} accessibilityLabel="Đóng ảnh">
          {big ? <Image source={{ uri: big }} style={styles.big} resizeMode="contain" /> : null}
          <Text style={styles.close}>Chạm để đóng</Text>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, color: colors.textMuted },
  photo: { width: 92, height: 92, borderRadius: 10, backgroundColor: "#DFE7E3" },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.9)", alignItems: "center", justifyContent: "center", padding: 12 },
  big: { width: "100%", height: "88%" },
  close: { color: "#fff", marginTop: 8, fontSize: 14 },
});
