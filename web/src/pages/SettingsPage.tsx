import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api, fetchWards, resetCatalog } from "../api/client";
import type { DeadlineHistory, DeadlineSettings, Ward } from "../api/types";
import { Notice, Section, primaryBtn } from "../components/CaseUi";
import { errMsg, formatDateTime } from "../lib/caseUtils";

function DeadlinesSection() {
  const [data, setData] = useState<DeadlineSettings | null>(null);
  const [history, setHistory] = useState<DeadlineHistory[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const apply = (d: DeadlineSettings) => {
    setData(d);
    setValues(Object.fromEntries(d.fields.map((f) => [f.key, String(f.value)])));
  };
  const loadHistory = useCallback(
    () => api<DeadlineHistory[]>("/admin/settings/deadlines/history").then(setHistory),
    []
  );

  useEffect(() => {
    api<DeadlineSettings>("/admin/settings/deadlines")
      .then(apply)
      .then(loadHistory)
      .catch((e) => setMsg({ ok: false, text: errMsg(e, "Lỗi tải cấu hình") }));
  }, [loadHistory]);

  const problem = (key: string): string => {
    const f = data?.fields.find((x) => x.key === key);
    const v = values[key] ?? "";
    if (!f) return "";
    if (!/^\d+$/.test(v) || Number(v) < 1) return "Nhập số nguyên dương";
    if (Number(v) > f.max) return `Tối đa ${f.max} ${f.unit}`;
    return "";
  };
  const invalid = !!data && data.fields.some((f) => problem(f.key));
  const changed = !!data && data.fields.some((f) => String(f.value) !== values[f.key]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (invalid) return;
    setBusy(true);
    setMsg(null);
    try {
      const body = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, Number(v)]));
      apply(await api<DeadlineSettings>("/admin/settings/deadlines", { method: "PUT", body }));
      resetCatalog();
      await loadHistory();
      setMsg({ ok: true, text: "Đã lưu. Giá trị mới áp dụng cho các hạn tính từ bây giờ." });
    } catch (err) {
      setMsg({ ok: false, text: errMsg(err, "Không lưu được cấu hình") });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="Cấu hình thời hạn">
      <p className="text-text-muted">
        Hồ sơ đang chạy giữ nguyên hạn cũ. Giá trị mới chỉ áp dụng cho hạn được tính sau khi lưu.
      </p>
      {!data && !msg && <p className="mt-3 text-text-muted">Đang tải…</p>}
      {data && (
        <form onSubmit={onSubmit} className="mt-4" noValidate>
          <div className="grid gap-x-6 gap-y-4 md:grid-cols-2">
            {data.fields.map((f) => (
              <label key={f.key} className="block">
                <span className="block font-medium">{f.label}</span>
                <span className="mt-1 flex items-center gap-2">
                  <input
                    inputMode="numeric"
                    value={values[f.key] ?? ""}
                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value.trim() }))}
                    className={`w-24 border px-3 py-2 ${
                      problem(f.key) ? "border-accent-alert" : "border-border-subtle"
                    }`}
                    data-testid={`setting-${f.key}`}
                  />
                  {f.unit}
                </span>
                {problem(f.key) && <span className="text-xs text-accent-alert">{problem(f.key)}</span>}
                {f.legal && Number(values[f.key]) !== f.default && !problem(f.key) && (
                  <span className="block text-xs text-accent-warning">
                    Khác mức mặc định {f.default} {f.unit}. Kiểm tra lại {f.legal}.
                  </span>
                )}
              </label>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={busy || invalid || !changed}
              className={primaryBtn}
              data-testid="settings-save"
            >
              {busy ? "Đang lưu…" : "Lưu cấu hình"}
            </button>
            {data.updated_at && (
              <span className="text-xs text-text-muted">
                Cập nhật lần cuối {formatDateTime(data.updated_at)} bởi {data.updated_by}
              </span>
            )}
          </div>
        </form>
      )}
      {msg && (
        <div className="mt-3">
          <Notice tone={msg.ok ? "success" : "alert"}>{msg.text}</Notice>
        </div>
      )}
      {history.length > 0 && (
        <div className="mt-6 overflow-x-auto">
          <h3 className="font-semibold">Lịch sử thay đổi</h3>
          <table className="mt-2 w-full min-w-[36rem] text-left">
            <thead className="border-b border-border-subtle text-xs text-text-muted">
              <tr>
                <th className="py-2 pr-3">Thời điểm</th>
                <th className="py-2 pr-3">Người đổi</th>
                <th className="py-2 pr-3">Tham số</th>
                <th className="py-2 pr-3">Cũ</th>
                <th className="py-2">Mới</th>
              </tr>
            </thead>
            <tbody>
              {history.flatMap((h) =>
                h.changes.map((c) => (
                  <tr key={h.id + c.key} className="border-b border-border-subtle">
                    <td className="whitespace-nowrap py-2 pr-3">{formatDateTime(h.at)}</td>
                    <td className="py-2 pr-3">{h.by_name}</td>
                    <td className="py-2 pr-3">{c.label}</td>
                    <td className="py-2 pr-3">{c.old}</td>
                    <td className="py-2 font-semibold">{c.new}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

function WardsSection() {
  const [wards, setWards] = useState<Ward[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const apply = (rows: Ward[]) => {
    setWards(rows);
    setNames(Object.fromEntries(rows.map((w) => [w.code, w.name])));
  };
  useEffect(() => {
    fetchWards()
      .then(apply)
      .catch((e) => setMsg({ ok: false, text: errMsg(e, "Lỗi tải xã/phường") }));
  }, []);

  const save = async (code: string) => {
    setBusy(code);
    setMsg(null);
    try {
      const w = await api<Ward>(`/admin/wards/${encodeURIComponent(code)}`, {
        method: "PUT",
        body: { name: names[code] || "" },
      });
      setWards((rows) => rows.map((r) => (r.code === code ? w : r)));
      setNames((n) => ({ ...n, [code]: w.name }));
      setMsg({ ok: true, text: `Đã lưu tên cho mã ${code}.` });
    } catch (e) {
      setMsg({ ok: false, text: errMsg(e, "Không lưu được") });
    } finally {
      setBusy("");
    }
  };
  const sync = async () => {
    setBusy("sync");
    setMsg(null);
    try {
      const rows = await api<Ward[]>("/admin/wards/sync", { method: "POST" });
      apply(rows);
      setMsg({ ok: true, text: `Có ${rows.length} mã xã/phường trong dữ liệu thửa.` });
    } catch (e) {
      setMsg({ ok: false, text: errMsg(e, "Không cập nhật được") });
    } finally {
      setBusy("");
    }
  };

  return (
    <Section
      title="Xã/phường"
      aside={
        <button type="button" onClick={sync} disabled={!!busy} className="text-xs text-primary underline">
          {busy === "sync" ? "Đang cập nhật…" : "Lấy lại mã từ dữ liệu thửa"}
        </button>
      }
    >
      <p className="text-text-muted">
        Mã lấy từ dữ liệu thửa đất. Đặt tên để dễ phân khu vực cho cán bộ ở mục Người dùng.
      </p>
      {msg && (
        <div className="mt-3">
          <Notice tone={msg.ok ? "success" : "alert"}>{msg.text}</Notice>
        </div>
      )}
      {wards.length === 0 && <p className="mt-3 text-text-muted">Chưa có mã xã/phường nào.</p>}
      <ul className="mt-3 grid gap-3 md:grid-cols-2">
        {wards.map((w) => (
          <li key={w.code} className="flex items-center gap-2">
            <span className="w-16 font-mono text-xs">{w.code}</span>
            <input
              value={names[w.code] ?? ""}
              onChange={(e) => setNames((n) => ({ ...n, [w.code]: e.target.value }))}
              placeholder="Tên xã/phường"
              aria-label={`Tên xã/phường mã ${w.code}`}
              className="min-w-0 flex-1 border border-border-subtle px-2 py-1.5"
            />
            <button
              type="button"
              disabled={!!busy || (names[w.code] ?? "") === w.name}
              onClick={() => save(w.code)}
              className="border border-border-strong px-3 py-1.5 disabled:opacity-40"
            >
              {busy === w.code ? "Đang lưu…" : "Lưu"}
            </button>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function RemindersSection() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const run = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api<{ reminded: number; enforced: number }>("/admin/reminders/run", { method: "POST" });
      setMsg({ ok: true, text: `Đã nhắc ${r.reminded} hồ sơ, đề xuất cưỡng chế ${r.enforced} hồ sơ.` });
    } catch (e) {
      setMsg({ ok: false, text: errMsg(e, "Không chạy được") });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section title="Nhắc hạn tự động">
      <p className="text-text-muted">
        Hệ thống tự nhắc lúc khoảng 7 giờ sáng mỗi ngày. Mỗi hồ sơ chỉ được nhắc một lần trong ngày, kể cả khi bấm nút
        dưới đây.
      </p>
      <button type="button" onClick={run} disabled={busy} className={`${primaryBtn} mt-3`} data-testid="run-reminders">
        {busy ? "Đang chạy…" : "Nhắc hạn ngay"}
      </button>
      {msg && (
        <div className="mt-3">
          <Notice tone={msg.ok ? "success" : "alert"}>{msg.text}</Notice>
        </div>
      )}
    </Section>
  );
}

interface Storage {
  used: number;
  other: number | null;
  limit: number;
  collections: { name: string; count: number; data: number; indexes: number }[];
}
const STORAGE_LABEL: Record<string, string> = {
  parcels: "Thửa đất",
  planning_zones: "Vùng quy hoạch",
  case_photos: "Ảnh và tệp hồ sơ",
  cases: "Hồ sơ vụ việc",
  reports: "Phản ánh",
  buildings: "Mái nhà AI",
  violations: "Nghi vấn AI",
  notifications: "Thông báo",
  permits: "Giấy phép xây dựng",
};
const mb = (n: number) => (n / 1048576).toLocaleString("vi-VN", { maximumFractionDigits: 1 });

/** Đầy dung lượng là MongoDB chặn mọi thao tác lưu: phải thấy trước. */
function StorageSection() {
  const [data, setData] = useState<Storage | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<Storage>("/admin/storage").then(setData).catch((e) => setError(errMsg(e, "Không đọc được dung lượng")));
  }, []);
  const percent = data ? Math.round((data.used / data.limit) * 100) : 0;
  return (
    <Section title="Dung lượng dữ liệu">
      {error && <Notice tone="alert">{error}</Notice>}
      {data && (
        <>
          <p data-testid="storage-used">
            Đã dùng <strong>{mb(data.used)} MB</strong> trên {mb(data.limit)} MB ({percent}%).
          </p>
          {percent >= 85 && (
            <div className="mt-2">
              <Notice tone="alert">Sắp hết chỗ. Khi đầy, hệ thống không lưu được hồ sơ và ảnh mới.</Notice>
            </div>
          )}
          <ul className="mt-2 space-y-1">
            {!!data.other && <li>Cơ sở dữ liệu khác trên cùng cụm MongoDB: {mb(data.other)} MB</li>}
            {data.collections.slice(0, 6).map((c) => (
              <li key={c.name}>
                {STORAGE_LABEL[c.name] || c.name}: {mb(c.data + c.indexes)} MB
                <span className="text-text-muted"> · {c.count.toLocaleString("vi-VN")} bản ghi</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Section>
  );
}

export function SettingsPage() {
  return (
    <div className="flex flex-1 flex-col overflow-auto p-6">
      <h1 className="text-2xl font-bold">Cấu hình</h1>
      <div className="mt-4 max-w-5xl space-y-6">
        <DeadlinesSection />
        <WardsSection />
        <RemindersSection />
        <StorageSection />
      </div>
    </div>
  );
}
