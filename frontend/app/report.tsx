import { useCallback, useEffect, useState } from "react";
import { View, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator, KeyboardAvoidingView, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import * as Location from "expo-location";
import { api } from "../src/api";
import { colors, spacing } from "../src/theme";
import { caseDetailHref, notify } from "../src/cases";
import PhotoPicker from "../src/components/PhotoPicker";
import SatImage from "../src/components/SatImage";
import ScreenHeader from "../src/components/ScreenHeader";
import { Text, TextInput } from "../src/components/Type";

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
      notify("Lỗi", e.message || "Gửi phản ánh thất bại");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView edges={["bottom"]} style={styles.container} testID="report-screen">
      <ScreenHeader title="Gửi phản ánh" backTestID="report-back" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.md, paddingBottom: 24 }}>
          <PhotoPicker
            label="Hình ảnh hiện trạng (tối đa 5)"
            photos={photos}
            onChange={setPhotos}
            max={5}
            testID="report-image-picker"
          />

          <Text style={styles.label}>Tọa độ điểm sai phạm (bắt buộc)</Text>
          <View style={styles.gpsCard}>
            {coords ? <SatImage lat={coords.lat} lon={coords.lng} height={120} /> : null}
            <View style={styles.gpsRow}>
              <Text style={styles.gpsText} testID="gps-text">
                {locating
                  ? "Đang lấy tọa độ GPS..."
                  : coords
                    ? `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}${
                        coords.accuracy != null ? ` (sai số ${Math.round(coords.accuracy)} m)` : ""
                      }`
                    : "Chưa có tọa độ"}
              </Text>
              <TouchableOpacity testID="get-location-btn" style={styles.gpsBtn} onPress={getLocation} disabled={locating}>
                {locating ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Text style={styles.gpsBtnText}>{coords ? "Lấy lại" : "Lấy tọa độ"}</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
          <Text style={[styles.gpsHint, !!gpsError && { color: colors.alert }]}>
            {gpsError ||
              (coords?.accuracy != null && coords.accuracy > 100
                ? "Sai số còn lớn. Hãy dùng điện thoại, đứng tại điểm sai phạm, ra chỗ thoáng rồi bấm lấy lại."
                : "Hãy đứng tại điểm sai phạm khi lấy tọa độ. Vị trí này sẽ hiện chấm đỏ trên bản đồ của cán bộ.")}
          </Text>

          <Text style={styles.label}>Người phản ánh</Text>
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
                <Text style={[styles.typeText, reporterType === t.id && { color: colors.primary, fontWeight: "600" }]}>{t.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>Tiêu đề</Text>
          <TextInput
            testID="report-title-input"
            style={styles.input}
            value={title}
            onChangeText={setTitle}
            placeholder="VD: Nhà 4 tầng xây không phép"
            placeholderTextColor={colors.textMuted}
          />

          <Text style={styles.label}>Loại vi phạm</Text>
          <View style={styles.typeRow}>
            {types.map((t) => (
              <TouchableOpacity
                key={t.id}
                testID={`type-${t.id}`}
                style={[styles.typeChip, violationType === t.id && styles.typeChipActive]}
                onPress={() => setViolationType(t.id)}
              >
                <Text style={[styles.typeText, violationType === t.id && { color: colors.primary, fontWeight: "600" }]}>
                  {t.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>Địa chỉ</Text>
          <TextInput
            testID="report-address-input"
            style={styles.input}
            value={address}
            onChangeText={setAddress}
            placeholder="VD: Số 12 Đường Lý Thường Kiệt, Phường 1, TP. Cao Lãnh"
            placeholderTextColor={colors.textMuted}
          />

          <Text style={styles.label}>Mô tả chi tiết</Text>
          <TextInput
            testID="report-description-input"
            style={[styles.input, { height: 120, textAlignVertical: "top" }]}
            value={description}
            onChangeText={setDescription}
            placeholder="Mô tả tình hình vi phạm, thời gian phát hiện..."
            placeholderTextColor={colors.textMuted}
            multiline
          />
        </ScrollView>
        <View style={styles.footer}>
          <TouchableOpacity
            testID="report-submit-button"
            style={[styles.submit, submitting && { opacity: 0.6 }]}
            onPress={onSubmit}
            disabled={submitting}
          >
            {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitText}>Gửi phản ánh</Text>}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 48,
    fontSize: 16,
    color: colors.text,
  },
  typeRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  typeChip: {
    flexGrow: 1,
    flexBasis: "47%",
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
  },
  typeChipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  typeText: { color: colors.text, fontWeight: "500", fontSize: 14 },
  gpsCard: { borderWidth: 1, borderColor: colors.border, borderRadius: 14, overflow: "hidden" },
  gpsRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 14 },
  gpsText: { flex: 1, color: colors.text, fontSize: 14, fontWeight: "500" },
  gpsBtn: { minHeight: 50, minWidth: 80, paddingHorizontal: 14, alignItems: "center", justifyContent: "center" },
  gpsBtnText: { color: colors.primary, fontSize: 15, fontWeight: "600" },
  gpsHint: { color: colors.textMuted, fontSize: 13, lineHeight: 19, marginTop: 6 },
  footer: { paddingHorizontal: spacing.md, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.border },
  submit: { backgroundColor: colors.primary, minHeight: 50, alignItems: "center", justifyContent: "center", borderRadius: 10 },
  submitText: { color: "#fff", fontWeight: "600", fontSize: 16 },
  container: { flex: 1, backgroundColor: colors.bg },
  label: { fontSize: 14, fontWeight: "500", color: colors.text, marginTop: spacing.md, marginBottom: 6 },
});
