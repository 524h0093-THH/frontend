import { request } from "./client";
import type * as T from "../types/api";

type Q = Record<string, string | number | undefined | null>;
export type CancellationReason = "CUSTOMER_CANCEL";
const S = (signal?: AbortSignal) => ({ signal });

export const auth = {
  login: (email: string, password: string) => request<T.LoginResult>("/auth/login", { method: "POST", body: { email, password } }).then(r => r.data),
  register: (b: { email: string; password: string; full_name: string; phone?: string }) => request("/auth/register", { method: "POST", body: b }).then(r => r.data),
  me: (signal?: AbortSignal) => request<T.Me>("/users/me", S(signal)).then(r => r.data),
};

export const catalog = {
  movies: (q: Q, signal?: AbortSignal) => request<T.Page<T.Movie>>("/movies", { query: q, ...S(signal) }).then(r => r.data),
  showtimes: (movieId: string, date?: string, signal?: AbortSignal) =>
    request<T.Page<T.Showtime>>(`/movies/${movieId}/showtimes`, { query: { date }, ...S(signal) }).then(r => r.data),
  seats: (showtimeId: string, signal?: AbortSignal) => request<T.SeatMap>(`/showtimes/${showtimeId}/seats`, S(signal)).then(r => r.data),
};

export const bookings = {
  create: (showtime_id: string, seat_ids: string[], idempotencyKey: string) =>
    request<T.Booking>("/bookings", { method: "POST", body: { showtime_id, seat_ids }, headers: { "Idempotency-Key": idempotencyKey } }).then(r => r.data),
  // GET /bookings hiện trả toàn bộ booking của khách ({items}), không có page/limit/status → phân trang/lọc ở client.
  list: (signal?: AbortSignal) => request<{ items: T.Booking[] }>("/bookings", S(signal)).then(r => r.data),
  get: (id: string, signal?: AbortSignal) => request<T.Booking>(`/bookings/${id}`, S(signal)).then(r => r.data),
  pay: (id: string, provider: T.Provider) => request<T.PayAccepted>(`/bookings/${id}/pay`, { method: "POST", body: { provider } }).then(r => r.data),
  paymentLink: (id: string, signal?: AbortSignal) => request<T.PaymentLink>(`/bookings/${id}/payment-link`, S(signal)), // giữ status: 200 vs 202
  cancel: (id: string, reason: CancellationReason = "CUSTOMER_CANCEL") =>
    request<{ status: string; refund_status?: string; message?: string }>(`/bookings/${id}/cancel`, {
      method: "POST",
      body: { reason },
    }).then(r => r.data),
};

export const tickets = {
  byBooking: (bookingId: string, signal?: AbortSignal) => request<{ items: T.Ticket[] }>("/tickets", { query: { booking_id: bookingId }, ...S(signal) }).then(r => r.data),
  reissueQr: (ticketId: string) => request<T.QrReissue>(`/tickets/${ticketId}/qr/reissue`, { method: "POST" }).then(r => r.data),
  checkIn: (qr_token: string) => request<T.CheckInResult>("/check-ins", { method: "POST", body: { qr_token } }).then(r => r.data),
};

export type AdminResource = "bookings" | "payments" | "refunds" | "tickets";
export type AdminQuery = { page: number; limit: number; status?: string };

// Tên tham số khác nhau theo service: booking → page_size + status_filter; ticket → limit + status_filter; payment → limit + status.
export const admin = {
  list: (resource: AdminResource, q: AdminQuery, signal?: AbortSignal) => {
    const status = q.status || undefined;
    const query = resource === "bookings"
      ? { page: q.page, page_size: q.limit, status_filter: status }
      : resource === "tickets"
        ? { page: q.page, limit: q.limit, status_filter: status }
        : { page: q.page, limit: q.limit, status };
    return request<T.Page<Record<string, unknown>>>(`/admin/${resource}`, { query, ...S(signal) }).then(r => r.data);
  },
  // Backend: ADMIN only, reason bắt buộc, FAILED -> REQUESTED + audit REFUND_ADMIN_RETRY.
  retryRefund: (refundId: string, reason: string) =>
    request<{ refund_id: string; status: string }>(`/admin/refunds/${refundId}/retry`, { method: "POST", body: { reason } }).then(r => r.data),
};
