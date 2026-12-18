import { useState } from "react";
import { View, StyleSheet, TouchableOpacity, KeyboardAvoidingView, Platform, Alert, ScrollView } from "react-native";
import { Link, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../src/auth";
import { colors, spacing } from "../src/theme";
import { Text, TextInput } from "../src/components/Type";
import { BrandMark } from "../src/components/ScreenHeader";

const ACCOUNTS = [
  {
    email: "citizen@quyhoach.vn",
    password: "Citizen@123",
    label: "Nguyễn Văn An — Người dân",
  },
  {
    email: "manager@quyhoach.vn",
    password: "Manager@123",
    label: "Phạm Văn Thực — Cán bộ khu vực",
  },
  {
    email: "admin@quyhoach.vn",
    password: "Admin@123",
    label: "Trần Văn Quản — Admin",
  },
] as const;

function showNotice(title: string, message: string) {
  if (Platform.OS !== "web") {
    Alert.alert(title, message);
  }
}

export default function Login() {
  const router = useRouter();
  const { login } = useAuth();
  const [email, setEmail] = useState<string>(ACCOUNTS[0].email);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [other, setOther] = useState(false);
  const [typedEmail, setTypedEmail] = useState("");
  const [typedPassword, setTypedPassword] = useState("");

  const selected = ACCOUNTS.find((a) => a.email === email) ?? ACCOUNTS[0];

  const onSubmit = async () => {
    setError("");
    if (other && (!typedEmail.trim() || !typedPassword)) {
      setError("Nhập email và mật khẩu.");
      return;
    }
    setLoading(true);
    try {
      await login(other ? typedEmail.trim() : selected.email, other ? typedPassword : selected.password);
      router.replace("/(tabs)");
    } catch (e: any) {
      const msg = e.message || "Vui lòng thử lại";
      setError(msg);
      showNotice("Đăng nhập thất bại", msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.brand}>
            <BrandMark size={52} />
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>QuyHoạch AI</Text>
              <Text style={styles.subtitle}>Quản lý quy hoạch và trật tự xây dựng</Text>
            </View>
          </View>

          <View style={styles.formCard}>
            <Text style={styles.label}>Tài khoản</Text>
            {other ? (
              <>
                <TextInput
                  testID="login-other-email"
                  style={styles.input}
                  value={typedEmail}
                  onChangeText={setTypedEmail}
                  placeholder="Email"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="none"
                  autoComplete="email"
                  keyboardType="email-address"
                />
                <TextInput
                  testID="login-other-password"
                  style={styles.input}
                  value={typedPassword}
                  onChangeText={setTypedPassword}
                  placeholder="Mật khẩu"
                  placeholderTextColor={colors.textMuted}
                  autoComplete="current-password"
                  secureTextEntry
                  onSubmitEditing={onSubmit}
                />
              </>
            ) : (
            <TouchableOpacity
              testID="login-email-input"
              style={styles.select}
              onPress={() => setOpen((v) => !v)}
              accessibilityRole="combobox"
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.selectLabel}>{selected.label}</Text>
                <Text style={styles.selectEmail}>{selected.email}</Text>
              </View>
              <Ionicons name={open ? "chevron-up" : "chevron-down"} size={18} color={colors.textMuted} />
            </TouchableOpacity>
            )}
            {open && !other
              ? ACCOUNTS.map((acc) => (
                  <TouchableOpacity
                    key={acc.email}
                    testID={`login-account-${acc.email}`}
                    style={[
                      styles.option,
                      acc.email === selected.email && styles.optionActive,
                    ]}
                    onPress={() => {
                      setEmail(acc.email);
                      setOpen(false);
                      if (error) setError("");
                    }}
                  >
                    <Text style={styles.selectLabel}>{acc.label}</Text>
                    <Text style={styles.selectEmail}>{acc.email}</Text>
                  </TouchableOpacity>
                ))
              : null}
            {error ? (
              <Text testID="login-error" style={styles.error}>
                {error}
              </Text>
            ) : null}
            <TouchableOpacity
              testID="login-submit-button"
              style={[styles.btn, loading && { opacity: 0.6 }]}
              onPress={onSubmit}
              disabled={loading}
            >
              <Text style={styles.btnText}>{loading ? "Đang xử lý..." : "Đăng nhập"}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="login-toggle-other"
              style={styles.otherBtn}
              onPress={() => {
                setOther((v) => !v);
                setError("");
              }}
            >
              <Text style={styles.link}>{other ? "Dùng tài khoản demo" : "Tài khoản khác (email, mật khẩu)"}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>Chưa có tài khoản? </Text>
            <Link href="/register" testID="goto-register-link">
              <Text style={[styles.link, { color: "#fff" }]}>Đăng ký ngay</Text>
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.header },
  scroll: { flexGrow: 1, justifyContent: "center", padding: spacing.md, width: "100%", maxWidth: 480, alignSelf: "center" },
  brand: { flexDirection: "row", alignItems: "center", gap: 14, marginBottom: 24 },
  title: { fontSize: 24, lineHeight: 32, fontWeight: "700", color: "#fff" },
  subtitle: { fontSize: 14, lineHeight: 21, color: colors.headerMuted },
  formCard: { backgroundColor: colors.surface, borderRadius: 16, padding: 20 },
  otherBtn: { alignItems: "center", justifyContent: "center", minHeight: 44, marginTop: 8 },
  btn: {
    backgroundColor: colors.primary,
    minHeight: 50,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.sm,
    borderRadius: 10,
  },
  btnText: { color: "#fff", fontWeight: "600", fontSize: 16 },
  footerText: { color: colors.headerMuted },
  label: { fontSize: 14, fontWeight: "500", color: colors.text, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    marginBottom: spacing.sm,
    backgroundColor: "#fff",
    fontSize: 15,
    color: colors.text,
    borderRadius: 10,
  },
  select: {
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    marginBottom: spacing.sm,
    backgroundColor: "#fff",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 10,
  },
  selectLabel: { fontSize: 15, color: colors.text, fontWeight: "600" },
  selectEmail: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  option: {
    borderWidth: 1,
    borderColor: colors.border,
    borderTopWidth: 0,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    backgroundColor: "#fff",
    borderRadius: 10,
  },
  optionActive: { backgroundColor: "#E3F0EB" },
  error: {
    color: colors.alert,
    fontSize: 14,
    marginBottom: spacing.sm,
    backgroundColor: "#FBEAE8",
    borderWidth: 1,
    borderColor: "#F0C7C3",
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
    borderRadius: 10,
  },
  footer: { flexDirection: "row", justifyContent: "center", marginTop: spacing.lg },
  link: { color: colors.primary, fontWeight: "700" },
});
