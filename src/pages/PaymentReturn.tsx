import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { clearPayContext, readPayContext } from "../api/client";
import { bookings } from "../api/endpoints";
import { ErrorBox, Loading, StatusBadge, useLoad } from "../components/ui";

type Provider = "VNPAY" | "SEPAY";
type Result = "PENDING" | "SUCCEEDED" | "FAILED" | "EXPIRED" | "CANCELLED" | "UNKNOWN";

const MAX_POLLS = 20;

function resultFor(status: string): Result {
  if (status === "CONFIRMED") return "SUCCEEDED";
  if (status === "PAYMENT_FAILED") return "FAILED";
  if (status === "EXPIRED") return "EXPIRED";
  if (status === "CANCELLED" || status === "CANCELLATION_PENDING") return "CANCELLED";
  if (status === "HELD" || status === "PAYMENT_PENDING") return "PENDING";
  return "UNKNOWN";
}

export default function PaymentReturn({ provider }: { provider: Provider }) {
  const nav = useNavigate();
  const [params] = useSearchParams();
  // Đọc context một lần lúc mount để clearPayContext() không làm mất bookingId trên màn hình hiện tại.
  const [savedBookingId] = useState(() => readPayContext()?.bookingId ?? "");
  const bookingId =
    params.get("return_booking_id") ??
    params.get("booking_id") ??
    params.get("bookingId") ??
    savedBookingId;

  const [attempt, setAttempt] = useState(0);
  const { data: booking, error, loading, reload } = useLoad(
    signal => (bookingId ? bookings.get(bookingId, signal) : Promise.resolve(undefined)),
    [bookingId]
  );

  useEffect(() => {
    if (!bookingId) {
      // Provider return may omit all merchant references. Do not claim success;
      // send the authenticated customer to the authoritative ticket/booking list.
      nav("/tickets", { replace: true });
      return;
    }
    if (loading || error || !booking) return;

    const current = resultFor(booking.status);
    if (current === "SUCCEEDED") {
      clearPayContext();
      nav(`/tickets?booking_id=${bookingId}`, { replace: true });
      return;
    }
    if (current !== "PENDING") {
      clearPayContext();
      return;
    }
    if (attempt >= MAX_POLLS) return;

    const timer = window.setTimeout(() => {
      setAttempt(n => n + 1);
      reload();
    }, Math.min(1000 * 1.5 ** attempt, 8000));
    return () => window.clearTimeout(timer);
  }, [bookingId, booking, loading, error, attempt, reload, nav]);

  if (!bookingId) return null;
  if (loading && !booking) return <Loading text="Đang xác nhận kết quả thanh toán…" />;
  if (error && !booking) {
    return (
      <ErrorBox
        error={error}
        onRetry={() => {
          setAttempt(0);
          reload();
        }}
      />
    );
  }
  if (!booking) return null;

  const result = resultFor(booking.status);
  const timedOut = result === "PENDING" && attempt >= MAX_POLLS;

  const title =
    result === "SUCCEEDED"
      ? "Thanh toán thành công"
      : result === "FAILED"
        ? "Thanh toán thất bại"
        : result === "EXPIRED"
          ? "Booking đã hết hạn"
          : result === "CANCELLED"
            ? "Booking đã bị hủy"
            : timedOut
              ? "Chưa nhận được xác nhận thanh toán"
              : result === "PENDING"
                ? "Đang xác nhận thanh toán"
                : "Trạng thái booking chưa xác định";

  return (
    <section className="panel narrow">
      <h1>{title}</h1>
      <p className="muted">
        Cổng thanh toán: {provider}. Browser return chỉ là tín hiệu điều hướng; kết quả được xác nhận từ backend.
      </p>
      <p>
        Booking: <code>{booking.booking_id}</code> — <StatusBadge status={booking.status} />
      </p>
      {result === "PENDING" && !timedOut && (
        <p className="notice" role="status">
          Đang chờ IPN/callback. Hệ thống sẽ tự kiểm tra lại.
        </p>
      )}
      {timedOut && (
        <p className="notice err">
          Quá thời gian tự động kiểm tra. Bạn có thể bấm “Kiểm tra lại” hoặc mở trang booking.
        </p>
      )}
      {result === "UNKNOWN" && (
        <p className="notice err">
          Trạng thái booking hiện tại là {booking.status}. Hãy mở lại booking để kiểm tra.
        </p>
      )}
      <div className="row">
        <button
          className="btn ghost"
          disabled={loading}
          onClick={() => {
            setAttempt(0);
            reload();
          }}
        >
          Kiểm tra lại
        </button>
        <Link className="btn" to={`/bookings/${booking.booking_id}`}>
          Xem booking
        </Link>
        <Link className="btn ghost" to="/">
          Về trang chủ
        </Link>
      </div>
    </section>
  );
}