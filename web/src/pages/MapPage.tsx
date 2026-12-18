import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import { Icon } from "../components/Icon";
import { errMsg } from "../lib/caseUtils";
import { PlanningMap } from "../map/PlanningMap";

const tool =
  "min-h-11 rounded-xl bg-surface-white px-4 text-sm font-semibold shadow-[0_2px_14px_rgba(0,0,0,0.22)] hover:bg-background-base disabled:opacity-60";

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
    <div className="relative flex h-[calc(100dvh-7.5rem)] min-h-[34rem] lg:h-[100dvh] flex-col">
      <h1 className="sr-only">Bản đồ địa chính và hiện trạng</h1>
      <PlanningMap
        key={version}
        className="flex-1"
        missionId={missionId}
        focusCaseId={focusCaseId}
        toolbar={
          <>
            <Link to="/admin/surveys" className={`inline-flex items-center gap-2 text-primary ${tool}`}>
              <Icon name="drone" />
              Thêm ảnh bay
            </Link>
            <button type="button" disabled={busy} onClick={() => simulate(true)} className={tool} data-testid="simulate">
              {busy ? "Đang xử lý…" : "Tạo 2 điểm giả lập"}
            </button>
            <button type="button" disabled={busy} onClick={() => simulate(false)} className={`text-accent-alert ${tool}`}>
              Xóa dữ liệu giả lập
            </button>
          </>
        }
      />
      {(message || missionId) && (
        <p
          role="status"
          className="absolute bottom-4 left-1/2 z-10 -translate-x-1/2 rounded-xl bg-side px-4 py-3 text-sm font-medium text-white shadow-lg"
        >
          {message || `Đang xem đợt bay ${missionId!.slice(0, 8)}…`}
        </p>
      )}
    </div>
  );
}
