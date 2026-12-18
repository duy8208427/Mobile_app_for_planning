import { View } from "react-native";
import { colors } from "../theme";
import { Text } from "./Type";

const TONE = {
  info: [colors.primarySoft, colors.primary],
  warn: [colors.warningSoft, colors.warning],
  bad: [colors.alertSoft, colors.alert],
  good: [colors.successSoft, colors.success],
} as const;

export type Tone = keyof typeof TONE;

/** New work amber, enforcement red, finished green, the rest neutral. */
export function caseTone(status?: string): Tone {
  if (status === "da_dong" || status === "khong_vi_pham" || status === "hau_kiem_dat") return "good";
  if (status === "tiep_nhan" || status === "da_tien_kiem" || status === "cho_quyet_dinh") return "warn";
  if (status === "de_xuat_cuong_che") return "bad";
  return "info";
}

export default function StatusPill({ label, tone = "info" }: { label?: string; tone?: Tone }) {
  const [bg, fg] = TONE[tone];
  return (
    <View style={{ backgroundColor: bg, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3, alignSelf: "flex-start", flexShrink: 1 }}>
      <Text style={{ color: fg, fontSize: 13, lineHeight: 19, fontWeight: "500" }}>{label || "—"}</Text>
    </View>
  );
}
