import type { ApiErrorBody } from "../types/api";

const BASE: string = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
const KEY = "cinesoa.token";

// Chỉ giữ JWT của người dùng trong sessionStorage. Không có secret dịch vụ/provider ở frontend.
export const tokenStore = {
  get: () => { try { return sessionStorage.getItem(KEY); } catch { return null; } },
  set: (t: string) => { try { sessionStorage.setItem(KEY, t); } catch { /* ignore */ } },
  clear: () => { try { sessionStorage.removeItem(KEY); } catch { /* ignore */ } },
};

const PAY_CTX = "cinesoa.payContext";
export interface PayContext { bookingId: string; provider?: string }
// Provider return thường mở/đi qua context trình duyệt khác; dùng localStorage
// để giữ booking context qua redirect, nhưng chỉ dùng nó để chọn booking cần
// hỏi backend. Không dùng context/query của provider làm bằng chứng thanh toán.
export const savePayContext = (c: PayContext) => { try { localStorage.setItem(PAY_CTX, JSON.stringify(c)); } catch { /* ignore */ } };
export const readPayContext = (): PayContext | null => {
  try {
    const raw = localStorage.getItem(PAY_CTX) ?? sessionStorage.getItem(PAY_CTX);
    return raw ? (JSON.parse(raw) as PayContext) : null;
  } catch { return null; }
};
export const clearPayContext = () => { try { localStorage.removeItem(PAY_CTX); } catch { /* ignore */ } };

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details: Record<string, unknown> = {}) {
    super(message);
  }
}

let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (fn: (() => void) | null) => { onUnauthorized = fn; };

export interface ReqOpts {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  query?: Record<string, string | number | undefined | null>;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}
export interface Res<T> { status: number; data: T }

export async function request<T>(path: string, o: ReqOpts = {}): Promise<Res<T>> {
  const qs = new URLSearchParams();
  Object.entries(o.query ?? {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== "") qs.set(k, String(v)); });
  const q = qs.toString();
  const url = `${BASE}/api/v1${path}${q ? `?${q}` : ""}`;
  const headers: Record<string, string> = { Accept: "application/json", ...o.headers };
  const t = tokenStore.get();
  if (t) headers.Authorization = `Bearer ${t}`;
  if (o.body !== undefined) headers["Content-Type"] = "application/json";

  let res: Response;
  try {
    res = await fetch(url, { method: o.method ?? "GET", headers, body: o.body === undefined ? undefined : JSON.stringify(o.body), signal: o.signal });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiError(0, "NETWORK_ERROR", "Không kết nối được máy chủ");
  }
  const text = await res.text();
  let json: unknown = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* non-JSON */ }

  if (!res.ok) {
    const b = (json ?? {}) as ApiErrorBody & { detail?: unknown };
    const code = b.error_code ?? (res.status === 422 ? "VALIDATION_ERROR" : res.status === 401 ? "UNAUTHORIZED" : res.status === 403 ? "FORBIDDEN" : res.status === 429 ? "RATE_LIMITED" : res.status >= 500 ? "SERVER_ERROR" : "ERROR");
    if (res.status === 401 && t) onUnauthorized?.();
    throw new ApiError(res.status, code, b.message ?? `Lỗi ${res.status}`, b.details ?? (b.detail ? { detail: b.detail } : {}));
  }
  return { status: res.status, data: json as T };
}

const VI: Record<string, string> = {
  // booking
  SEAT_UNAVAILABLE: "Có ghế vừa được người khác giữ hoặc bán. Hãy chọn ghế khác.",
  DUPLICATE_SEAT: "Danh sách ghế bị trùng. Hãy chọn lại.",
  BOOKING_WINDOW_CLOSED: "Suất chiếu đã đóng đặt vé.",
  DUPLICATE_OPEN_BOOKING: "Bạn đang có booking mở cho suất chiếu này. Hãy thanh toán hoặc hủy booking đó trước.",
  BOOKING_EXPIRED: "Booking đã hết hạn. Hãy đặt lại từ sơ đồ ghế.",
  BOOKING_NOT_PAYABLE: "Booking không còn ở trạng thái có thể thanh toán.",
  BOOKING_NOT_PAYMENT_PENDING: "Booking chưa ở bước chờ thanh toán.",
  BOOKING_NOT_CONFIRMABLE: "Booking không còn ở trạng thái có thể xác nhận.",
  BOOKING_NOT_CANCELLABLE: "Booking ở trạng thái hiện tại không thể hủy.",
  ALREADY_PAID: "Booking đã được thanh toán.",
  OUTSIDE_CANCEL_WINDOW: "Đã quá thời hạn cho phép hủy booking đã thanh toán.",
  TICKET_NOT_READY_FOR_CANCELLATION: "Vé đang được phát hành, chưa thể hủy lúc này. Hãy thử lại sau ít phút.",
  IDEMPOTENCY_CONFLICT: "Yêu cầu trùng khóa nhưng khác nội dung. Hãy thử lại từ đầu.",
  // ticket / check-in
  TICKET_NOT_FOUND: "Không tìm thấy vé ứng với mã QR này.",
  TICKET_NOT_ACTIVE: "Vé không ở trạng thái hợp lệ.",
  TICKET_ALREADY_USED: "Vé đã được sử dụng.",
  TICKET_CANCELLED: "Vé đã bị hủy, không thể dùng.",
  CHECKIN_WINDOW: "Ngoài khung giờ check-in của suất chiếu.",
  QR_REISSUE_COOLDOWN: "Vừa cấp mã QR gần đây. Hãy đợi khoảng 1 phút rồi thử lại.",
  // admin
  REFUND_NOT_RETRYABLE: "Chỉ refund ở trạng thái FAILED mới thử lại được.",
  // identity
  DUPLICATE_EMAIL: "Email này đã được đăng ký.",
  // chung
  NOT_FOUND: "Không tìm thấy dữ liệu yêu cầu.",
  CONFLICT: "Thao tác xung đột với trạng thái hiện tại.",
  NETWORK_ERROR: "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.",
  UNAUTHORIZED: "Phiên đăng nhập hết hạn hoặc thông tin đăng nhập không đúng.",
  FORBIDDEN: "Bạn không có quyền thực hiện thao tác này.",
  VALIDATION_ERROR: "Dữ liệu gửi lên không hợp lệ.",
  RATE_LIMITED: "Bạn thao tác quá nhanh. Hãy đợi vài giây rồi thử lại.",
  SERVER_ERROR: "Máy chủ đang gặp sự cố. Thử lại sau.",
  INTERNAL: "Máy chủ đang gặp sự cố. Thử lại sau.",
};
export function describeError(e: unknown): { code: string; text: string; extra?: string } {
  if (e instanceof ApiError) {
    const extra = e.details?.prior_checked_in_at
      ? `Đã check-in lúc ${new Date(String(e.details.prior_checked_in_at)).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}${e.details.prior_checked_in_by_name ? ` bởi ${String(e.details.prior_checked_in_by_name)}` : ""}`
      : undefined;
    return { code: e.code, text: VI[e.code] ?? e.message, extra };
  }
  return { code: "UNKNOWN", text: "Có lỗi không xác định." };
}

// crypto.randomUUID chỉ có trong secure context (https/localhost). Dự phòng bằng getRandomValues.
export function newIdempotencyKey(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  const b = c.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map(x => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
