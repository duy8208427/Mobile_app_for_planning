import { useEffect, useState } from "react";
import { View, StyleSheet, TouchableOpacity, ScrollView, Alert } from "react-native";
import ScreenHeader from "../../src/components/ScreenHeader";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useAuth } from "../../src/auth";
import { confirmAction } from "../../src/confirm";
import { api } from "../../src/api";
import { colors, spacing } from "../../src/theme";
import { casesHref, roleLabel } from "../../src/cases";
import { Text, TextInput } from "../../src/components/Type";

export default function Profile() {
  const router = useRouter();
  const { user, logout, setUser } = useAuth();
  const [reportCount, setReportCount] = useState(0);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [province, setProvince] = useState("");
  const [district, setDistrict] = useState("");
  const [ward, setWard] = useState("");
  const [street, setStreet] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setFullName(user?.full_name || "");
    setEmail(user?.email || "");
    setPhone(user?.phone || "");
    setProvince(user?.address?.province || "");
    setDistrict(user?.address?.district || "");
    setWard(user?.address?.ward || "");
    setStreet(user?.address?.street || "");
  }, [user]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        if (user?.role === "citizen") {
          const r = await api("/reports/mine");
          setReportCount(r.length);
        } else {
          const s = await api("/cases/stats");
          setReportCount(s.total);
        }
      } catch {}
    })();
  }, [user]);

  const onLogout = async () => {
    const ok = await confirmAction("Đăng xuất", "Bạn có chắc muốn đăng xuất?");
    if (!ok) return;
    await logout();
    router.replace("/login");
  };

  const onSaveProfile = async () => {
    const normalizedName = fullName.trim();
    const normalizedEmail = email.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!normalizedName) {
      return Alert.alert("Thiếu thông tin", "Họ và tên là bắt buộc");
    }
    if (!normalizedEmail) {
      return Alert.alert("Thiếu thông tin", "Email là bắt buộc");
    }
    if (!emailRegex.test(normalizedEmail)) {
      return Alert.alert("Email không hợp lệ", "Vui lòng nhập đúng định dạng email");
    }

    setSaving(true);
    try {
      const updated = await api("/auth/profile", {
        method: "PUT",
        body: {
          full_name: normalizedName,
          email: normalizedEmail,
          phone: phone.trim(),
          address: {
            province: province.trim(),
            district: district.trim(),
            ward: ward.trim(),
            street: street.trim(),
          },
        },
      });
      setUser(updated);
      Alert.alert("Thành công", "Đã cập nhật thông tin tài khoản");
    } catch (e: any) {
      Alert.alert("Cập nhật thất bại", e?.message || "Vui lòng thử lại");
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.container} testID="profile-screen">
      <ScreenHeader title="Cá nhân" back={false} />
      <ScrollView contentContainerStyle={{ padding: spacing.md, paddingBottom: 40 }}>
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{(user?.full_name || "U").charAt(0).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{user?.full_name}</Text>
            <Text style={styles.email}>{user?.email}</Text>
            <Text style={styles.email}>
              {roleLabel(user?.role)} · {reportCount} {user?.role === "citizen" ? "phản ánh" : "hồ sơ"}
            </Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Tài khoản</Text>
        <View style={styles.menu}>
          <Row
            icon="document-text-outline"
            label="Báo cáo đã gửi"
            onPress={() => router.push(casesHref())}
            testID="menu-my-reports"
            hidden={user?.role !== "citizen"}
          />
          <Row
            icon="hammer-outline"
            label="Quyết định xử phạt của tôi"
            onPress={() => router.push(casesHref({ view: "violator" }))}
            testID="menu-my-decisions"
            hidden={user?.role !== "citizen"}
          />
          <Row
            icon="folder-open-outline"
            label={user?.role === "manager" ? "Việc được giao" : "Hồ sơ vụ việc"}
            onPress={() => router.push(casesHref())}
            testID="menu-cases"
            hidden={user?.role === "citizen"}
          />
          <Row
            icon="key-outline"
            label="Đổi mật khẩu"
            onPress={() => router.push("/change-password")}
            testID="menu-change-password"
          />
          <Row icon="notifications-outline" label="Cài đặt thông báo" onPress={() => Alert.alert("Sắp ra mắt")} testID="menu-notif-setting" />
          <Row icon="language-outline" label="Ngôn ngữ: Tiếng Việt" onPress={() => Alert.alert("Đa ngôn ngữ", "Sắp ra mắt")} testID="menu-language" />
          <Row icon="shield-checkmark-outline" label="Quyền riêng tư" onPress={() => Alert.alert("Quyền riêng tư")} testID="menu-privacy" />
        </View>

        <Text style={styles.sectionTitle}>Cập nhật thông tin</Text>
        <View style={styles.formCard}>
          <Text style={styles.label}>Họ và tên *</Text>
          <TextInput
            testID="profile-fullname-input"
            style={styles.input}
            value={fullName}
            onChangeText={setFullName}
            placeholder="Nguyễn Văn A"
            placeholderTextColor={colors.textMuted}
          />

          <Text style={styles.label}>Email đăng nhập *</Text>
          <TextInput
            testID="profile-email-input"
            style={styles.input}
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
            placeholder="email@quyhoach.vn"
            placeholderTextColor={colors.textMuted}
          />

          <Text style={styles.label}>Số điện thoại</Text>
          <TextInput
            testID="profile-phone-input"
            style={styles.input}
            keyboardType="phone-pad"
            value={phone}
            onChangeText={setPhone}
            placeholder="0901234567"
            placeholderTextColor={colors.textMuted}
          />

          <Text style={styles.label}>Tỉnh/thành phố</Text>
          <TextInput
            testID="profile-province-input"
            style={styles.input}
            value={province}
            onChangeText={setProvince}
            placeholder="TP. Hồ Chí Minh"
            placeholderTextColor={colors.textMuted}
          />

          <Text style={styles.label}>Quận/huyện</Text>
          <TextInput
            testID="profile-district-input"
            style={styles.input}
            value={district}
            onChangeText={setDistrict}
            placeholder="Quận 1"
            placeholderTextColor={colors.textMuted}
          />

          <Text style={styles.label}>Phường/xã</Text>
          <TextInput
            testID="profile-ward-input"
            style={styles.input}
            value={ward}
            onChangeText={setWard}
            placeholder="Phường Bến Nghé"
            placeholderTextColor={colors.textMuted}
          />

          <Text style={styles.label}>Số nhà, tên đường</Text>
          <TextInput
            testID="profile-street-input"
            style={styles.input}
            value={street}
            onChangeText={setStreet}
            placeholder="12 Nguyễn Huệ"
            placeholderTextColor={colors.textMuted}
          />

          <TouchableOpacity
            testID="profile-save-button"
            style={[styles.saveBtn, saving && { opacity: 0.6 }]}
            onPress={onSaveProfile}
            disabled={saving}
          >
            <Text style={styles.saveBtnText}>{saving ? "Đang lưu..." : "Lưu thông tin"}</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity testID="logout-button" style={styles.logout} onPress={onLogout}>
          <Ionicons name="log-out-outline" size={20} color={colors.alert} />
          <Text style={styles.logoutText}>Đăng xuất</Text>
        </TouchableOpacity>

        <Text style={styles.version}>QuyHoạch AI · v1.0.0</Text>
      </ScrollView>
    </View>
  );
}

function Row({
  icon,
  label,
  onPress,
  testID,
  hidden,
}: {
  icon: any;
  label: string;
  onPress: () => void;
  testID: string;
  hidden?: boolean;
}) {
  if (hidden) return null;
  return (
    <TouchableOpacity testID={testID} style={styles.row} onPress={onPress}>
      <Ionicons name={icon} size={20} color={colors.text} />
      <Text style={styles.rowLabel}>{label}</Text>
      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  label: { fontSize: 14, fontWeight: "500", color: colors.text, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 11,
    fontSize: 15,
    color: colors.text,
    marginBottom: spacing.sm,
    backgroundColor: "#fff",
    borderRadius: 10,
  },
  saveBtn: {
    marginTop: spacing.sm,
    backgroundColor: colors.primary,
    alignItems: "center",
    paddingVertical: 12,
    borderRadius: 10,
  },
  saveBtnText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  profileCard: { flexDirection: "row", alignItems: "center", gap: 14 },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: colors.primary, fontSize: 24, fontWeight: "700" },
  name: { fontSize: 18, fontWeight: "700", color: colors.text },
  email: { fontSize: 14, lineHeight: 21, color: colors.textMuted },
  formCard: { borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 15 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 15,
    minHeight: 50,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 13,
  },
  rowLabel: { flex: 1, color: colors.text, fontSize: 15, fontWeight: "500" },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: colors.text,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  menu: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
  },
  logout: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.md,
    marginTop: spacing.lg,
    borderWidth: 1,
    borderColor: colors.alert,
    gap: 8,
    borderRadius: 10,
  },
  logoutText: { color: colors.alert, fontWeight: "700" },
  version: { textAlign: "center", color: colors.textMuted, fontSize: 13, marginTop: spacing.lg },
});
