import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api, fetchWards, resetCatalog } from "../api/client";
import { Link } from "react-router-dom";
import type { DeadlineHistory, DeadlineSettings, EmailSettings, User, Ward } from "../api/types";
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
  const [officers, setOfficers] = useState<User[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    Promise.all([fetchWards(), api<User[]>("/admin/users?role=manager")])
      .then(([w, u]) => {
        setWards(w);
        setOfficers(u.filter((o) => !o.locked));
      })
      .catch((e) => setMsg({ ok: false, text: errMsg(e, "Lỗi tải xã/phường") }));
  }, []);

  const sync = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const rows = await api<Ward[]>("/admin/wards/sync", { method: "POST" });
      setWards(rows);
      setMsg({ ok: true, text: `Có ${rows.length} xã/phường có dữ liệu thửa đất.` });
    } catch (e) {
      setMsg({ ok: false, text: errMsg(e, "Không cập nhật được") });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section
      title="Xã/phường"
      aside={
        <button type="button" onClick={sync} disabled={busy} className="text-xs text-primary underline">
          {busy ? "Đang cập nhật…" : "Cập nhật từ dữ liệu thửa"}
        </button>
      }
    >
      <p className="text-text-muted">
        Các xã/phường đang có dữ liệu thửa đất, tên theo danh mục hành chính từ 1/7/2025. Phân cán bộ ở mục{" "}
        <Link to="/admin/users" className="text-primary underline">
          Người dùng
        </Link>
        .
      </p>
      {msg && (
        <div className="mt-3">
          <Notice tone={msg.ok ? "success" : "alert"}>{msg.text}</Notice>
        </div>
      )}
      <ul className="mt-3 grid gap-x-6 gap-y-2 md:grid-cols-2" data-testid="ward-list">
        {wards.map((w) => {
          const names = officers.filter((o) => o.wards?.includes(w.code)).map((o) => o.full_name);
          return (
            <li key={w.code} className="border-b border-border-subtle pb-2">
              <p className="font-medium">{w.name}</p>
              {names.length ? (
                <p className="text-xs text-text-muted">{names.join(", ")}</p>
              ) : (
                <p className="text-xs text-accent-warning">Chưa có cán bộ phụ trách</p>
              )}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function EmailSection() {
  const [data, setData] = useState<EmailSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    api<EmailSettings>("/admin/settings/email")
      .then(setData)
      .catch((e) => setError(errMsg(e, "Không tải được cấu hình email")));
  }, []);
  const toggle = async (enabled: boolean) => {
    setBusy(true);
    setError("");
    try {
      setData(await api<EmailSettings>("/admin/settings/email", { method: "PUT", body: { enabled } }));
    } catch (e) {
      setError(errMsg(e, "Không lưu được"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section title="Gửi email">
      {error && <Notice tone="alert">{error}</Notice>}
      {data && (
        <>
          <label className="flex items-center gap-3 font-medium">
            <input
              type="checkbox"
              role="switch"
              checked={data.enabled}
              disabled={busy}
              onChange={(e) => toggle(e.target.checked)}
              className="h-5 w-5"
              data-testid="email-switch"
            />
            Gửi thông báo qua email: {data.enabled ? "Bật" : "Tắt"}
          </label>
          <p className="mt-2 text-text-muted">
            Gửi tới email của từng tài khoản: thông tin tài khoản mới, giao việc cho cán bộ, nhắc hạn và đề xuất cưỡng
            chế. Khi tắt, mọi người vẫn nhận thông báo trong ứng dụng.
          </p>
          {data.enabled && !data.configured && (
            <div className="mt-3">
              <Notice tone="warning">
                Chưa có hộp thư gửi nên email chưa gửi được. Điền SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD,
                SMTP_FROM trên Vercel, project quyhoach-api, rồi Redeploy.
              </Notice>
            </div>
          )}
          {data.updated_by && (
            <p className="mt-2 text-xs text-text-muted">
              {data.updated_by} đổi lúc {formatDateTime(data.updated_at)}
            </p>
          )}
        </>
      )}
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
        <EmailSection />
        <RemindersSection />
        <StorageSection />
      </div>
    </div>
  );
}
