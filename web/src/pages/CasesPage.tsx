import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { fetchCases, fetchCaseStats, fetchCatalog, fetchWards } from "../api/client";
import type { CaseStats, CaseSummary, ViolationCatalog, Ward } from "../api/types";
import { Icon } from "../components/Icon";
import { DueDate, StatusChip } from "../components/StatusChip";
import {
  SOURCE_LABEL,
  errMsg,
  formatDateTime,
  plain,
  sortedViolations,
} from "../lib/caseUtils";

const filterCls = "min-h-10 w-full sm:w-40 border border-border-subtle bg-white px-3 text-sm";

export function CasesPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const phase = params.get("phase") || "";
  const status = params.get("status") || "";
  const code = params.get("violation_code") || "";
  const source = params.get("source") || "";
  const ward = params.get("ward") || "";
  const overdue = params.get("overdue") === "true";

  const [catalog, setCatalog] = useState<ViolationCatalog | null>(null);
  const [items, setItems] = useState<CaseSummary[]>([]);
  const [wards, setWards] = useState<Ward[]>([]);
  const [stats, setStats] = useState<CaseStats | null>(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key === "phase") next.delete("status");
    setParams(next, { replace: true });
  };

  useEffect(() => {
    fetchCatalog()
      .then(setCatalog)
      .catch((e) => setError(errMsg(e, "Lỗi tải danh mục")));
    fetchWards()
      .then(setWards)
      .catch(() => undefined);
  }, []);

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    fetchCaseStats()
      .then(setStats)
      .catch(() => undefined);
    fetchCases({ phase, status, violation_code: code, overdue, source, ward })
      .then(setItems)
      .catch((e) => setError(errMsg(e, "Lỗi tải hồ sơ")))
      .finally(() => setLoading(false));
  }, [phase, status, code, overdue, source, ward]);

  useEffect(() => {
    load();
  }, [load]);

  const phases = catalog ? Object.entries(catalog.phases) : [];
  const statusOptions = useMemo(() => {
    if (!catalog) return [];
    return Object.entries(catalog.statuses)
      .filter(([, s]) => !phase || String(s.phase) === phase)
      .sort((a, b) => a[1].step - b[1].step);
  }, [catalog, phase]);

  const shown = useMemo(() => {
    const words = plain(query).split(" ").filter(Boolean);
    if (!words.length) return items;
    return items.filter((c) => {
      const text = plain([c.code, c.title, c.address, c.ward_name, c.assignment?.officer_name].join(" "));
      return words.every((w) => text.includes(w));
    });
  }, [items, query]);
  const filtered = !!(status || code || source || ward || overdue || query);

  return (
    <div className="page">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Hồ sơ vụ việc</h1>
          <p className="mt-1 text-sm text-text-muted">Hồ sơ cập nhật gần nhất xếp trước</p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex min-h-10 items-center gap-2 border border-border-subtle px-4 text-sm font-semibold hover:bg-background-base"
        >
          <Icon name="refresh" size={16} />
          Làm mới
        </button>
      </header>

      <div className="mt-5 flex shrink-0 gap-6 overflow-x-auto border-b border-border-subtle">
        {[["", "Tất cả"] as [string, string], ...phases].map(([k, label]) => {
          const n = stats ? (k ? stats.by_phase[k] ?? 0 : stats.total) : null;
          return (
            <button
              key={k || "all"}
              type="button"
              aria-pressed={phase === k}
              onClick={() => setParam("phase", k)}
              className={`min-h-11 whitespace-nowrap rounded-none border-b-2 px-0.5 text-sm ${
                phase === k
                  ? "border-primary font-semibold"
                  : "border-transparent font-medium text-text-muted hover:text-text-main"
              }`}
            >
              {label}
              {n !== null && <span className="ml-1.5 font-medium text-text-muted">{n}</span>}
            </button>
          );
        })}
      </div>

      {error && <p className="mt-4 text-sm text-accent-alert" role="alert">{error}</p>}

      <section className="mt-5 overflow-hidden border border-border-subtle bg-surface-white">
        <div className="grid grid-cols-2 items-center gap-2.5 p-4 *:first:col-span-2 sm:flex sm:flex-wrap">
          <label className="flex min-h-10 flex-[1_1_13rem] items-center gap-2.5 rounded-[10px] border border-border-subtle px-3 focus-within:border-primary">
            <Icon name="search" size={17} className="text-text-muted" />
            <input
              type="search"
              name="q"
              aria-label="Tìm hồ sơ"
              placeholder="Tìm hồ sơ…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="min-w-0 flex-1 text-sm !outline-none"
            />
          </label>
          <select
            aria-label="Trạng thái"
            value={status}
            onChange={(e) => setParam("status", e.target.value)}
            className={filterCls}
          >
            <option value="">Mọi trạng thái</option>
            {statusOptions.map(([k, s]) => (
              <option key={k} value={k}>
                {s.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Hành vi"
            value={code}
            onChange={(e) => setParam("violation_code", e.target.value)}
            className={filterCls}
          >
            <option value="">Mọi hành vi</option>
            {sortedViolations(catalog).map((v) => (
              <option key={v.code} value={v.code}>
                {v.order}. {v.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Nguồn tin"
            value={source}
            onChange={(e) => setParam("source", e.target.value)}
            className={filterCls}
          >
            <option value="">Mọi nguồn tin</option>
            {Object.entries(SOURCE_LABEL).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <select
            aria-label="Xã/phường"
            value={ward}
            onChange={(e) => setParam("ward", e.target.value)}
            className={filterCls}
          >
            <option value="">Mọi xã/phường</option>
            {wards.map((w) => (
              <option key={w.code} value={w.code}>
                {w.name || `Mã ${w.code}`}
              </option>
            ))}
          </select>
          <label className="flex min-h-10 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={overdue}
              onChange={(e) => setParam("overdue", e.target.checked ? "true" : "")}
            />
            <span className={overdue ? "font-semibold text-accent-alert" : ""}>Chỉ quá hạn</span>
          </label>
          {filtered && (
            <button
              type="button"
              className="min-h-10 px-2 text-sm font-semibold text-primary hover:underline"
              onClick={() => {
                setQuery("");
                setParams(phase ? { phase } : {}, { replace: true });
              }}
            >
              Bỏ lọc
            </button>
          )}
        </div>
        <div className="overflow-x-auto border-t border-border-subtle">
          <table className="w-full min-w-[60rem] table-fixed text-left text-sm">
            <thead className="border-b border-border-subtle text-xs text-text-muted">
              <tr>
                <th className="w-[37%] px-4 py-2.5">Hồ sơ</th>
                <th className="w-[24%] px-3 py-2.5">Trạng thái</th>
                <th className="w-[14%] px-3 py-2.5">Cán bộ khu vực</th>
                <th className="w-[12%] px-3 py-2.5">Hạn xử lý</th>
                <th className="w-[13%] px-3 py-2.5">Cập nhật</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((c) => (
                <tr
                  key={c.id}
                  onClick={() => navigate(`/admin/cases/${c.id}`)}
                  className="cursor-pointer border-b border-border-subtle hover:bg-background-base"
                  data-testid="case-row"
                >
                  <td className="px-4 py-3">
                    <Link
                      to={`/admin/cases/${c.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="line-clamp-2 font-semibold hover:text-primary"
                    >
                      {c.title}
                    </Link>
                    <p className="truncate text-xs text-text-muted">
                      {[c.code, c.ward_name || c.address, SOURCE_LABEL[c.source] || c.source, c.simulated && "Giả lập"].filter(Boolean).join(" · ")}
                    </p>
                    {c.violation_name && <p className="truncate text-xs text-text-muted">{c.violation_name}</p>}
                    <span className="mt-1.5 block sm:hidden">
                      <StatusChip c={c} />
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <StatusChip c={c} />
                    <p className="pl-2.5 pt-0.5 text-xs text-text-muted">Bước {c.step}/16</p>
                  </td>
                  <td className={`px-3 py-3 ${c.assignment?.officer_name ? "" : "text-text-muted"}`}>
                    {c.assignment?.officer_name || "Chưa giao"}
                  </td>
                  <td className="px-3 py-3">
                    <DueDate c={c} />
                  </td>
                  <td className="px-3 py-3 text-text-muted">{formatDateTime(c.updated_at || c.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {loading && items.length === 0 ? (
          <p className="p-6 text-center text-sm text-text-muted">Đang tải…</p>
        ) : shown.length === 0 ? (
          <p className="p-6 text-center text-sm text-text-muted">
            {filtered ? "Không có hồ sơ khớp bộ lọc. Thử bỏ bớt điều kiện." : "Chưa có hồ sơ nào."}
          </p>
        ) : (
          <p className="border-t border-border-subtle px-4 py-3 text-xs text-text-muted" aria-live="polite">
            {shown.length} hồ sơ
          </p>
        )}
      </section>
    </div>
  );
}
