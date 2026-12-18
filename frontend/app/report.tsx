import { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { api } from "../src/api";
import { colors, spacing } from "../src/theme";
import { caseDetailHref, notify } from "../src/cases";
import PhotoPicker from "../src/components/PhotoPicker";

export default function ReportScreen() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [address, setAddress] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number; accuracy: number | null } | null>(null);
  const [locating, setLocating] = useState(false);
  const [gpsError, setGpsError] = useState("");
  const [reporterType, setReporterType] = useState<"citizen" | "hamlet">("citizen");
  const [photos, setPhotos] = useState<string[]>([]);
  const [violationType, setViolationType] = useState("construction");
  const [submitting, setSubmitting] = useState(false);

  const types = [
    { id: "construction", label: "Xây dựng trái phép" },
    { id: "encroachment", label: "Lấn chiếm" },
    { id: "zoning", label: "Sai quy hoạch" },
    { id: "other", label: "Khác" },
  ];

  // Tọa độ phải lấy từ điện thoại tại điểm báo cáo, không cho nhập tay.
  const getLocation = useCallback(async () => {
    setLocating(true);
    setGpsError("");
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== "granted") {
        setGpsError("Chưa được phép dùng vị trí. Hãy bật quyền vị trí cho ứng dụng rồi bấm lấy lại tọa độ.");
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setCoords({ lat: loc.coords.latitude, lng: loc.coords.longitude, accuracy: loc.coords.accuracy ?? null });
    } catch {
      setGpsError("Không lấy được tọa độ. Hãy bật định vị, ra chỗ thoáng rồi bấm lấy lại.");
    } finally {
      setLocating(false);
    }
  }, []);

  useEffect(() => {
    getLocation();
  }, [getLocation]);

  const onSubmit = async () => {
    if (!title || !description || !address) {
      return notify("Thiếu thông tin", "Vui lòng nhập tiêu đề, mô tả và địa chỉ");
    }
    if (!coords) {
      return notify("Thiếu tọa độ", "Phải lấy tọa độ GPS của điện thoại tại điểm sai phạm rồi mới gửi được.");
    }
    setSubmitting(true);
    try {
      const created = await api("/reports", {
        method: "POST",
        body: {
          title,
          description,
          address,
          latitude: coords.lat,
          longitude: coords.lng,
          gps_accuracy: coords.accuracy,
          reporter_type: reporterType,
          image_base64: photos[0] || null,
          images: photos.slice(1),
          violation_type: violationType,
        },
      });
      if (created?.case_id) {
        router.replace(caseDetailHref(created.case_id));
      } else {
        router.back();
      }
      notify("Đã gửi phản ánh", "Phản ánh đã được tiếp nhận. Bạn có thể theo dõi tiến độ xử lý hồ sơ.");
    } catch (e: any) {
      notify("Lỗi", e.message || "Gửi báo cáo thất bại");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} testID="report-screen">
      <View style={styles.header}>
        <TouchableOpacity testID="report-back" onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Báo cáo vi phạm</Text>
        <View style={{ width: 36 }} />
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 40 }}>
          <Text style={styles.label}>NGƯỜI PHẢN ÁNH</Text>
          <View style={styles.typeRow}>
            {(
              [
                { id: "citizen", label: "Người dân" },
                { id: "hamlet", label: "Ấp" },
              ] as const
            ).map((t) => (
              <TouchableOpacity
                key={t.id}
                testID={`reporter-${t.id}`}
                style={[styles.typeChip, reporterType === t.id && styles.typeChipActive]}
                onPress={() => setReporterType(t.id)}
              >
                <Text style={[styles.typeText, reporterType === t.id && { color: "#fff" }]}>{t.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>TIÊU ĐỀ</Text>
          <TextInput
            testID="report-title-input"
            style={styles.input}
            value={title}
            onChangeText={setTitle}
            placeholder="VD: Nhà 4 tầng xây không phép"
            placeholderTextColor={colors.textMuted}
          />

          <Text style={styles.label}>LOẠI VI PHẠM</Text>
          <View style={styles.typeRow}>
            {types.map((t) => (
              <TouchableOpacity
                key={t.id}
                testID={`type-${t.id}`}
                style={[styles.typeChip, violationType === t.id && styles.typeChipActive]}
                onPress={() => setViolationType(t.id)}
              >
                <Text style={[styles.typeText, violationType === t.id && { color: "#fff" }]}>
                  {t.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>ĐỊA CHỈ</Text>
          <TextInput
            testID="report-address-input"
            style={styles.input}
            value={address}
            onChangeText={setAddress}
            placeholder="VD: Số 12 Đường Lý Thường Kiệt, Phường 1, TP. Cao Lãnh"
            placeholderTextColor={colors.textMuted}
          />

          <Text style={styles.label}>TỌA ĐỘ ĐIỂM SAI PHẠM (BẮT BUỘC)</Text>
          <TouchableOpacity testID="get-location-btn" style={styles.gpsBtn} onPress={getLocation} disabled={locating}>
            {locating ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Ionicons name="locate" size={18} color={colors.primary} />
            )}
            <Text style={styles.gpsText} testID="gps-text">
              {locating
                ? "Đang lấy tọa độ GPS..."
                : coords
                  ? `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}${
                      coords.accuracy != null ? ` (sai số ${Math.round(coords.accuracy)} m)` : ""
                    } · Lấy lại`
                  : "Lấy tọa độ GPS hiện tại"}
            </Text>
          </TouchableOpacity>
          <Text style={[styles.gpsHint, !!gpsError && { color: colors.alert }]}>
            {gpsError ||
              (coords?.accuracy != null && coords.accuracy > 100
                ? "Sai số còn lớn. Hãy dùng điện thoại, đứng tại điểm sai phạm, ra chỗ thoáng rồi bấm lấy lại."
                : "Hãy đứng tại điểm sai phạm khi lấy tọa độ. Vị trí này sẽ hiện chấm đỏ trên bản đồ của cán bộ.")}
          </Text>

          <PhotoPicker
            label="HÌNH ẢNH HIỆN TRẠNG (TỐI ĐA 5)"
            photos={photos}
            onChange={setPhotos}
            max={5}
            testID="report-image-picker"
          />

          <Text style={styles.label}>MÔ TẢ CHI TIẾT</Text>
          <TextInput
            testID="report-description-input"
            style={[styles.input, { height: 120, textAlignVertical: "top" }]}
            value={description}
            onChangeText={setDescription}
            placeholder="Mô tả tình hình vi phạm, thời gian phát hiện..."
            placeholderTextColor={colors.textMuted}
            multiline
          />

          <TouchableOpacity
            testID="report-submit-button"
            style={[styles.submit, submitting && { opacity: 0.6 }]}
            onPress={onSubmit}
            disabled={submitting}
          >
            {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitText}>Gửi báo cáo</Text>}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: "#fff",
  },
  backBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 16, fontWeight: "800", color: colors.text },
  label: { fontSize: 11, fontWeight: "800", color: colors.textMuted, letterSpacing: 1, marginTop: spacing.md, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#fff",
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.text,
  },
  typeRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  typeChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
  },
  typeChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  typeText: { color: colors.text, fontWeight: "600", fontSize: 12 },
  gpsBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: spacing.sm,
  },
  gpsText: { color: colors.text, fontSize: 13 },
  gpsHint: { color: colors.textMuted, fontSize: 12, marginTop: 4, lineHeight: 17 },
  submit: {
    marginTop: spacing.lg,
    backgroundColor: colors.primary,
    paddingVertical: 14,
    alignItems: "center",
  },
  submitText: { color: "#fff", fontWeight: "800", fontSize: 15 },
});
