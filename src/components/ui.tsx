import { useCallback, useEffect, useState, type ReactNode } from "react";
import { describeError } from "../api/client";

export const vnd = (n: number) => new Intl.NumberFormat("vi-VN").format(n) + " ₫";
export const fmtTime = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" }) : "—";

export function Loading({ text = "Đang tải…" }: { text?: string }) { return <p className="muted pad" role="status">{text}</p>; }

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const d = describeError(error);
  return (
    <div className="notice err" role="alert">
      <b>{d.text}</b>
      {d.extra && <div>{d.extra}</div>}
      <div className="muted small">Mã lỗi: {d.code}</div>
      {onRetry && <button className="btn ghost" onClick={onRetry}>Thử lại</button>}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) { return <p className="empty">{children}</p>; }

const TONE: Record<string, string> = {
  CONFIRMED: "ok", SUCCEEDED: "ok", REFUNDED: "ok", ACTIVE: "ok", AVAILABLE: "ok",
  HELD: "warn", PAYMENT_PENDING: "warn", PENDING: "warn", INITIATED: "warn", REQUESTED: "warn", PROCESSING: "warn", CANCELLATION_PENDING: "warn", REFUND_REQUIRED: "warn",
  CANCELLED: "bad", EXPIRED: "bad", FAILED: "bad", PAYMENT_FAILED: "bad", USED: "bad", SOLD: "bad", MANUAL_REVIEW: "bad",
};
export const StatusBadge = ({ status }: { status: string }) => <span className={`badge ${TONE[status] ?? ""}`}>{status}</span>;

// Chỉ hiển thị đếm ngược; mốc hạn do backend quyết định. Khi về 0 gọi onZero để tải lại trạng thái từ backend.
export function Countdown({ until, onZero }: { until?: string; onZero?: () => void }) {
  const [left, setLeft] = useState(() => (until ? new Date(until).getTime() - Date.now() : 0));
  useEffect(() => {
    if (!until) return;
    const end = new Date(until).getTime();
    let fired = false;
    const tick = () => {
      const l = end - Date.now();
      setLeft(l);
      if (l <= 0 && !fired) { fired = true; onZero?.(); }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [until, onZero]);
  if (!until) return null;
  if (left <= 0) return <span className="badge bad">Đã hết hạn</span>;
  const s = Math.floor(left / 1000);
  return <span className="count">{String(Math.floor(s / 60)).padStart(2, "0")}:{String(s % 60).padStart(2, "0")}</span>;
}

export function Pager({ page, limit, total, onPage }: { page: number; limit: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  return (
    <div className="pager">
      <button className="btn ghost" disabled={page <= 1} onClick={() => onPage(page - 1)}>Trước</button>
      <span>Trang {page}/{pages} · {total} mục</span>
      <button className="btn ghost" disabled={page >= pages} onClick={() => onPage(page + 1)}>Sau</button>
    </div>
  );
}

// Tải dữ liệu có AbortController; trả về trạng thái loading/error/data thống nhất.
export function useLoad<T>(fn: (s: AbortSignal) => Promise<T>, deps: unknown[]) {
  const [state, set] = useState<{ data?: T; error?: unknown; loading: boolean }>({ loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const ac = new AbortController();
    set(s => ({ ...s, loading: true, error: undefined }));
    fn(ac.signal).then(data => set({ data, loading: false })).catch(error => { if (!ac.signal.aborted) set({ error, loading: false }); });
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  const reload = useCallback(() => setTick(t => t + 1), []);
  return { ...state, reload };
}
