import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "../api/client";
import { WardPicker } from "../components/WardPicker";
import { formatDateTime } from "../lib/caseUtils";
import type { AdminUserCreate, AdminUserUpdate, EmailSettings, User, UserAuditEntry, UserRole } from "../api/types";
import { useAuth } from "../auth/AuthContext";

const ROLE_LABELS: Record<UserRole, string> = {
  citizen: "Người dân",
  manager: "Cán bộ khu vực",
  admin: "Admin",
};

const emptyForm = {
  full_name: "",
  email: "",
  phone: "",
  role: "citizen" as UserRole,
  password: "",
  wards: [] as string[],
  ward_names: {} as Record<string, string>,
};

const MAIL_RESULT: Record<string, string> = {
  sent: "Đã gửi email thông tin tài khoản.",
  off: "Chưa gửi email: Admin đang tắt gửi email trong Cấu hình.",
  not_configured: "Chưa gửi email: hệ thống chưa có hộp thư gửi. Hãy báo trực tiếp cho người dùng.",
  demo: "Tài khoản demo không nhận email.",
  failed: "Không gửi được email. Kiểm tra địa chỉ email hoặc cấu hình hộp thư.",
};

const AUDIT_LABEL: Record<string, string> = {
  create: "Tạo tài khoản",
  update: "Sửa tài khoản",
  lock: "Khóa tài khoản",
  unlock: "Mở khóa tài khoản",
  delete: "Xóa tài khoản",
  rename_ward: "Đặt tên xã/phường",
};

export function UsersPage() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [filter, setFilter] = useState<"" | UserRole>("");
  const [selected, setSelected] = useState<User | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [canEmail, setCanEmail] = useState(false);
  const [notice, setNotice] = useState("");
  const [audit, setAudit] = useState<UserAuditEntry[] | null>(null);

  useEffect(() => {
    api<EmailSettings>("/admin/settings/email")
      .then((s) => setCanEmail(s.enabled && s.configured))
      .catch(() => undefined);
  }, []);

  const load = useCallback(() => {
    const q = filter ? `?role=${filter}` : "";
    setError("");
    api<User[]>(`/admin/users${q}`)
      .then(setUsers)
      .catch((e) => {
        setUsers([]);
        setError(e instanceof Error ? e.message : "Lỗi tải người dùng");
      });
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const openAudit = () => {
    setCreating(false);
    setSelected(null);
    setError("");
    api<UserAuditEntry[]>("/admin/users/audit")
      .then(setAudit)
      .catch((e) => setError(e instanceof Error ? e.message : "Lỗi tải nhật ký"));
  };

  const startCreate = () => {
    setAudit(null);
    setCreating(true);
    setSelected(null);
    setForm(emptyForm);
    setError("");
    setNotice("");
  };

  const openUser = (u: User) => {
    setAudit(null);
    setCreating(false);
    setSelected(u);
    setForm({
      full_name: u.full_name,
      email: u.email,
      phone: u.phone || "",
      role: u.role,
      password: "",
      wards: u.wards || [],
      ward_names: u.ward_names || {},
    });
    setError("");
    setNotice((u.account_email && MAIL_RESULT[u.account_email]) || "");
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      if (creating) {
        const body: AdminUserCreate = {
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim() || null,
          role: form.role,
          password: form.password,
          wards: form.role === "manager" ? form.wards : [],
        };
        const created = await api<User>("/admin/users", { method: "POST", body });
        setCreating(false);
        openUser(created);
      } else if (selected) {
        const body: AdminUserUpdate = {
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim() || null,
          role: form.role,
          ...(form.role === "manager" ? { wards: form.wards } : {}),
        };
        if (form.password.trim()) {
          body.password = form.password;
        }
        const updated = await api<User>(`/admin/users/${selected.id}`, {
          method: "PUT",
          body,
        });
        openUser(updated);
      }
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi lưu người dùng");
    } finally {
      setSaving(false);
    }
  };

  const onLock = async () => {
    if (!selected) return;
    const locked = !selected.locked;
    if (locked && !window.confirm(`Khóa tài khoản ${selected.email}? Người này sẽ bị đăng xuất ngay.`)) return;
    setSaving(true);
    setError("");
    try {
      openUser(await api<User>(`/admin/users/${selected.id}`, { method: "PUT", body: { locked } }));
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi khóa tài khoản");
    } finally {
      setSaving(false);
    }
  };

  const onSendAccount = async () => {
    if (!selected) return;
    setSaving(true);
    setError("");
    try {
      const u = await api<User>(`/admin/users/${selected.id}/account-email`, { method: "POST" });
      setNotice((u.account_email && MAIL_RESULT[u.account_email]) || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không gửi được email");
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async () => {
    if (!selected || selected.id === me?.id) return;
    if (!window.confirm(`Xóa tài khoản ${selected.email}?`)) return;
    setSaving(true);
    setError("");
    try {
      await api<{ ok: boolean }>(`/admin/users/${selected.id}`, { method: "DELETE" });
      setSelected(null);
      setCreating(false);
      setForm(emptyForm);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi xóa người dùng");
    } finally {
      setSaving(false);
    }
  };

  const editingSelf = !!selected && selected.id === me?.id;
  const showForm = creating || !!selected;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <header className="shrink-0 border-b border-border-subtle bg-surface-white px-[clamp(1rem,2.6vw,2.25rem)] py-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="page-title">Người dùng</h1>
          <div className="flex gap-3">
            <button type="button" onClick={openAudit} className="border border-border-strong px-4 py-2 text-sm">
              Nhật ký tài khoản
            </button>
            <button
              type="button"
              onClick={startCreate}
              className="bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover"
              data-testid="user-create-button"
            >
              Thêm người dùng
            </button>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {(
            [
              ["", "Tất cả"],
              ["citizen", "Người dân"],
              ["manager", "Cán bộ khu vực"],
              ["admin", "Admin"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value || "all"}
              type="button"
              onClick={() => setFilter(value)}
              aria-pressed={filter === value}
              className={`min-h-9 border px-4 text-sm font-medium ${
                filter === value
                  ? "border-primary bg-primary text-white"
                  : "border-border-subtle bg-surface-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>
      <div className="flex flex-1 flex-col overflow-auto md:flex-row md:overflow-hidden">
        <ul className="w-full overflow-y-auto md:max-w-sm border-b border-border-subtle md:border-b-0 md:border-r">
          {users.map((u) => (
            <li key={u.id}>
              <button
                type="button"
                onClick={() => openUser(u)}
                className={`w-full rounded-none border-b border-border-subtle px-5 py-3.5 text-left hover:bg-primary-soft ${
                  selected?.id === u.id && !creating ? "bg-primary-soft" : ""
                }`}
              >
                <p className="font-medium">{u.full_name}</p>
                <p className="text-xs text-text-muted">{u.email}</p>
                <span className="mt-1 inline-block text-xs font-medium text-primary">
                  {ROLE_LABELS[u.role]}
                </span>
                {u.locked && <span className="ml-2 text-xs font-semibold text-accent-alert">Đã khóa</span>}
                {u.role === "manager" && !u.wards?.length && (
                  <span className="ml-2 text-xs text-accent-warning">Chưa phân khu vực</span>
                )}
              </button>
            </li>
          ))}
          {users.length === 0 && (
            <li className="p-4 text-sm text-text-muted">
              {error ? error : "Chưa có người dùng trong bộ lọc này."}
            </li>
          )}
        </ul>
        <div className="flex flex-1 flex-col overflow-y-auto p-6">
          {audit ? (
            <div>
              <h2 className="text-lg font-semibold">Nhật ký tài khoản</h2>
              {audit.length === 0 && <p className="mt-4 text-text-muted">Chưa có thay đổi nào.</p>}
              <ul className="mt-4 space-y-4 text-sm">
                {audit.map((a) => (
                  <li key={a.id} className="border-b border-border-subtle pb-4">
                    <p className="text-xs text-text-muted">
                      {formatDateTime(a.at)} · {a.by_name}
                    </p>
                    <p className="font-medium">
                      {AUDIT_LABEL[a.action] || a.action}: {a.target_name}
                      {a.target_email ? ` (${a.target_email})` : ""}
                    </p>
                    {a.changes.map((c, i) => (
                      <p key={i}>
                        {c.field}: {c.old ? `${String(c.old)} → ` : ""}
                        {String(c.new ?? "trống")}
                      </p>
                    ))}
                  </li>
                ))}
              </ul>
            </div>
          ) : !showForm ? (
            <p className="text-text-muted">
              {error && users.length === 0
                ? error
                : "Chọn một người dùng để sửa, hoặc thêm mới."}
            </p>
          ) : (
            <form onSubmit={onSubmit} className="max-w-lg">
              <h2 className="text-lg font-semibold">
                {creating ? "Thêm người dùng" : "Sửa người dùng"}
              </h2>
              {error && <p className="mt-4 text-sm text-accent-alert">{error}</p>}
              {notice && <p className="mt-4 text-sm" role="status">{notice}</p>}
              <label className="mt-6 block text-sm font-medium">
                Họ và tên
                <input
                  value={form.full_name}
                  onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
                  className="mt-1 w-full border border-border-subtle px-3 py-2"
                  required
                  data-testid="user-fullname"
                />
              </label>
              <label className="mt-4 block text-sm font-medium">
                Email
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  className="mt-1 w-full border border-border-subtle px-3 py-2"
                  required
                  disabled={editingSelf}
                  data-testid="user-email"
                />
              </label>
              <label className="mt-4 block text-sm font-medium">
                Số điện thoại
                <input
                  value={form.phone}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                  className="mt-1 w-full border border-border-subtle px-3 py-2"
                  data-testid="user-phone"
                />
              </label>
              <label className="mt-4 block text-sm font-medium">
                Vai trò
                <select
                  value={form.role}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, role: e.target.value as UserRole }))
                  }
                  className="mt-1 w-full border border-border-subtle px-3 py-2"
                  disabled={editingSelf}
                  data-testid="user-role"
                >
                  <option value="citizen">Người dân</option>
                  <option value="manager">Cán bộ khu vực</option>
                  <option value="admin">Admin</option>
                </select>
              </label>
              {form.role === "manager" && (
                <WardPicker
                  value={form.wards}
                  names={form.ward_names}
                  onChange={(wards, ward_names) => setForm((f) => ({ ...f, wards, ward_names }))}
                />
              )}
              <label className="mt-4 block text-sm font-medium">
                Mật khẩu{!creating ? " (để trống nếu giữ nguyên)" : canEmail ? " (để trống: người dùng tự đặt qua email)" : ""}
                <input
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                  className="mt-1 w-full border border-border-subtle px-3 py-2"
                  required={creating && !canEmail}
                  minLength={creating ? 6 : undefined}
                  autoComplete="new-password"
                  data-testid="user-password"
                />
              </label>
              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-primary px-6 py-2 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
                  data-testid="user-save-button"
                >
                  {saving ? "Đang lưu…" : creating ? "Tạo" : "Cập nhật"}
                </button>
                {!creating && selected && !editingSelf && !selected.locked && canEmail && (
                  <button
                    type="button"
                    onClick={onSendAccount}
                    disabled={saving}
                    className="border border-border-strong px-6 py-2 text-sm font-semibold disabled:opacity-60"
                    data-testid="user-send-account"
                  >
                    Gửi lại email tài khoản
                  </button>
                )}
                {!creating && selected && !editingSelf && (
                  <button
                    type="button"
                    onClick={onLock}
                    disabled={saving}
                    className="border border-border-strong px-6 py-2 text-sm font-semibold disabled:opacity-60"
                    data-testid="user-lock-button"
                  >
                    {selected.locked ? "Mở khóa" : "Khóa"}
                  </button>
                )}
                {!creating && selected && !editingSelf && (
                  <button
                    type="button"
                    onClick={onDelete}
                    disabled={saving}
                    className="border border-accent-alert px-6 py-2 text-sm font-semibold text-accent-alert hover:bg-alert-soft disabled:opacity-60"
                    data-testid="user-delete-button"
                  >
                    Xóa
                  </button>
                )}
              </div>
              {editingSelf && (
                <p className="mt-3 text-xs text-text-muted">
                  Đây là tài khoản đang đăng nhập — không thể xóa, đổi email hay hạ quyền.
                </p>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
