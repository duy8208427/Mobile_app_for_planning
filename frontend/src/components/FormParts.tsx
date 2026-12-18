import type { ReactNode } from "react";
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ActivityIndicator, Switch } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, spacing } from "../theme";
import { isoInDays, type Catalog } from "../cases";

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
            <Text style={[styles.chipText, on && { color: "#fff" }]}>{o.label}</Text>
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
              <Text style={[styles.chipSmText, on && { color: "#fff" }]}>+{n} ngày</Text>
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
      <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.primary, false: colors.border }} />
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
    info: { bg: "#EFF6FF", border: "#BFDBFE", color: "#1E3A8A", icon: "information-circle-outline" },
    warn: { bg: "#FFFBEB", border: "#FDE68A", color: "#92400E", icon: "warning-outline" },
    danger: { bg: "#FEF2F2", border: "#FECACA", color: "#991B1B", icon: "alert-circle-outline" },
  }[tone];
  return (
    <View style={[styles.infoBox, { backgroundColor: map.bg, borderColor: map.border }]}>
      <Ionicons name={map.icon as any} size={16} color={map.color} />
      <Text style={[styles.infoText, { color: map.color }]}>{children}</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  label: {
    fontSize: 11,
    fontWeight: "800",
    color: colors.textMuted,
    letterSpacing: 1,
    marginTop: spacing.md,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#fff",
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: colors.text,
    borderRadius: 8,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#fff",
    maxWidth: "100%",
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 12, fontWeight: "600", color: colors.text },
  chipSm: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#fff",
  },
  chipSmText: { fontSize: 11, fontWeight: "600", color: colors.textMuted },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: spacing.md,
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#fff",
  },
  switchLabel: { fontSize: 13, fontWeight: "700", color: colors.text },
  switchHint: { fontSize: 11, color: colors.textMuted, marginTop: 2 },
  submit: { marginTop: spacing.md, paddingVertical: 13, alignItems: "center", borderRadius: 8 },
  submitText: { color: "#fff", fontWeight: "800", fontSize: 14 },
  infoBox: {
    flexDirection: "row",
    gap: 6,
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 6,
    alignItems: "flex-start",
  },
  infoText: { flex: 1, fontSize: 12, lineHeight: 17 },
  hint: { fontSize: 11, color: colors.textMuted, marginTop: 4 },
  paragraph: { fontSize: 13, color: colors.text, lineHeight: 19, marginTop: 6 },
  legalNote: { fontSize: 11, color: colors.textMuted, fontStyle: "italic", marginTop: spacing.md, lineHeight: 16 },
  ctxCard: { backgroundColor: "#F8FAFC", borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 10 },
  ctxTitle: { fontSize: 12, fontWeight: "800", color: colors.text, marginTop: 6 },
  ctxText: { fontSize: 12, color: colors.text, marginTop: 2, lineHeight: 17 },
  ctxMuted: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  panel: { marginTop: spacing.lg },
  panelTitle: { fontSize: 11, fontWeight: "800", color: colors.textMuted, letterSpacing: 1.1, marginBottom: 8 },
  actionCard: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    marginBottom: 8,
    overflow: "hidden",
  },
  actionCardOpen: { borderColor: colors.primary },
  actionHead: { flexDirection: "row", alignItems: "center", padding: 12, gap: 10 },
  actionIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "#DBEAFE",
    alignItems: "center",
    justifyContent: "center",
  },
  actionTitle: { flex: 1, fontSize: 14, fontWeight: "700", color: colors.text },
  actionBody: { paddingHorizontal: 12, paddingBottom: 14, borderTopWidth: 1, borderTopColor: colors.border },
});
