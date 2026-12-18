import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import { errMsg } from "../lib/caseUtils";
import { PlanningMap } from "../map/PlanningMap";

export function MapPage() {
  const [params, setParams] = useSearchParams();
  const missionId = params.get("mission_id") || undefined;
  const focusCaseId = params.get("case") || undefined;
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const simulate = async (create: boolean) => {
    if (!create && !window.confirm("Xóa toàn bộ hồ sơ giả lập (gồm hồ sơ do tài khoản demo gửi)?")) return;
    setBusy(true);
    setMessage("");
    try {
      if (create) {
        const r = await api<{ created: { id: string; code: string }[] }>("/admin/simulation", { method: "POST" });
        setMessage(`Đã tạo 2 điểm giả lập: ${r.created.map((c) => c.code).join(", ")}.`);
        setParams({ case: r.created[0].id }, { replace: true });
      } else {
        const r = await api<{ deleted: number }>("/admin/simulation", { method: "DELETE" });
        setMessage(`Đã xóa ${r.deleted} hồ sơ giả lập.`);
        setParams({}, { replace: true });
      }
      setVersion((v) => v + 1);
    } catch (e) {
      setMessage(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <header className="flex shrink-0 flex-wrap items-start justify-between gap-4 border-b border-border-subtle bg-surface-white px-6 py-3">
        <div>
          <h1 className="text-xl font-bold">Bản đồ địa chính &amp; hiện trạng</h1>
          <p className="text-sm text-text-muted">
            Mỗi chấm đỏ là một vị trí bị báo sai phạm. Bấm vào chấm để xem ảnh và mở hồ sơ.
            {missionId ? ` Đợt bay ${missionId.slice(0, 8)}…` : ""}
          </p>
          {message && <p className="text-sm font-medium" role="status">{message}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <button
            type="button"
            disabled={busy}
            onClick={() => simulate(true)}
            className="border border-border-strong px-3 py-2 disabled:opacity-60"
            data-testid="simulate"
          >
            {busy ? "Đang xử lý…" : "Tạo 2 điểm giả lập"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => simulate(false)}
            className="text-accent-alert underline disabled:opacity-60"
          >
            Xóa dữ liệu giả lập
          </button>
          <Link to="/admin/surveys" className="bg-primary px-4 py-2 font-medium text-white">
            Đợt bay / bổ sung ảnh
          </Link>
        </div>
      </header>
      <div className="relative flex flex-1 overflow-hidden">
        <PlanningMap key={version} className="flex-1" missionId={missionId} focusCaseId={focusCaseId} />
      </div>
    </div>
  );
}
