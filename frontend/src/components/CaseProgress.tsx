import { View, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../theme";
import StatusPill, { caseTone } from "./StatusPill";
import { FINAL_STATUSES, PHASE_SHORT, daysUntil, deadlineText, formatDate, formatDateTime } from "../cases";
import { Text } from "./Type";

/** 4-phase progress bar with the current phase highlighted. */
export function PhaseBar({ phase, status }: { phase?: number; status?: string }) {
  const current = phase || 1;
  const final = FINAL_STATUSES.includes(status || "");
  const closedEarly = status === "khong_vi_pham";
  return (
    <View>
      <View style={styles.barRow}>
        {[1, 2, 3, 4].map((p) => {
          const done = final ? p <= current : p < current;
          const active = !final && p === current;
          return (
            <View key={p} style={{ flex: 1 }}>
              <View
                style={[
                  styles.seg,
                  done && { backgroundColor: closedEarly ? colors.textMuted : colors.stageDone },
                  active && { backgroundColor: colors.primary },
                ]}
              />
              <View style={styles.barLabelRow}>
                {done ? <Ionicons name="checkmark" size={13} color={colors.primary} /> : null}
                <Text style={[styles.barLabel, active && { color: colors.text, fontWeight: "600" }]} numberOfLines={1}>
                  {PHASE_SHORT[p]}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

type HeaderProps = {
  code?: string;
  title?: string;
  statusLabel?: string;
  status?: string;
  step?: number;
  phase?: number;
  phaseLabel?: string;
  deadline?: string | null;
  overdue?: boolean;
};

export function CaseHeader(p: HeaderProps) {
  const final = FINAL_STATUSES.includes(p.status || "");
  const days = daysUntil(p.deadline);
  return (
    <View>
      <Text style={styles.meta}>
        {p.code || "Hồ sơ"} · Bước {p.step || 1}/16
      </Text>
      {p.title ? <Text style={styles.title}>{p.title}</Text> : null}
      <View style={{ marginTop: 8 }}>
        <StatusPill label={p.statusLabel} tone={caseTone(p.status)} />
      </View>
      {p.deadline && !final ? (
        <View style={styles.deadlineRow}>
          <Ionicons name="time-outline" size={16} color={p.overdue ? colors.alert : colors.textMuted} />
          <Text
            style={[
              styles.deadlineText,
              days != null && days <= 3 && { color: colors.warning, fontWeight: "600" },
              p.overdue && { color: colors.alert, fontWeight: "600" },
            ]}
          >
            Hạn {formatDate(p.deadline)} · {deadlineText(p.deadline)}
          </Text>
        </View>
      ) : null}
      <View style={{ marginTop: 14 }}>
        <PhaseBar phase={p.phase} status={p.status} />
      </View>
    </View>
  );
}

export type TimelineItem = {
  step?: number;
  label?: string;
  status?: string;
  note?: string | null;
  by_name?: string | null;
  at?: string;
};

export function Timeline({ items }: { items: TimelineItem[] }) {
  if (!items?.length) return <Text style={styles.empty}>Chưa có hoạt động.</Text>;
  return (
    <View>
      {items.map((t, i) => {
        const last = i === items.length - 1;
        return (
          <View key={i} style={styles.tlRow}>
            <View style={styles.tlRail}>
              <View style={[styles.tlDot, last && { backgroundColor: colors.primary }]} />
              {!last ? <View style={styles.tlLine} /> : null}
            </View>
            <View style={styles.tlBody}>
              <Text style={styles.tlLabel}>
                {t.label}
              </Text>
              <Text style={styles.tlMeta}>
                {t.step ? `Bước ${t.step} · ` : ""}
                {formatDateTime(t.at)}
                {t.by_name ? ` · ${t.by_name}` : ""}
              </Text>
              {t.note ? <Text style={styles.tlNote}>{t.note}</Text> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  barRow: { flexDirection: "row", gap: 6 },
  seg: { height: 5, borderRadius: 3, backgroundColor: colors.border },
  barLabelRow: { flexDirection: "row", alignItems: "center", gap: 2, marginTop: 5 },
  barLabel: { fontSize: 13, lineHeight: 18, color: colors.textMuted, flexShrink: 1 },
  meta: { fontSize: 14, color: colors.textMuted },
  title: { fontSize: 20, lineHeight: 28, fontWeight: "700", color: colors.text, marginTop: 4 },
  deadlineRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 },
  deadlineText: { fontSize: 14, color: colors.textMuted },
  empty: { color: colors.textMuted, fontSize: 14 },
  tlRow: { flexDirection: "row" },
  tlRail: { width: 18, alignItems: "center" },
  tlDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: "#9CC6B7", marginTop: 5 },
  tlLine: { flex: 1, width: 2, backgroundColor: colors.primarySoft, marginTop: 3 },
  tlBody: { flex: 1, paddingLeft: 10, paddingBottom: 16 },
  tlLabel: { fontSize: 15, lineHeight: 22, fontWeight: "600", color: colors.text },
  tlMeta: { fontSize: 13, lineHeight: 19, color: colors.textMuted },
  tlNote: { fontSize: 14, lineHeight: 21, color: colors.text, marginTop: 3 },
});
