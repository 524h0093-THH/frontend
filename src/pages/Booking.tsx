import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { bookings } from "../api/endpoints";
import { Countdown, ErrorBox, fmtTime, Loading, StatusBadge, useLoad, vnd } from "../components/ui";

export default function BookingPage() {
  const { bookingId = "" } = useParams();
  const { data: b, error, loading, reload } = useLoad(s => bookings.get(bookingId, s), [bookingId]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>();
  const [msg, setMsg] = useState<string>();

  // Booking đang chờ thanh toán: làm mới định kỳ, dừng khi terminal/unmount.
  useEffect(() => {
    if (!b || b.status !== "PAYMENT_PENDING") return;
    const id = setInterval(reload, 5000);
    return () => clearInterval(id);
  }, [b?.status, reload]); // eslint-disable-line react-hooks/exhaustive-deps

  const onZero = useCallback(() => reload(), [reload]);

  // Hủy là bất đồng bộ (CANCELLATION_PENDING): hỏi lại backend đến khi booking CANCELLED, tối đa ~40s, dừng khi unmount.
  const [cancelling, setCancelling] = useState(false);
  const isCancelling = cancelling || b?.status === "CANCELLATION_PENDING";

  useEffect(() => {
    if (b?.status === "CANCELLED") {
      setCancelling(false);
      setMsg(m => (m === "Đã nhận yêu cầu hủy, đang xử lý…" ? "Đã hủy booking." : m));
      return;
    }
    if (!isCancelling) return;
    let n = 0;
    const id = setInterval(() => {
      if (++n > 20) {
        clearInterval(id);
        setCancelling(false);
      } else {
        reload();
      }
    }, 2000);
    return () => clearInterval(id);
  }, [isCancelling, b?.status, reload]);

  async function cancel() {
    const paid = b?.status === "CONFIRMED";
    if (
      !window.confirm(
        paid
          ? "Hủy booking đã thanh toán? Vé sẽ bị hủy và ghế được giải phóng. Hệ thống hiện chưa hỗ trợ hoàn tiền tự động."
          : "Hủy booking và nhả ghế?"
      )
    ) {
      return;
    }
    setBusy(true);
    setErr(undefined);
    setMsg(undefined);
    try {
      const r = await bookings.cancel(bookingId, "CUSTOMER_CANCEL");
      if (r.status === "CANCELLATION_PENDING") setCancelling(true);
      setMsg(
        r.status === "CANCELLATION_PENDING"
          ? "Đã nhận yêu cầu hủy, đang xử lý…"
          : r.refund_status === "NOT_SUPPORTED"
            ? "Đã hủy booking. Hiện hệ thống chưa hỗ trợ hoàn tiền."
            : "Đã hủy booking."
      );
      reload();
    } catch (e) {
      setErr(e);
    } finally {
      setBusy(false);
    }
  }

  if (loading && !b) return <Loading />;
  if (error && !b) return <ErrorBox error={error} onRetry={reload} />;
  if (!b) return null;

  // Nút thanh toán chỉ hiện khi backend nói booking còn thanh toán được.
  const payable = b.status === "HELD" || b.status === "PAYMENT_PENDING";
  const cancellable = b.status === "HELD" || b.status === "CONFIRMED";

  return (
    <>
      <h1>
        Booking <StatusBadge status={b.status} />
      </h1>
      <section className="panel">
        <ul className="lines">
          {b.items.map(i => (
            <li key={i.booking_item_id}>
              <b>{i.seat_code}</b>
              <span>{i.seat_type}</span>
              <span>{vnd(i.unit_price_amount)}</span>
            </li>
          ))}
        </ul>
        <p className="total">
          Tổng: <b>{vnd(b.total_amount)}</b>
        </p>
        {payable && b.effective_expires_at && (
          <p>
            Giữ ghế đến <b>{fmtTime(b.effective_expires_at)}</b> — còn{" "}
            <Countdown until={b.effective_expires_at} onZero={onZero} />
          </p>
        )}
        {b.refund && (
          <p className="notice">
            Hoàn tiền: <StatusBadge status={b.refund.status} />
            {b.refund.amount != null && ` ${vnd(b.refund.amount)}`}
          </p>
        )}
        <div className="row">
          {payable && (
            <Link className="btn" to={`/bookings/${b.booking_id}/payment`}>
              {b.status === "HELD" ? "Thanh toán" : "Tiếp tục thanh toán"}
            </Link>
          )}
          {b.status === "CONFIRMED" && (
            <Link className="btn" to={`/tickets?booking_id=${b.booking_id}`}>
              Xem vé và QR
            </Link>
          )}
          {cancellable && (
            <button className="btn danger" disabled={busy || isCancelling} onClick={cancel}>
              {isCancelling ? "Đang hủy…" : "Hủy booking"}
            </button>
          )}
        </div>
        {b.status === "EXPIRED" && <p className="notice err">Booking đã hết hạn. Hãy chọn lại ghế.</p>}
        {b.status === "PAYMENT_FAILED" && (
          <p className="notice err">Thanh toán thất bại và ghế đã được nhả. Hãy đặt lại.</p>
        )}
        {b.status === "CANCELLATION_PENDING" && !msg && (
          <p className="notice" role="status">
            Yêu cầu hủy đang được xử lý…
          </p>
        )}
        {msg && <p className="notice">{msg}</p>}
        {err != null && <ErrorBox error={err} />}
      </section>
    </>
  );
}