import { useState } from "react";
import { View, StyleSheet, TouchableOpacity, Alert, ScrollView, KeyboardAvoidingView, Platform } from "react-native";
import { Link, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../src/auth";
import { colors, spacing } from "../src/theme";
import { Text, TextInput } from "../src/components/Type";

function showNotice(title: string, message: string) {
  if (Platform.OS !== "web") {
    Alert.alert(title, message);
  }
}

export default function Register() {
  const router = useRouter();
  const { register } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const onSubmit = async () => {
    if (!email || !password || !fullName) {
      const msg = "Vui lòng nhập đầy đủ";
      setError(msg);
      showNotice("Thiếu thông tin", msg);
      return;
    }
    if (password.length < 6) {
      const msg = "Mật khẩu cần ít nhất 6 ký tự";
      setError(msg);
      showNotice("Mật khẩu yếu", msg);
      return;
    }
    setError("");
    setLoading(true);
    try {
      await register(email.trim(), password, fullName, phone);
      router.replace("/(tabs)");
    } catch (e: any) {
      const msg = e.message || "Vui lòng thử lại";
      setError(msg);
      showNotice("Đăng ký thất bại", msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>Tạo tài khoản</Text>
          <Text style={styles.subtitle}>Để gửi phản ánh và theo dõi tiến độ xử lý</Text>

          <View style={styles.formCard}>
            <Text style={styles.label}>Họ và tên</Text>
            <TextInput
              testID="register-fullname-input"
              style={styles.input}
              value={fullName}
              onChangeText={setFullName}
              placeholder="Nguyễn Văn A"
              placeholderTextColor={colors.textMuted}
            />

            <Text style={styles.label}>Email</Text>
            <TextInput
              testID="register-email-input"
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
              testID="register-phone-input"
              style={styles.input}
              keyboardType="phone-pad"
              value={phone}
              onChangeText={setPhone}
              placeholder="0901234567"
              placeholderTextColor={colors.textMuted}
            />

            <Text style={styles.label}>Mật khẩu</Text>
            <TextInput
              testID="register-password-input"
              style={styles.input}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              placeholder="••••••••"
              placeholderTextColor={colors.textMuted}
            />

            {error ? (
              <Text testID="register-error" style={styles.error}>
                {error}
              </Text>
            ) : null}

            <TouchableOpacity
              testID="register-submit-button"
              style={[styles.btn, loading && { opacity: 0.6 }]}
              onPress={onSubmit}
              disabled={loading}
            >
              <Text style={styles.btnText}>{loading ? "Đang xử lý..." : "Đăng ký"}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>Đã có tài khoản? </Text>
            <Link href="/login" testID="goto-login-link">
              <Text style={[styles.link, { color: "#fff" }]}>Đăng nhập</Text>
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
  title: { fontSize: 28, fontWeight: "700", color: "#fff" },
  subtitle: { color: colors.headerMuted, marginTop: 4, marginBottom: spacing.lg },
  formCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    borderRadius: 14,
  },
  label: { fontSize: 14, fontWeight: "500", color: colors.text, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.text,
    marginBottom: spacing.md,
    backgroundColor: "#fff",
    borderRadius: 10,
  },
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
  btn: { backgroundColor: colors.primary, paddingVertical: 14, alignItems: "center", marginTop: spacing.sm, borderRadius: 10 },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  footer: { flexDirection: "row", justifyContent: "center", marginTop: spacing.lg },
  footerText: { color: colors.headerMuted },
  link: { color: colors.primary, fontWeight: "700" },
});
