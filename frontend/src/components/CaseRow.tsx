import { View, StyleSheet, TouchableOpacity } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../theme";
import {
  ACTION_LABELS,
  FINAL_STATUSES,
  SECONDARY_ACTIONS,
  caseDetailHref,
  daysUntil,
  deadlineText,
  formatDate,
} from "../cases";
import StatusPill, { caseTone } from "./StatusPill";
import { Text } from "./Type";

export type CaseListItem = {
  id: string;
  code: string;
  title: string;
  address?: string;
  status: string;
  status_label?: string;
  citizen_status_label?: string;
  step?: number;
  phase?: number;
  phase_label?: string;
  violation_name?: string;
  deadline?: string | null;
  overdue?: boolean;
  assignment?: { officer_name?: string; due_date?: string } | null;
  available_actions?: string[];
  commitment_count?: number;
  updated_at?: string;
};

/** Open cases first, then by deadline (soonest first), cases without deadline last. */
export function sortByDeadline(items: CaseListItem[]): CaseListItem[] {
  return [...items].sort((a, b) => {
    const fa = FINAL_STATUSES.includes(a.status) ? 1 : 0;
    const fb = FINAL_STATUSES.includes(b.status) ? 1 : 0;
    if (fa !== fb) return fa - fb;
    const da = a.deadline || "9999-12-31";
    const db = b.deadline || "9999-12-31";
    return da.localeCompare(db);
  });
}

/** The step this person has to do next, if any. A site visit usually ends in a record, so that one names the visit. */
export function nextAction(item: CaseListItem): string | undefined {
  const main = (item.available_actions || []).filter((a) => !SECONDARY_ACTIONS.includes(a));
  return main.includes("recheck") ? "recheck" : main.includes("submit_record") ? "submit_record" : main[0];
}

/** Wording that fits beside the due date. */
const ACTION_SHORT: Record<string, string> = {
  accept: "Nhận việc",
  submit_record: "Kiểm tra thực địa",
  decide: "Ra quyết định",
  redecide: "Ra quyết định mới",
  recheck: "Kiểm tra lại",
  reinspect: "Hậu kiểm",
  report_remediation: "Báo khắc phục",
  submit_permit: "Nộp giấy phép",
  permit_expired: "Xử lý hết hạn",
  request_reinspection: "Yêu cầu hậu kiểm",
  record_enforcement: "Ghi kết quả",
  no_violation: "Kết luận",
  commit: "Lập cam kết",
  close: "Đóng hồ sơ",
};

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export default function CaseRow({ item, citizenView, showOfficer }: { item: CaseListItem; citizenView?: boolean; showOfficer?: boolean }) {
  const router = useRouter();
  const final = FINAL_STATUSES.includes(item.status);
  const next = final ? undefined : nextAction(item);
  const days = daysUntil(item.deadline);
  const due = item.deadline && !final && !citizenView ? item.deadline : null;
  const dueColor = item.overdue ? colors.alert : days != null && days <= 3 ? colors.warning : colors.text;
  const label = citizenView ? item.citizen_status_label || item.status_label : item.status_label;
  const times = item.status === "dang_cam_ket" && item.commitment_count ? ` (lần ${item.commitment_count})` : "";
  return (
    <TouchableOpacity
      testID={`case-row-${item.id}`}
      style={styles.row}
      onPress={() => router.push(caseDetailHref(item.id))}
      activeOpacity={0.8}
    >
      <Text style={styles.meta}>
        {item.code}
        {citizenView ? "" : ` · Bước ${item.step || 1}/16`}
      </Text>
      <Text style={styles.title} numberOfLines={2}>
        {item.title}
      </Text>
      {item.address ? (
        <Text style={styles.meta} numberOfLines={1}>
          {item.address}
        </Text>
      ) : null}
      {showOfficer && item.assignment?.officer_name ? (
        <Text style={styles.meta}>Cán bộ: {item.assignment.officer_name}</Text>
      ) : null}
      <View style={{ marginTop: 8 }}>
        <StatusPill label={`${label || ""}${times}`} tone={caseTone(item.status)} />
      </View>
      {due || next ? (
        <View style={styles.foot}>
          {due ? (
            <View style={styles.due}>
              <Ionicons name="time-outline" size={16} color={dueColor} />
              <Text style={[styles.dueText, { color: dueColor }]}>
                {days != null && days <= 7 ? capital(deadlineText(due)) : `Hạn ${formatDate(due)}`}
              </Text>
            </View>
          ) : (
            <View />
          )}
          {next ? (
            <View style={styles.next}>
              <Text style={styles.nextText} numberOfLines={1}>
                {ACTION_SHORT[next] || ACTION_LABELS[next] || "Xử lý"}
              </Text>
              <Ionicons name="chevron-forward" size={15} color={colors.primary} />
            </View>
          ) : null}
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: { backgroundColor: "#fff", borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 14, marginBottom: 12 },
  meta: { fontSize: 13, lineHeight: 19, color: colors.textMuted },
  title: { fontSize: 16, lineHeight: 23, fontWeight: "600", color: colors.text, marginVertical: 2 },
  foot: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  due: { flexDirection: "row", alignItems: "center", gap: 6 },
  dueText: { fontSize: 14, fontWeight: "600" },
  next: { flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 1 },
  nextText: { fontSize: 14, fontWeight: "600", color: colors.primary, flexShrink: 1 },
});
