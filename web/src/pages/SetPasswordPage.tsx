import { useState, type FormEvent } from "react";
import { api } from "../api/client";
import { errMsg } from "../lib/caseUtils";
import { Brand } from "../components/Brand";

const inputCls = "mt-1 w-full border border-border-subtle px-3 py-2";

/** Mở từ link trong email tài khoản: /set-password#<mã dùng một lần> */
export function SetPasswordPage() {
  const [token] = useState(() => window.location.hash.slice(1));
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState(token ? "" : "Link không đầy đủ. Hãy mở lại link trong email.");
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== again) {
      setError("Hai lần nhập mật khẩu chưa giống nhau.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const r = await api<{ email: string }>("/auth/set-password", { method: "POST", body: { token, password } });
      window.history.replaceState(null, "", "/set-password");
      setDone(r.email);
    } catch (err) {
      setError(errMsg(err, "Không đặt được mật khẩu"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-side p-4">
      <form onSubmit={onSubmit} className="w-full max-w-md rounded-[14px] bg-surface-white p-8">
        <Brand subtitle="Tài khoản" />
        <h1 className="mt-8 page-title">Đặt mật khẩu</h1>
        {done ? (
          <p className="mt-4" role="status">
            Đã đặt mật khẩu cho <strong>{done}</strong>. Mở link đăng nhập trong email để vào hệ thống.
          </p>
        ) : (
          <>
            {error && (
              <p className="mt-4 text-sm text-accent-alert" role="alert">
                {error}
              </p>
            )}
            <label className="mt-6 block text-sm font-medium">
              Mật khẩu mới (ít nhất 6 ký tự)
              <input
                type="password"
                autoComplete="new-password"
                minLength={6}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputCls}
                data-testid="new-password"
              />
            </label>
            <label className="mt-4 block text-sm font-medium">
              Nhập lại mật khẩu
              <input
                type="password"
                autoComplete="new-password"
                minLength={6}
                required
                value={again}
                onChange={(e) => setAgain(e.target.value)}
                className={inputCls}
                data-testid="new-password-again"
              />
            </label>
            <button
              type="submit"
              disabled={busy || !token}
              className="mt-6 w-full bg-primary px-6 py-2 font-semibold text-white disabled:opacity-60"
            >
              {busy ? "Đang lưu…" : "Lưu mật khẩu"}
            </button>
          </>
        )}
      </form>
    </div>
  );
}
