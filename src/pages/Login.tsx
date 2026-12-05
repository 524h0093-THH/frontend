import { useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { auth as authApi } from "../api/endpoints";
import { useAuth } from "../auth/auth";
import { ErrorBox } from "../components/ui";

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? "/";
  const [mode, setMode] = useState<"login" | "register">("login");
  const [f, setF] = useState({ email: "", password: "", full_name: "", phone: "" });
  const [err, setErr] = useState<unknown>();
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(undefined);
    try {
      if (mode === "register") await authApi.register({ email: f.email, password: f.password, full_name: f.full_name, phone: f.phone || undefined });
      await login(f.email, f.password);
      nav(from, { replace: true });
    } catch (x) { setErr(x); } finally { setBusy(false); }
  }
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  return (
    <form className="panel narrow" onSubmit={submit}>
      <h1>{mode === "login" ? "Đăng nhập" : "Tạo tài khoản"}</h1>
      {mode === "register" && <label>Họ tên<input required value={f.full_name} onChange={set("full_name")} /></label>}
      <label>Email<input type="email" required autoComplete="email" value={f.email} onChange={set("email")} /></label>
      <label>Mật khẩu<input type="password" required minLength={8} autoComplete={mode === "login" ? "current-password" : "new-password"} value={f.password} onChange={set("password")} /></label>
      {mode === "register" && <label>Số điện thoại (không bắt buộc)<input value={f.phone} onChange={set("phone")} /></label>}
      {err != null && <ErrorBox error={err} />}
      <button className="btn" disabled={busy}>{busy ? "Đang xử lý…" : mode === "login" ? "Đăng nhập" : "Tạo tài khoản"}</button>
      <button type="button" className="link" onClick={() => setMode(mode === "login" ? "register" : "login")}>
        {mode === "login" ? "Chưa có tài khoản? Tạo mới" : "Đã có tài khoản? Đăng nhập"}
      </button>
    </form>
  );
}
