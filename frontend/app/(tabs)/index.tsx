import { useCallback, useState, type ReactNode } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, TouchableOpacity, View } from "react-native";
import { useFocusEffect, useRouter, type Href } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../src/auth";
import { api } from "../../src/api";
import { colors, spacing } from "../../src/theme";
import { FINAL_STATUSES, PHASE_SHORT, caseDetailHref, casesHref } from "../../src/cases";
import CaseRow, { nextAction, sortByDeadline, type CaseListItem } from "../../src/components/CaseRow";
import { PhaseBar } from "../../src/components/CaseProgress";
import { HomeHeader } from "../../src/components/ScreenHeader";
import { SatTiles } from "../../src/components/SatImage";
import StatusPill, { caseTone, type Tone } from "../../src/components/StatusPill";
import { Text } from "../../src/components/Type";

type ReportItem = { id: string; title: string; address: string; status: string; case_id?: string | null };
type CaseStats = { total: number; open: number; overdue: number; by_phase: Record<string, number> };
type IconName = React.ComponentProps<typeof Ionicons>["name"];

export default function Home() {
  const { user } = useAuth();
  if (user?.role === "admin") return <AdminHome />;
  if (user?.role === "manager") return <OfficerHome />;
  return <CitizenHome />;
}

/** Load on focus and on pull-to-refresh, keeping the last data while reloading. */
function useLoad(fetcher: () => Promise<void>) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const load = async () => {
    setError("");
    try {
      await fetcher();
    } catch (e: any) {
      setError(e?.message || "Không tải được dữ liệu");
    } finally {
      setLoading(false);
    }
  };
  useFocusEffect(
    useCallback(() => {
      load();
    }, []) // eslint-disable-line react-hooks/exhaustive-deps
  );
  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };
  return { loading, error, load, refreshing, refresh };
}

function Page({ over, title, state, children }: {
  over: string;
  title: string;
  state: ReturnType<typeof useLoad>;
  children: ReactNode;
}) {
  return (
    <View style={styles.container} testID="home-screen">
      <HomeHeader over={over} title={title} />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={state.refreshing} onRefresh={state.refresh} />}
      >
        {state.error ? (
          <View style={styles.empty}>
            <Ionicons name="alert-circle-outline" size={28} color={colors.alert} />
            <Text style={styles.emptyText}>{state.error}</Text>
            <TouchableOpacity style={styles.retry} onPress={state.load}>
              <Text style={styles.link}>Thử lại</Text>
            </TouchableOpacity>
          </View>
        ) : null}
        {children}
      </ScrollView>
    </View>
  );
}

function LinkList({ items }: { items: { testID: string; icon: IconName; label: string; note?: string; href: Href }[] }) {
  const router = useRouter();
  return (
    <View style={styles.list}>
      {items.map((it, i) => (
        <TouchableOpacity
          key={it.testID}
          testID={it.testID}
          style={[styles.listRow, i > 0 && styles.listLine]}
          onPress={() => router.push(it.href)}
        >
          <Ionicons name={it.icon} size={21} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.listLabel}>{it.label}</Text>
            {it.note ? <Text style={styles.small}>{it.note}</Text> : null}
          </View>
          <Ionicons name="chevron-forward" size={17} color={colors.textMuted} />
        </TouchableOpacity>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Cán bộ khu vực
// ---------------------------------------------------------------------------
const GROUPS = [
  { key: "todo", label: "Cần làm", empty: "Không có việc cần làm. Hồ sơ mới được giao sẽ hiện ở đây." },
  { key: "wait", label: "Đang chờ", empty: "Không có hồ sơ nào đang chờ bên khác xử lý." },
  { key: "done", label: "Đã xong", empty: "Chưa có hồ sơ nào hoàn tất." },
] as const;

function OfficerHome() {
  const { user } = useAuth();
  const [cases, setCases] = useState<CaseListItem[]>([]);
  const [group, setGroup] = useState<(typeof GROUPS)[number]["key"]>("todo");
  const state = useLoad(async () => setCases(sortByDeadline(await api("/cases"))));

  const by = {
    todo: cases.filter((c) => !FINAL_STATUSES.includes(c.status) && nextAction(c)),
    wait: cases.filter((c) => !FINAL_STATUSES.includes(c.status) && !nextAction(c)),
    done: cases.filter((c) => FINAL_STATUSES.includes(c.status)),
  };
  const title =
    state.loading || state.error ? "Việc được giao" : by.todo.length ? `${by.todo.length} việc cần làm` : "Không có việc cần làm";
  return (
    <Page over={`Chào anh/chị ${user?.full_name || ""}`} title={title} state={state}>
      <View style={styles.segments}>
        {GROUPS.map((g) => {
          const on = g.key === group;
          return (
            <TouchableOpacity
              key={g.key}
              testID={`tasks-${g.key}`}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={[styles.segment, on && { backgroundColor: colors.primary }]}
              onPress={() => setGroup(g.key)}
            >
              <Text style={[styles.segmentText, on && { color: "#fff" }]} numberOfLines={1}>
                {g.label} {by[g.key].length}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {state.loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
      ) : by[group].length ? (
        by[group].map((c) => <CaseRow key={c.id} item={c} />)
      ) : !state.error ? (
        <View style={styles.empty}>
          <Ionicons name="checkmark-done-outline" size={28} color={colors.success} />
          <Text style={styles.emptyText}>{GROUPS.find((g) => g.key === group)!.empty}</Text>
        </View>
      ) : null}
    </Page>
  );
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------
function AdminHome() {
  const router = useRouter();
  const { user } = useAuth();
  const [stats, setStats] = useState<CaseStats | null>(null);
  const [flight, setFlight] = useState({ pending: 0, date: "" });
  const state = useLoad(async () => {
    const [st, vs] = await Promise.all([api("/cases/stats"), api("/violations/stats").catch(() => null)]);
    setStats(st);
    setFlight({ pending: vs?.pending_review || 0, date: vs?.latest_mission?.flight_date || "" });
  });
  const overdue = stats?.overdue ?? 0;
  return (
    <Page over={`Chào anh/chị ${user?.full_name || ""}`} title={stats ? `${stats.open} hồ sơ đang mở` : "Tổng quan"} state={state}>
      {state.loading ? <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} /> : null}
      {stats ? (
        <>
          <TouchableOpacity
            testID="stat-overdue"
            style={[styles.banner, { marginTop: 0 }, overdue > 0 && { backgroundColor: colors.alertSoft }]}
            onPress={() => router.push(casesHref({ overdue: "1" }))}
          >
            <Ionicons
              name={overdue ? "alarm-outline" : "checkmark-circle-outline"}
              size={21}
              color={overdue ? colors.alert : colors.primary}
            />
            <Text style={[styles.bannerText, { flex: 1 }, overdue > 0 && { color: colors.alert }]}>
              {overdue ? `${overdue} hồ sơ quá hạn` : "Không có hồ sơ quá hạn"}
            </Text>
            <Ionicons name="chevron-forward" size={17} color={overdue ? colors.alert : colors.primary} />
          </TouchableOpacity>
          <Text style={styles.heading}>Theo giai đoạn</Text>
          <View style={styles.list}>
            {[1, 2, 3, 4].map((p, i) => (
              <TouchableOpacity
                key={p}
                testID={`stat-phase-${p}`}
                style={[styles.listRow, i > 0 && styles.listLine]}
                onPress={() => router.push(casesHref({ phase: String(p) }))}
              >
                <Text style={[styles.listLabel, { flex: 1 }]}>{PHASE_SHORT[p]}</Text>
                <Text style={styles.count}>{stats.by_phase?.[String(p)] ?? 0}</Text>
                <Ionicons name="chevron-forward" size={17} color={colors.textMuted} />
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.heading}>Mở nhanh</Text>
          <LinkList
            items={[
              {
                testID: "open-cases",
                icon: "document-text-outline",
                label: "Hồ sơ vụ việc",
                note: `${stats.total} hồ sơ, kể cả đã đóng`,
                href: casesHref(),
              },
              {
                testID: "open-latest-survey-violations",
                icon: "map-outline",
                label: "Bản đồ sai phạm",
                note: flight.date ? `${flight.pending} nghi vấn AI chờ duyệt` : "Chấm đỏ tại vị trí bị báo cáo",
                href: "/violations-map" as Href,
              },
            ]}
          />
        </>
      ) : null}
    </Page>
  );
}

// ---------------------------------------------------------------------------
// Người dân
// ---------------------------------------------------------------------------
function CitizenHome() {
  const router = useRouter();
  const { user } = useAuth();
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [latest, setLatest] = useState<any>(null);
  const [mine, setMine] = useState<CaseListItem[]>([]);
  const state = useLoad(async () => {
    const [r, v, own] = await Promise.all([
      api("/reports/mine"),
      api("/cases?role_view=violator").catch(() => []),
      api("/cases").catch(() => []),
    ]);
    setReports(r);
    setMine(Array.isArray(v) ? v : []);
    setLatest(own.find((c: CaseListItem) => c.id === r[0]?.case_id) || null);
  });
  const first = reports[0];
  const todo = mine.filter((c) => c.available_actions?.length).length;

  return (
    <Page over="Xin chào" title={user?.full_name || "Người dùng"} state={state}>
      <View style={styles.hero}>
        <SatTiles lat={10.4556} lon={105.6336} />
        <View style={styles.heroShade}>
          <Text style={styles.heroTitle}>Thấy công trình xây sai phép?</Text>
          <Text style={styles.heroText}>Chụp ảnh tại chỗ, vị trí được lấy tự động.</Text>
          <TouchableOpacity testID="report-feature-card" style={styles.heroBtn} onPress={() => router.push("/report")}>
            <Ionicons name="camera-outline" size={19} color={colors.primary} />
            <Text style={styles.heroBtnText}>Gửi phản ánh</Text>
          </TouchableOpacity>
        </View>
      </View>

      {mine.length ? (
        <TouchableOpacity
          testID="my-decisions-card"
          style={[styles.banner, { backgroundColor: colors.alertSoft }]}
          onPress={() => router.push(casesHref({ view: "violator" }))}
        >
          <Ionicons name="document-text-outline" size={21} color={colors.alert} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.bannerText, { color: colors.alert }]}>Quyết định xử phạt của tôi</Text>
            <Text style={styles.small}>
              {mine.length} hồ sơ · {todo} cần anh/chị thực hiện
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={17} color={colors.alert} />
        </TouchableOpacity>
      ) : null}

      {state.loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
      ) : first ? (
        <TouchableOpacity
          testID={`recent-report-${first.id}`}
          style={styles.card}
          onPress={() =>
            router.push(
              first.case_id ? caseDetailHref(first.case_id) : { pathname: "/report-detail", params: { id: first.id } }
            )
          }
        >
          <View style={styles.between}>
            <Text style={styles.small}>Phản ánh gần nhất</Text>
            {latest ? (
              <StatusPill label={latest.citizen_status_label || latest.status_label} tone={caseTone(latest.status)} />
            ) : (
              <StatusBadge status={first.status} />
            )}
          </View>
          <Text style={styles.cardTitle} numberOfLines={2}>
            {first.title}
          </Text>
          {latest ? <PhaseBar phase={latest.phase} status={latest.status} /> : null}
        </TouchableOpacity>
      ) : !state.error ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Anh/chị chưa gửi phản ánh nào</Text>
          <Text style={styles.small}>Sau khi gửi, tiến độ xử lý sẽ hiện ở đây.</Text>
        </View>
      ) : null}

      <Text style={styles.heading}>Tra cứu</Text>
      <LinkList
        items={[
          { testID: "confirmed-violations-card", icon: "map-outline", label: "Bản đồ điểm tôi đã báo", href: "/violations-map" as Href },
          { testID: "compare-feature-card", icon: "git-compare-outline", label: "So sánh quy hoạch", href: "/compare" },
          { testID: "building-permits-feature-card", icon: "construct-outline", label: "Giấy phép xây dựng", href: "/building-permits" },
          { testID: "legal-feature-card", icon: "book-outline", label: "Văn bản pháp luật", href: "/legal" },
          { testID: "administrative-procedures-feature-card", icon: "list-outline", label: "Thủ tục hành chính", href: "/administrative-procedures" },
          { testID: "social-housing-feature-card", icon: "business-outline", label: "Nhà ở xã hội", href: "/social-housing" },
        ]}
      />
    </Page>
  );
}

/** Citizen-facing wording; report.status mirrors the case. */
const REPORT_STATUS: Record<string, [string, Tone]> = {
  received: ["Đã tiếp nhận", "warn"],
  assigned: ["Đang xử lý", "info"],
  processing: ["Đang xử lý", "info"],
  pending_approval: ["Đang xử lý", "info"],
  resolved: ["Đã xử lý xong", "good"],
  rejected: ["Không vi phạm", "good"],
};

export function StatusBadge({ status }: { status: string }) {
  const [label, tone] = REPORT_STATUS[status] || REPORT_STATUS.received;
  return <StatusPill label={label} tone={tone} />;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, paddingBottom: 32 },
  segments: { flexDirection: "row", gap: 8, marginBottom: 14 },
  segment: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  segmentText: { fontSize: 14, fontWeight: "600", color: colors.text },
  heading: { fontSize: 16, fontWeight: "600", color: colors.text, marginTop: 22, marginBottom: 10 },
  list: { borderWidth: 1, borderColor: colors.border, borderRadius: 14 },
  listRow: { flexDirection: "row", alignItems: "center", gap: 13, paddingHorizontal: 15, paddingVertical: 11, minHeight: 50 },
  listLine: { borderTopWidth: 1, borderTopColor: colors.border },
  listLabel: { fontSize: 15, fontWeight: "500", color: colors.text },
  count: { fontSize: 17, fontWeight: "700", color: colors.text },
  small: { fontSize: 13, lineHeight: 19, color: colors.textMuted },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.primarySoft,
    borderRadius: 14,
    padding: 14,
    minHeight: 50,
    marginTop: 14,
  },
  bannerText: { fontSize: 15, fontWeight: "600", color: colors.primary },
  hero: { borderRadius: 16, overflow: "hidden", backgroundColor: colors.header },
  heroShade: { padding: 18, paddingTop: 40, backgroundColor: "rgba(13,35,29,0.66)" },
  heroTitle: { color: "#fff", fontSize: 20, lineHeight: 27, fontWeight: "700" },
  heroText: { color: "#fff", fontSize: 14, lineHeight: 21, marginTop: 4 },
  heroBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    alignSelf: "flex-start",
    backgroundColor: "#fff",
    borderRadius: 10,
    minHeight: 46,
    paddingHorizontal: 18,
    marginTop: 14,
  },
  heroBtnText: { color: colors.primary, fontSize: 15, fontWeight: "600" },
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 15, marginTop: 14 },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  cardTitle: { fontSize: 16, lineHeight: 23, fontWeight: "600", color: colors.text, marginTop: 4, marginBottom: 10 },
  empty: { borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 22, alignItems: "center", marginBottom: 14 },
  emptyText: { fontSize: 14, lineHeight: 21, color: colors.textMuted, textAlign: "center", marginTop: 8 },
  retry: { minHeight: 44, justifyContent: "center", paddingHorizontal: 16 },
  link: { color: colors.primary, fontSize: 15, fontWeight: "600" },
});
