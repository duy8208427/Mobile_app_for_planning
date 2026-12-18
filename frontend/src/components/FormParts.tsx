import type { ReactNode } from "react";
import { View, StyleSheet, TouchableOpacity, ActivityIndicator, Switch } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, spacing } from "../theme";
import { isoInDays, type Catalog } from "../cases";
import { Text, TextInput } from "./Type";

export type FormProps = {
  caseData: any;
  catalog: Catalog | null;
  /** Cán bộ khu vực phụ trách xã/phường của hồ sơ (Admin). null = đang tải. */
  officers: { id: string; full_name: string }[] | null;
  submit: (payload: Record<string, any>, opts?: { confirm?: { title: string; message: string } }) => Promise<void>;
  busy: boolean;
};

// ---------------------------------------------------------------------------
// Small form primitives
// ---------------------------------------------------------------------------
export function FieldLabel({ children }: { children: ReactNode }) {
  return <Text style={styles.label}>{children}</Text>;
}

export function Input(props: React.ComponentProps<typeof TextInput> & { multilineHeight?: number }) {
  const { multilineHeight, style, ...rest } = props;
  return (
    <TextInput
      placeholderTextColor={colors.textMuted}
      {...rest}
      style={[
        styles.input,
        rest.multiline && { minHeight: multilineHeight || 80, textAlignVertical: "top" },
        style,
      ]}
    />
  );
}

export function Chips<T extends string>({
  options,
  value,
  onChange,
  testIDPrefix,
}: {
  options: { value: T; label: string }[];
  value: T | null | undefined;
  onChange: (v: T) => void;
  testIDPrefix?: string;
}) {
  return (
    <View style={styles.chips}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <TouchableOpacity
            key={o.value}
            testID={testIDPrefix ? `${testIDPrefix}-${o.value}` : undefined}
            style={[styles.chip, on && styles.chipOn]}
            onPress={() => onChange(o.value)}
          >
            <Text style={[styles.chipText, on && { color: colors.primary, fontWeight: "600" }]}>{o.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export function DateField({ value, onChange, quick }: { value: string; onChange: (v: string) => void; quick: number[] }) {
  return (
    <View>
      <Input value={value} onChangeText={onChange} placeholder="YYYY-MM-DD" autoCapitalize="none" />
      <View style={[styles.chips, { marginTop: 6 }]}>
        {quick.map((n) => {
          const iso = isoInDays(n);
          const on = iso === value;
          return (
            <TouchableOpacity key={n} style={[styles.chipSm, on && styles.chipOn]} onPress={() => onChange(iso)}>
              <Text style={[styles.chipSmText, on && { color: colors.primary, fontWeight: "600" }]}>+{n} ngày</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

export function SwitchRow({ label, value, onChange, hint }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <View style={styles.switchRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.switchLabel}>{label}</Text>
        {hint ? <Text style={styles.switchHint}>{hint}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.primary, false: colors.borderStrong }}
        thumbColor="#fff"
        {...({ activeThumbColor: "#fff" } as object)}
      />
    </View>
  );
}

export function SubmitButton({ label, onPress, busy, tone = "primary", testID }: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  tone?: "primary" | "danger" | "success";
  testID?: string;
}) {
  const bg = tone === "danger" ? colors.alert : tone === "success" ? colors.success : colors.primary;
  return (
    <TouchableOpacity
      testID={testID}
      style={[styles.submit, { backgroundColor: bg }, busy && { opacity: 0.6 }]}
      onPress={onPress}
      disabled={busy}
    >
      {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitText}>{label}</Text>}
    </TouchableOpacity>
  );
}

export function InfoBox({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warn" | "danger" }) {
  const map = {
    info: { bg: "#E3F0EB", color: "#17604F", icon: "information-circle-outline" },
    warn: { bg: "#FBF0DA", color: "#7A4B00", icon: "warning-outline" },
    danger: { bg: "#FBEAE8", color: "#B3261E", icon: "alert-circle-outline" },
  }[tone];
  return (
    <View style={[styles.infoBox, { backgroundColor: map.bg }]}>
      <Ionicons name={map.icon as any} size={16} color={map.color} />
      <Text style={[styles.infoText, { color: map.color }]}>{children}</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  label: { fontSize: 14, fontWeight: "500", color: colors.text, marginTop: spacing.md, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#fff",
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 48,
    fontSize: 16,
    color: colors.text,
    borderRadius: 10,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 44,
    justifyContent: "center",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#fff",
    maxWidth: "100%",
  },
  chipOn: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  chipText: { fontSize: 14, lineHeight: 20, fontWeight: "500", color: colors.text },
  chipSm: {
    paddingHorizontal: 12,
    minHeight: 38,
    justifyContent: "center",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#fff",
  },
  chipSmText: { fontSize: 13, fontWeight: "500", color: colors.textMuted },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: spacing.md,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  switchLabel: { fontSize: 15, fontWeight: "600", color: colors.text },
  switchHint: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  submit: { marginTop: spacing.md, minHeight: 50, justifyContent: "center", alignItems: "center", borderRadius: 10 },
  submitText: { color: "#fff", fontWeight: "600", fontSize: 16 },
  infoBox: { flexDirection: "row", gap: 8, padding: 12, borderRadius: 10, marginTop: 8, alignItems: "flex-start" },
  infoText: { flex: 1, fontSize: 14, lineHeight: 20 },
  hint: { fontSize: 13, color: colors.textMuted, marginTop: 4 },
  paragraph: { fontSize: 14, color: colors.text, lineHeight: 22, marginTop: 6 },
  legalNote: { fontSize: 13, color: colors.textMuted, marginTop: spacing.md, lineHeight: 19 },
  ctxCard: { backgroundColor: colors.soft, borderRadius: 10, padding: 12 },
  ctxTitle: { fontSize: 13, fontWeight: "700", color: colors.text, marginTop: 6 },
  ctxText: { fontSize: 13, color: colors.text, marginTop: 2, lineHeight: 20 },
  ctxMuted: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  panel: { marginTop: spacing.lg },
  panelTitle: { fontSize: 16, fontWeight: "600", color: colors.text, marginBottom: 10 },
  actionCard: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 14,
    marginBottom: 10,
    overflow: "hidden",
  },
  actionCardOpen: { borderColor: colors.primary },
  actionHead: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 15,
    paddingVertical: 12,
    minHeight: 56,
    gap: 13,
  },
  actionIcon: { width: 24, alignItems: "center" },
  actionTitle: { flex: 1, fontSize: 15, lineHeight: 21, fontWeight: "600", color: colors.text },
  actionBody: { paddingHorizontal: 15, paddingBottom: 16 },
});
