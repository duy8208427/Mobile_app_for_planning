import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

const ACCOUNTS = [
  {
    email: "admin@quyhoach.vn",
    password: "Admin@123",
    label: "Trần Văn Quản — Admin",
  },
] as const;
const OTHER = "other";

export function LoginPage() {
  const { user, loading, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState<string>(ACCOUNTS[0].email);
  const [otherEmail, setOtherEmail] = useState("");
  const [otherPassword, setOtherPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user?.role === "admin") {
    return <Navigate to="/admin" replace />;
  }

  const other = email === OTHER;
  const selected = ACCOUNTS.find((a) => a.email === email) ?? ACCOUNTS[0];

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const u = other
        ? await login(otherEmail.trim(), otherPassword)
        : await login(selected.email, selected.password);
      if (u.role !== "admin") {
        setError("Tài khoản không có quyền quản trị web. Chỉ Admin mới đăng nhập được; cán bộ khu vực dùng ứng dụng.");
        return;
      }
      navigate("/admin");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đăng nhập thất bại");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-md border border-border-strong bg-surface-white p-8 shadow-sm"
      >
        <p className="text-xs font-medium uppercase tracking-widest text-text-muted">
          Quản trị
        </p>
        <h1 className="mt-2 text-2xl font-bold">Đăng nhập</h1>
        <p className="mt-1 text-sm text-text-muted">
          Dành cho cán bộ quản lý quy hoạch
        </p>
        {error && (
          <p className="mt-4 border border-accent-alert bg-red-50 px-3 py-2 text-sm text-accent-alert">
            {error}
          </p>
        )}
        <label className="mt-6 block text-sm font-medium">
          Tài khoản
          <select
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full border border-border-subtle bg-white px-3 py-2"
            data-testid="login-email"
          >
            {ACCOUNTS.map((acc) => (
              <option key={acc.email} value={acc.email}>
                {acc.label}
              </option>
            ))}
            <option value={OTHER}>Tài khoản khác…</option>
          </select>
        </label>
        {other ? (
          <>
            <label className="mt-4 block text-sm font-medium">
              Email
              <input
                type="email"
                autoComplete="username"
                value={otherEmail}
                onChange={(e) => setOtherEmail(e.target.value)}
                className="mt-1 w-full border border-border-subtle px-3 py-2"
                required
              />
            </label>
            <label className="mt-4 block text-sm font-medium">
              Mật khẩu
              <input
                type="password"
                autoComplete="current-password"
                value={otherPassword}
                onChange={(e) => setOtherPassword(e.target.value)}
                className="mt-1 w-full border border-border-subtle px-3 py-2"
                required
              />
            </label>
          </>
        ) : (
          <p className="mt-2 text-xs text-text-muted">{selected.email}</p>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="mt-6 w-full bg-primary py-2.5 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
          data-testid="login-submit"
        >
          {submitting ? "Đang đăng nhập…" : "Đăng nhập"}
        </button>
      </form>
    </div>
  );
}
