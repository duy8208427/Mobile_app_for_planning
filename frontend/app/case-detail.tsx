import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  View,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  KeyboardAvoidingView,
  Linking,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../src/api";
import { useAuth } from "../src/auth";
import { colors, spacing } from "../src/theme";
import {
  SOURCE_LABELS,
  deadlineText,
  formatDate,
  formatDateTime,
  formatMoney,
  isStaffRole,
  loadCatalog,
  type Catalog,
} from "../src/cases";
import { CaseHeader, Timeline } from "../src/components/CaseProgress";
import CaseActionPanel from "../src/components/CaseActionForms";
import Photos from "../src/components/PhotoStrip";
import SatImage from "../src/components/SatImage";
import ScreenHeader from "../src/components/ScreenHeader";
import { Text } from "../src/components/Type";

const PERMIT_STATUS: Record<string, string> = {
  waiting: "Đang chờ cấp/điều chỉnh giấy phép",
  granted: "Đã nộp giấy phép",
  expired: "Hết hạn / không được cấp phép",
};

export default function CaseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const [item, setItem] = useState<any>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [catalog, setCatalog] = useState<Catalog | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      setError("");
      setItem(await api(`/cases/${id}`));
    } catch (e: any) {
      setError(e?.message || "Không tải được hồ sơ");
    }
  }, [id]);

  useEffect(() => {
    load();
    loadCatalog().then(setCatalog).catch(() => {});
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const staff = isStaffRole(user?.role);
  const isViolator = !!item && !!user && item.violator_user_id === user.id;
  const reporterOnly = !!item && !staff && !isViolator;
  const workTypeName = (k?: string) => (k ? catalog?.work_types?.[k] || k : "—");
  const subjectName = (k?: string) => (k ? catalog?.subject_types?.[k] || k : "—");
  const stateName = (k?: string) => (k ? catalog?.construction_states?.[k] || k : "—");
  const codeName = (k?: string) => (k ? catalog?.violations.find((v) => v.code === k)?.name || k : "—");

  return (
    <SafeAreaView edges={["bottom"]} style={styles.container} testID="case-detail-screen">
      <ScreenHeader title={reporterOnly ? "Tiến độ xử lý" : "Hồ sơ vụ việc"} backTestID="case-detail-back" />
      {!item && !error ? <ActivityIndicator color={colors.primary} style={{ marginTop: 32 }} /> : null}
      {error && !item ? (
        <View style={styles.errorWrap}>
          <Text style={styles.error}>{error}</Text>
          <TouchableOpacity onPress={load} style={styles.retry}>
            <Text style={styles.retryText}>Thử lại</Text>
          </TouchableOpacity>
        </View>
      ) : null}
      {item ? (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView
            contentContainerStyle={{ padding: spacing.md, paddingBottom: 60 }}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
            keyboardShouldPersistTaps="handled"
          >
            <CaseHeader
              code={item.code}
              title={item.title}
              status={item.status}
              statusLabel={reporterOnly ? item.citizen_status_label : item.status_label}
              step={item.step}
              phase={item.phase}
              phaseLabel={item.phase_label}
              deadline={reporterOnly ? null : item.deadline}
              overdue={reporterOnly ? false : item.overdue}
            />

            {item.latitude != null && item.longitude != null ? (
              <View style={{ marginTop: 14 }}>
                <SatImage lat={item.latitude} lon={item.longitude}>
                  {staff ? (
                    <TouchableOpacity
                      testID="open-directions"
                      accessibilityLabel="Chỉ đường đến hiện trường"
                      style={styles.directions}
                      onPress={() =>
                        Linking.openURL(
                          `https://www.google.com/maps/dir/?api=1&destination=${item.latitude},${item.longitude}`
                        )
                      }
                    >
                      <Ionicons name="navigate-outline" size={17} color={colors.primary} />
                      <Text style={styles.directionsText}>Chỉ đường</Text>
                    </TouchableOpacity>
                  ) : null}
                </SatImage>
              </View>
            ) : null}

            {reporterOnly ? (
              <>
                {item.address ? (
                  <Section title="Thông tin phản ánh">
                    <Row label="Địa chỉ" value={item.address} />
                    {item.latitude != null ? (
                      <Row label="Toạ độ" value={`${Number(item.latitude).toFixed(5)}, ${Number(item.longitude).toFixed(5)}`} />
                    ) : null}
                    <Row label="Gửi lúc" value={formatDateTime(item.created_at)} />
                    <Photos photos={item.photos} label="Ảnh tôi đã gửi" />
                  </Section>
                ) : null}
                <Section title="Tiến độ xử lý">
                  <Timeline items={item.timeline || []} />
                </Section>
                <Text style={[styles.footNote, { marginTop: 14 }]}>
                  Vì lý do bảo mật, người phản ánh chỉ xem được tiến độ xử lý, không xem thông tin người vi phạm.
                </Text>
              </>
            ) : (
              <>
                <CaseActionPanel caseData={item} role={user?.role} onUpdated={setItem} />

                {staff ? (
                  <Section title="Thông tin vụ việc">
                    {item.simulated ? <Text style={styles.simText}>Hồ sơ giả lập</Text> : null}
                    <Row label="Nguồn" value={SOURCE_LABELS[item.source] || item.source || "—"} />
                    {item.ward_name ? <Row label="Xã/phường" value={item.ward_name} /> : null}
                    {item.reporter_name ? <Row label="Người phản ánh" value={item.reporter_name} /> : null}
                    <Row label="Địa chỉ" value={item.address || "—"} />
                    {item.latitude != null && item.longitude != null ? (
                      <Row
                        label="Toạ độ"
                        value={`${Number(item.latitude).toFixed(5)}, ${Number(item.longitude).toFixed(5)}${
                          item.gps_accuracy != null ? ` (GPS ±${Math.round(item.gps_accuracy)} m)` : ""
                        }`}
                      />
                    ) : null}
                    <Row label="Tờ / thửa" value={`${item.so_to || "—"} / ${item.so_thua || "—"}`} />
                    <Row label="Loại đất" value={item.loai_dat || "—"} />
                    {item.violation_code ? <Row label="Hành vi" value={item.violation_name || codeName(item.violation_code)} /> : null}
                    {item.description ? <Row label="Mô tả" value={item.description} /> : null}
                    <Row label="Tạo lúc" value={formatDateTime(item.created_at)} />
                    <Photos photos={item.photos} label="Ảnh người dân gửi" />
                  </Section>
                ) : (
                  <Section title="Thông tin vụ việc">
                    <Row label="Địa chỉ" value={item.address || "—"} />
                    {item.violation_code ? <Row label="Hành vi" value={item.violation_name || codeName(item.violation_code)} /> : null}
                  </Section>
                )}

                {staff && item.aerial_photos?.length ? (
                  <Section title="Ảnh bay chụp">
                    {item.aerial_photos.some((p: any) => p.sample) ? (
                      <Text style={styles.simText}>Có ảnh mẫu, không phải ảnh thật tại vị trí này.</Text>
                    ) : null}
                    <Photos photos={item.aerial_photos.map((p: any) => p.image)} />
                  </Section>
                ) : null}

                {item.precheck ? (
                  <Section title="Tiền kiểm">
                    <Row label="Kết quả" value={item.precheck.result === "no_violation" ? "Không vi phạm" : "Có dấu hiệu vi phạm"} />
                    {item.precheck.violation_code ? <Row label="Hành vi nghi vấn" value={codeName(item.precheck.violation_code)} /> : null}
                    {item.precheck.notes ? <Row label="Ghi chú" value={item.precheck.notes} /> : null}
                    <Row label="Người tiền kiểm" value={`${item.precheck.by_name || "—"} · ${formatDateTime(item.precheck.at)}`} />
                  </Section>
                ) : null}

                {item.assignment?.officer_name ? (
                  <Section title="Giao việc">
                    <Row label="Cán bộ khu vực" value={item.assignment.officer_name} />
                    <Row label="Hạn kiểm tra" value={formatDate(item.assignment.due_date)} />
                    {item.assignment.instructions ? <Row label="Chỉ đạo" value={item.assignment.instructions} /> : null}
                  </Section>
                ) : null}

                {item.commitments?.length ? (
                  <Section title={`Cam kết tự tháo dỡ (${item.commitments.length}/${item.commitment_max ?? "—"} LẦN)`}>
                    {item.commitments.map((k: any) => (
                      <View key={k.no} style={styles.block}>
                        <Text style={styles.blockTitle}>Lần {k.no}</Text>
                        <Row label="Nội dung" value={k.content} />
                        <Row label="Hẹn tháo dỡ" value={formatDate(k.due_date)} />
                        <Row
                          label="Kiểm tra lại"
                          value={k.result === "done" ? "Đã tháo dỡ" : k.result === "not_done" ? "Chưa tháo dỡ" : "Chưa kiểm tra"}
                        />
                        {k.check_note ? <Row label="Ghi chú" value={k.check_note} /> : null}
                        <Photos photos={k.photos} label="Biên bản cam kết" />
                        <Photos photos={k.check_photos} label="Ảnh kiểm tra lại" />
                      </View>
                    ))}
                  </Section>
                ) : null}

                {item.inspection && !item.inspection.record_no && item.inspection.submitted_at ? (
                  <Section title="Kiểm tra thực địa">
                    <Row label="Kết quả" value={item.inspection.description || "—"} />
                    <Photos photos={item.inspection.photos} label="Ảnh hiện trạng" />
                  </Section>
                ) : null}

                {item.inspection?.record_no ? (
                  <Section title="Biên bản vi phạm hành chính">
                    <Row label="Số biên bản" value={item.inspection.record_no} />
                    {item.inspection.description ? <Row label="Nội dung" value={item.inspection.description} /> : null}
                    {item.inspection.area_m2 != null ? <Row label="Diện tích vi phạm" value={`${item.inspection.area_m2} m²`} /> : null}
                    <Row label="Loại công trình" value={workTypeName(item.work_type)} />
                    <Row label="Tình trạng thi công" value={stateName(item.construction_state)} />
                    {item.violator ? (
                      <Row
                        label="Người vi phạm"
                        value={[
                          item.violator.name,
                          subjectName(item.violator.subject_type),
                          item.violator.phone,
                          item.violator.address,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      />
                    ) : null}
                    {item.inspection.stop_order ? <Row label="Yêu cầu chấm dứt vi phạm" value="Đã yêu cầu" /> : null}
                    <Row label="Lập bởi" value={`${item.inspection.by_name || "—"} · ${formatDateTime(item.inspection.submitted_at)}`} />
                    <Photos photos={item.inspection.record_photos} label="Ảnh biên bản" />
                    <Photos photos={item.inspection.photos} label="Ảnh hiện trường" />
                  </Section>
                ) : null}

                {item.repeat ? (
                  <Section title="Tiếp tục thi công sau biên bản" tone="danger">
                    <Row label="Áp dụng" value={item.repeat.clause === "k12" ? "Khoản 12 Điều 25 (sau quyết định)" : "Khoản 11 Điều 25"} />
                    {item.repeat.note ? <Row label="Ghi nhận" value={item.repeat.note} /> : null}
                    <Row label="Người ghi nhận" value={`${item.repeat.by_name || "—"} · ${formatDateTime(item.repeat.at)}`} />
                    <Photos photos={item.repeat.photos} />
                  </Section>
                ) : null}

                {item.previous_decisions?.length ? (
                  <Section title="Quyết định trước đó">
                    {item.previous_decisions.map((d: any) => (
                      <Row
                        key={d.decision_no}
                        label={`${d.decision_no} · ${formatDate(d.issued_date)}`}
                        value={`${codeName(d.violation_code)} · ${formatMoney(d.fine_amount)}`}
                      />
                    ))}
                  </Section>
                ) : null}

                {item.decision ? (
                  <Section title="Quyết định xử phạt">
                    <Row label="Số quyết định" value={item.decision.decision_no} />
                    {item.decision.issued_date ? <Row label="Ngày ban hành" value={formatDate(item.decision.issued_date)} /> : null}
                    <Row label="Hành vi" value={codeName(item.decision.violation_code)} />
                    <Row label="Mức phạt" value={formatMoney(item.decision.fine_amount)} strong />
                    {item.decision.fine_min != null ? (
                      <Row label="Khung phạt" value={`${formatMoney(item.decision.fine_min)} – ${formatMoney(item.decision.fine_max)}`} />
                    ) : null}
                    <Row label="Căn cứ" value={item.decision.legal_basis || "—"} />
                    {item.decision.remedy ? <Row label="Biện pháp khắc phục" value={item.decision.remedy} /> : null}
                    {item.decision.remedy_deadline ? (
                      <Row
                        label="Hạn khắc phục"
                        value={`${formatDate(item.decision.remedy_deadline)} (${deadlineText(item.decision.remedy_deadline)})`}
                      />
                    ) : null}
                    {item.decision.extra_penalties ? <Row label="Xử phạt bổ sung" value={item.decision.extra_penalties} /> : null}
                    {item.decision.exceeds_commune_authority ? (
                      <Text style={styles.warnText}>Mức phạt vượt thẩm quyền Chủ tịch UBND cấp xã.</Text>
                    ) : null}
                    <Photos photos={item.decision.photos} label="Ảnh quyết định" />
                    {catalog?.legal_note ? <Text style={styles.legalNote}>{catalog.legal_note}</Text> : null}
                  </Section>
                ) : null}

                {item.permit_track ? (
                  <Section title="Cấp phép theo Điều 85">
                    <Row label="Trạng thái" value={PERMIT_STATUS[item.permit_track.status] || item.permit_track.status} />
                    <Row
                      label="Hạn được cấp phép"
                      value={`${formatDate(item.permit_track.deadline)}${item.permit_track.days ? ` (${item.permit_track.days} ngày)` : ""}${
                        item.permit_track.status === "waiting" ? ` · ${deadlineText(item.permit_track.deadline)}` : ""
                      }`}
                    />
                    {item.permit_track.permit_no ? <Row label="Số giấy phép" value={item.permit_track.permit_no} /> : null}
                  </Section>
                ) : null}

                {item.remediation ? (
                  <Section title="Kết quả khắc phục">
                    <Row label="Người vi phạm báo" value={item.remediation.fine_paid ? "Đã nộp phạt" : "Chưa nộp phạt"} />
                    {item.remediation.notes ? <Row label="Ghi chú" value={item.remediation.notes} /> : null}
                    <Row label="Báo cáo bởi" value={`${item.remediation.by_name || "—"} · ${formatDateTime(item.remediation.at)}`} />
                    {item.remediation.receipt_photo ? <Photos photos={[item.remediation.receipt_photo]} label="Biên lai" /> : null}
                    <Photos photos={item.remediation.photos} />
                  </Section>
                ) : null}

                {item.fine_payments?.length ? (
                  <Section title="Đã thu tiền phạt">
                    {item.fine_payments.map((p: any) => (
                      <View key={p.decision_no} style={styles.block}>
                        <Row label={`Quyết định ${p.decision_no}`} value={formatMoney(p.amount)} />
                        <Row label="Người xác nhận" value={`${p.by_name || "—"} · ${formatDateTime(p.at)}`} />
                        {p.note ? <Row label="Ghi chú" value={p.note} /> : null}
                        <Photos photos={[p.receipt_photo]} label="Biên lai" />
                      </View>
                    ))}
                  </Section>
                ) : null}

                {item.reminders?.length ? (
                  <Section title={`Đã nhắc chủ nhà (${item.reminders.length} LẦN)`}>
                    {item.reminders.map((r: any, i: number) => (
                      <Row
                        key={i}
                        label={`Lần ${i + 1} · ${r.by_name || "—"} · ${formatDateTime(r.at)}`}
                        value={`${catalog?.remind_methods?.[r.method] || r.method}${r.note ? ` — ${r.note}` : ""}`}
                      />
                    ))}
                  </Section>
                ) : null}

                {item.enforcement ? (
                  <Section title="Cưỡng chế" tone="danger">
                    {item.enforcement.reason ? <Row label="Lý do đề xuất" value={item.enforcement.reason} /> : null}
                    {item.enforcement.proposed_at ? (
                      <Row label="Đề xuất lúc" value={formatDateTime(item.enforcement.proposed_at)} />
                    ) : null}
                    {item.enforcement.decision_no ? <Row label="Số quyết định" value={item.enforcement.decision_no} /> : null}
                    {item.enforcement.result ? <Row label="Kết quả" value={item.enforcement.result} /> : null}
                    <Photos photos={item.enforcement.photos} label="Ảnh, biên bản thi hành" />
                  </Section>
                ) : null}

                {item.reinspection ? (
                  <Section title={item.reinspection.kind === "permit_check" ? "Kiểm tra sau cấp phép" : "Hậu kiểm"}>
                    <Row label="Hạn kiểm tra" value={formatDate(item.reinspection.due_date)} />
                    <Row
                      label="Kết quả"
                      value={
                        item.reinspection.result === "pass"
                          ? "Đạt"
                          : item.reinspection.result === "fail"
                            ? "Không đạt"
                            : "Chưa có kết quả"
                      }
                    />
                    {item.reinspection.notes ? <Row label="Ghi chú" value={item.reinspection.notes} /> : null}
                    {item.reinspection.by_name ? (
                      <Row label="Cán bộ" value={`${item.reinspection.by_name} · ${formatDateTime(item.reinspection.done_at)}`} />
                    ) : null}
                    <Photos photos={item.reinspection.photos} />
                  </Section>
                ) : null}

                {item.files?.length ? (
                  <Section title="Tệp hồ sơ">
                    {item.files.map((f: any) => (
                      <TouchableOpacity key={f.id} onPress={() => Linking.openURL(f.url)} style={styles.fileRow}>
                        <Text style={styles.linkText}>{f.name}</Text>
                        <Text style={styles.footNote}>
                          {catalog?.file_kinds?.[f.kind] || f.kind} · {formatDateTime(f.at)}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </Section>
                ) : null}

                {item.closed ? (
                  <Section title="Đóng hồ sơ">
                    <Row label="Lý do" value={item.closed.reason || "—"} />
                    <Row label="Người đóng" value={`${item.closed.by_name || "—"} · ${formatDateTime(item.closed.at)}`} />
                  </Section>
                ) : null}

                <Section title="Dòng thời gian">
                  <Timeline items={item.timeline || []} />
                </Section>
              </>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      ) : null}
    </SafeAreaView>
  );
}

function Section({ title, children, tone }: { title: string; children: ReactNode; tone?: "danger" }) {
  return (
    <View style={[styles.card, tone === "danger" && { borderColor: "#F0C7C3" }]}>
      <Text style={[styles.sectionTitle, tone === "danger" && { color: colors.alert }]}>{title}</Text>
      {children}
    </View>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, strong && { fontWeight: "700", fontSize: 17, lineHeight: 24 }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  card: { backgroundColor: "#fff", borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 15, marginTop: 14 },
  sectionTitle: { fontSize: 16, fontWeight: "600", color: colors.text, marginBottom: 10 },
  row: { flexDirection: "row", gap: 12, paddingVertical: 4 },
  rowLabel: { width: "36%", fontSize: 14, lineHeight: 21, color: colors.textMuted },
  rowValue: { flex: 1, fontSize: 14, lineHeight: 21, fontWeight: "500", color: colors.text },
  fileRow: { paddingVertical: 6, minHeight: 44 },
  block: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10, marginTop: 10 },
  blockTitle: { fontSize: 15, fontWeight: "600", color: colors.text, marginBottom: 2 },
  directions: {
    position: "absolute",
    left: 10,
    bottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: "#fff",
  },
  directionsText: { fontSize: 15, fontWeight: "600", color: colors.primary },
  errorWrap: { padding: spacing.lg, alignItems: "center" },
  error: { color: colors.alert, textAlign: "center" },
  retry: { marginTop: 10, paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1, borderColor: colors.border, borderRadius: 999 },
  retryText: { color: colors.primary, fontWeight: "700" },
  linkText: { color: colors.primary, fontWeight: "600", fontSize: 15 },
  simText: { color: "#7A4B00", fontWeight: "700", fontSize: 13, marginBottom: 8 },
  warnText: { color: colors.alert, fontWeight: "700", fontSize: 13, marginTop: 4 },
  legalNote: { fontSize: 13, color: colors.textMuted, marginTop: 8, lineHeight: 19 },
  footNote: { fontSize: 13, color: colors.textMuted, lineHeight: 19 },
});
