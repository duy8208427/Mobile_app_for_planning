import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { api, fetchCases, fetchCaseStats, fetchCatalog } from "../api/client";
import type { AdminStats, CaseStats, CaseSummary, ViolationCatalog, ViolationStats } from "../api/types";
import { Icon, type IconName } from "../components/Icon";
import { DueDate, StatusChip } from "../components/StatusChip";
import { errMsg, formatDate, sortedViolations } from "../lib/caseUtils";

/** Statuses where the next step belongs to the admin. */
const WAITING: { status: string; label: string; hint: string }[] = [
  { status: "tiep_nhan", label: "Chờ tiền kiểm", hint: "Chưa kết luận" },
  { status: "da_tien_kiem", label: "Chờ giao cán bộ", hint: "Có dấu hiệu vi phạm" },
  { status: "cho_quyet_dinh", label: "Chờ ra quyết định", hint: "Đã có biên bản" },
  { status: "de_xuat_cuong_che", label: "Đề xuất cưỡng chế", hint: "Cần ghi nhận kết quả" },
  { status: "hau_kiem_dat", label: "Chờ đóng hồ sơ", hint: "Hậu kiểm đạt" },
];
const STAGE_COLORS = ["bg-stage-1", "bg-stage-2", "bg-stage-3", "bg-stage-4"];
const panel = "border border-border-subtle bg-surface-white";

function Tile({ to, n, label, hint, alert }: { to: string; n: number; label: string; hint: string; alert?: boolean }) {
  return (
    <Link to={to} className="flex items-center gap-4 bg-surface-white px-5 py-4 hover:bg-background-base">
      <span
        className={`min-w-8 text-4xl font-bold leading-none ${
          n === 0 ? "text-text-muted" : alert ? "text-accent-alert" : "text-primary"
        }`}
      >
        {n}
      </span>
      <span className="min-w-0 flex-1 leading-snug">
        <span className="block font-semibold">{label}</span>
        <span className="text-xs text-text-muted">{hint}</span>
      </span>
      <Icon name="right" className="text-text-muted" />
    </Link>
  );
}

function SourceCard({ to, icon, label, value, children }: {
  to: string;
  icon: IconName;
  label: string;
  value: string;
  children: ReactNode;
}) {
  return (
    <Link
      to={to}
      className="flex items-center gap-4 rounded-[14px] border border-border-subtle bg-surface-white px-5 py-4 hover:bg-background-base"
    >
      <Icon name={icon} size={22} className="text-primary" />
      <span className="min-w-0 leading-snug">
        <span className="block text-xs text-text-muted">{label}</span>
        <span className="block font-semibold">{value}</span>
        <span className="text-xs text-text-muted">{children}</span>
      </span>
    </Link>
  );
}

export function DashboardPage() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [vstats, setVstats] = useState<ViolationStats | null>(null);
  const [cstats, setCstats] = useState<CaseStats | null>(null);
  const [cases, setCases] = useState<CaseSummary[] | null>(null);
  const [catalog, setCatalog] = useState<ViolationCatalog | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const fail = (e: unknown) => setError(errMsg(e, "Lỗi tải thống kê"));
    fetchCaseStats().then(setCstats).catch(fail);
    fetchCases().then(setCases).catch(fail);
    fetchCatalog().then(setCatalog).catch(fail);
    api<AdminStats>("/admin/stats").then(setStats).catch(fail);
    api<ViolationStats>("/violations/stats").then(setVstats).catch(fail);
  }, []);

  const waiting = cstats ? WAITING.reduce((sum, w) => sum + (cstats.by_status[w.status] ?? 0), 0) : 0;
  const urgent = (cases || [])
    .filter((c) => !catalog?.statuses[c.status]?.final)
    .sort((a, b) => (a.deadline || "9999").localeCompare(b.deadline || "9999"))
    .slice(0, 8);
  const violations = sortedViolations(catalog);
  const most = Math.max(1, ...violations.map((v) => cstats?.by_code[v.code] ?? 0));
  const today = new Date().toLocaleDateString("vi-VN", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

  return (
    <div className="page">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">
            {!cstats ? "Tổng quan" : waiting ? `${waiting} hồ sơ đang chờ anh/chị xử lý` : "Không có hồ sơ nào chờ xử lý"}
          </h1>
          <p className="mt-1 text-sm text-text-muted">{today}</p>
        </div>
        <Link
          to="/admin/map"
          className="inline-flex min-h-10 items-center gap-2 rounded-[10px] border border-border-subtle px-4 text-sm font-semibold hover:bg-background-base"
        >
          <Icon name="map" />
          Mở bản đồ
        </Link>
      </header>
      {error && <p className="mt-4 text-sm text-accent-alert" role="alert">{error}</p>}

      {cstats && (
        <section
          aria-label="Việc đang chờ"
          className="mt-6 grid gap-px overflow-hidden border border-border-subtle bg-border-subtle sm:grid-cols-2 xl:grid-cols-3"
        >
          {WAITING.map((w) => (
            <Tile
              key={w.status}
              to={`/admin/cases?status=${w.status}`}
              n={cstats.by_status[w.status] ?? 0}
              label={w.label}
              hint={w.hint}
              alert={w.status === "de_xuat_cuong_che"}
            />
          ))}
          <Tile to="/admin/cases?overdue=true" n={cstats.overdue} label="Quá hạn" hint="Mọi bước xử lý" alert />
        </section>
      )}

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section className={panel}>
          <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-4">
            <h2 className="font-semibold">Cần xử lý trước</h2>
            <Link to="/admin/cases" className="text-sm font-semibold text-primary hover:underline">
              Xem tất cả hồ sơ
            </Link>
          </div>
          {!cases ? (
            <p className="px-5 pb-5 text-sm text-text-muted">Đang tải…</p>
          ) : urgent.length === 0 ? (
            <p className="px-5 pb-5 text-sm text-text-muted">Không có hồ sơ nào đang mở.</p>
          ) : (
            <ul>
              {urgent.map((c) => (
                <li key={c.id} className="border-t border-border-subtle">
                  <Link
                    to={`/admin/cases/${c.id}`}
                    className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3 text-sm hover:bg-background-base"
                  >
                    <span className="min-w-0 flex-[1_1_14rem]">
                      <span className="block truncate font-semibold">{c.title}</span>
                      <span className="text-xs text-text-muted">
                        {c.code}
                        {c.ward_name ? ` · ${c.ward_name}` : ""}
                      </span>
                    </span>
                    <span className="sm:w-44">
                      <StatusChip c={c} />
                    </span>
                    <span className="sm:w-24">
                      <DueDate c={c} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-5">
          {cstats && (
            <section className={`${panel} p-5`}>
              <div className="flex items-baseline justify-between">
                <h2 className="font-semibold">Tiến độ {cstats.total} hồ sơ</h2>
                <span className="text-xs text-text-muted">{cstats.open} đang mở</span>
              </div>
              {cstats.total > 0 && (
                <div className="mb-3 mt-4 flex h-3.5 gap-[3px] overflow-hidden rounded-full" aria-hidden="true">
                  {["1", "2", "3", "4"].map((ph, i) =>
                    cstats.by_phase[ph] ? (
                      <span key={ph} className={STAGE_COLORS[i]} style={{ flex: cstats.by_phase[ph] }} />
                    ) : null
                  )}
                </div>
              )}
              <ul>
                {["1", "2", "3", "4"].map((ph, i) => (
                  <li key={ph}>
                    <Link
                      to={`/admin/cases?phase=${ph}`}
                      className="flex min-h-9 items-center gap-2.5 text-sm hover:text-primary"
                    >
                      <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-[3px] ${STAGE_COLORS[i]}`} />
                      {catalog?.phases[ph] || `Giai đoạn ${ph}`}
                      <strong className="ml-auto font-semibold">{cstats.by_phase[ph] ?? 0}</strong>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {cstats && catalog && (
            <section className={`${panel} p-5`}>
              <h2 className="mb-3 font-semibold">Theo hành vi vi phạm</h2>
              <ul className="space-y-3">
                {violations.map((v) => {
                  const n = cstats.by_code[v.code] ?? 0;
                  return (
                    <li key={v.code}>
                      <Link to={`/admin/cases?violation_code=${v.code}`} className="block text-sm hover:text-primary">
                        <span className="flex justify-between gap-3">
                          {v.name}
                          <strong className="font-semibold">{n}</strong>
                        </span>
                        <span aria-hidden="true" className="mt-1 block h-[5px] rounded-full bg-primary-soft">
                          <span className="block h-full rounded-full bg-primary" style={{ width: `${(n / most) * 100}%` }} />
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      </div>

      <section aria-label="Nguồn phát hiện" className="mt-5 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {stats && (
          <SourceCard to="/admin/cases?source=citizen_report" icon="users" label="Phản ánh của người dân" value={`${stats.total} phản ánh`}>
            {stats.pending} mới · {stats.assigned ?? stats.processing} đã giao · {stats.pending_approval ?? 0} chờ duyệt ·{" "}
            {stats.resolved} đã giải quyết · {stats.rejected} từ chối
          </SourceCard>
        )}
        {vstats && (
          <SourceCard
            to="/admin/violations"
            icon="scan"
            label="Nghi vấn AI"
            value={vstats.pending_review ? `${vstats.pending_review} mục chờ duyệt` : "Không có mục chờ duyệt"}
          >
            {vstats.confirmed} đã xác nhận · {vstats.rejected} không vi phạm
          </SourceCard>
        )}
        {vstats && (
          <SourceCard
            to="/admin/surveys"
            icon="drone"
            label="Đợt bay mới nhất"
            value={vstats.latest_mission ? formatDate(vstats.latest_mission.flight_date) : "Chưa có đợt bay"}
          >
            {vstats.latest_mission?.area_name || "Đăng ký đợt bay để bổ sung ảnh"}
            {vstats.latest_pending ? ` · ${vstats.latest_pending} chờ duyệt` : ""}
          </SourceCard>
        )}
      </section>
    </div>
  );
}
