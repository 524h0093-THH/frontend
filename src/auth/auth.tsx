import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { auth as authApi } from "../api/endpoints";
import { setUnauthorizedHandler, tokenStore } from "../api/client";
import type { Me, Role } from "../types/api";

interface Ctx { user: Me | null; loading: boolean; login: (email: string, pw: string) => Promise<void>; logout: () => void }
const AuthCtx = createContext<Ctx>(null as unknown as Ctx);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Me | null>(null);
  const [loading, setLoading] = useState(!!tokenStore.get());

  const logout = useCallback(() => { tokenStore.clear(); setUser(null); }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    if (!tokenStore.get()) return;
    const ac = new AbortController();
    // Role lấy từ backend (/users/me), không tin payload JWT phía client.
    authApi.me(ac.signal).then(setUser).catch(() => { if (!ac.signal.aborted) logout(); }).finally(() => { if (!ac.signal.aborted) setLoading(false); });
    return () => { ac.abort(); setUnauthorizedHandler(null); };
  }, [logout]);

  const login = useCallback(async (email: string, pw: string) => {
    const r = await authApi.login(email, pw);
    tokenStore.set(r.access_token);
    setUser(await authApi.me());
  }, []);

  const value = useMemo(() => ({ user, loading, login, logout }), [user, loading, login, logout]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

// Chỉ là guard UI; backend vẫn là nơi áp dụng phân quyền thật.
export function RequireRole({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <p className="muted pad">Đang kiểm tra phiên đăng nhập…</p>;
  if (!user) return <Navigate to="/login" state={{ from: loc.pathname + loc.search }} replace />;
  if (roles && !roles.includes(user.role)) {
    return <div className="notice err pad"><b>Không có quyền truy cập.</b> Tài khoản {user.role} không được vào khu vực này.</div>;
  }
  return <>{children}</>;
}
