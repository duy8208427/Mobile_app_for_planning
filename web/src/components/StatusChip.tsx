import type { CaseSummary } from "../api/types";
import { formatDate, isoDatePlus } from "../lib/caseUtils";

/** Amber: the admin must act. Green: closed. Tinted: someone else is working on it. */
const ADMIN_TURN = ["tiep_nhan", "da_tien_kiem", "cho_quyet_dinh", "hau_kiem_dat"];
const CLOSED = ["khong_vi_pham", "da_dong"];

type Row = Pick<CaseSummary, "status" | "status_label" | "commitment_count">;

export function StatusChip({ c }: { c: Row }) {
  const tone =
    c.status === "de_xuat_cuong_che"
      ? "bg-alert-soft text-accent-alert"
      : ADMIN_TURN.includes(c.status)
      ? "bg-warning-soft text-accent-warning"
      : CLOSED.includes(c.status)
      ? "bg-success-soft text-accent-success"
      : "bg-primary-soft text-primary";
  return (
    <span className={`inline-block rounded-xl px-2.5 py-0.5 text-xs font-medium ${tone}`}>
      {c.status_label}
      {c.status === "dang_cam_ket" && ` (lần ${c.commitment_count})`}
    </span>
  );
}

/** "Quá hạn", "Hôm nay", "Còn 2 ngày", or the plain date when it is further away. */
export function DueDate({ c }: { c: Pick<CaseSummary, "deadline" | "overdue"> }) {
  if (!c.deadline) return <span className="text-text-muted">—</span>;
  const day = c.deadline.slice(0, 10);
  const left = Math.round((Date.parse(day) - Date.parse(isoDatePlus(0))) / 86_400_000);
  if (c.overdue) {
    return (
      <span className="font-semibold text-accent-alert" title={formatDate(c.deadline)}>
        Quá hạn{left < 0 ? ` ${-left} ngày` : ""}
      </span>
    );
  }
  if (left >= 0 && left <= 3) {
    return (
      <span
        className={`font-semibold ${left === 0 ? "text-accent-alert" : "text-accent-warning"}`}
        title={formatDate(c.deadline)}
      >
        {left === 0 ? "Hôm nay" : `Còn ${left} ngày`}
      </span>
    );
  }
  return <span>{formatDate(c.deadline)}</span>;
}
