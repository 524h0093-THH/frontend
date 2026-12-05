import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import QRCode from "qrcode";
import { bookings, tickets } from "../api/endpoints";
import { Empty, ErrorBox, fmtTime, Loading, Pager, StatusBadge, useLoad, vnd } from "../components/ui";
import type { Ticket } from "../types/api";

const LIMIT = 10;
// GET /tickets không bao giờ trả qr_token (backend chỉ lưu hash). Raw token chỉ có từ reissue;
// giữ trong bộ nhớ của tab (mất khi tải lại trang, không ghi storage) để điều hướng SPA không làm mất QR.
const qrMemory = new Map<string, string>();
const BOOKING_STATUSES = ["CONFIRMED", "HELD", "PAYMENT_PENDING", "PAYMENT_FAILED", "CANCELLED", "EXPIRED"];

// Render QR từ raw qr_token backend trả về; token chỉ nằm trong state, không ghi vào storage/log.
function Qr({ token, label }: { token: string; label: string }) {
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    let live = true;
    setSrc(undefined);
    QRCode.toDataURL(token, { margin: 1, width: 240, errorCorrectionLevel: "M" })
      .then(u => { if (live) setSrc(u); })
      .catch(() => { if (live) setSrc(undefined); });
    return () => { live = false; };
  }, [token]);
  return src
    ? <img className="qr" src={src} alt={`Mã QR vé ${label}`} width={240} height={240} />
    : <div className="qr ph">Đang tạo QR…</div>;
}

function TicketCard({ t }: { t: Ticket }) {
  const [token, setToken] = useState<string | undefined>(() => qrMemory.get(t.ticket_id));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>();

  async function issue() {
    const msg = token
      ? "Cấp lại mã QR? Mã hiện tại sẽ không còn dùng được."
      : "Tạo mã QR mới cho vé này? Mã QR cũ (nếu có) sẽ không còn dùng được.";
    if (!window.confirm(msg)) return;
    setBusy(true);
    setErr(undefined);
    try {
      const r = await tickets.reissueQr(t.ticket_id);
      qrMemory.set(t.ticket_id, r.qr_token);
      setToken(r.qr_token);
    } catch (e) {
      setErr(e);
    } finally {
      setBusy(false);
    }
  }

  const usable = t.status === "ACTIVE";
  return (
    <article className="ticket">
      <div className="ticket-main">
        <h2>{t.movie_title}</h2>
        <p>{t.auditorium_name} · {fmtTime(t.showtime_start_at)}</p>
        <p className="seatcode">{t.seat_code}</p>
        <StatusBadge status={t.status} />
        {usable && (
          <div className="row">
            <button className="btn ghost" disabled={busy} onClick={issue}>
              {busy ? "Đang xử lý…" : token ? "Cấp lại QR" : "Hiện mã QR"}
            </button>
          </div>
        )}
        {err != null && <ErrorBox error={err} />}
      </div>
      <div className="ticket-qr">
        {usable && token
          ? <Qr token={token} label={t.seat_code} />
          : <p className="muted small">{usable ? "Nhấn “Hiện mã QR” để tạo mã dùng tại quầy check-in." : "Vé không còn hiệu lực."}</p>}
      </div>
    </article>
  );
}

function TicketList({ bookingId }: { bookingId: string }) {
  const { data, error, loading, reload } = useLoad(s => tickets.byBooking(bookingId, s), [bookingId]);
  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBox error={error} onRetry={reload} />;
  if (!data?.items.length) {
    return (
      <Empty>
        Vé đang được phát hành. <button className="link" onClick={reload}>Tải lại</button>
      </Empty>
    );
  }

  return (
    <div className="tickets">
      {data.items.map(t => (
        <TicketCard key={t.ticket_id} t={t} />
      ))}
    </div>
  );
}

function MyBookings() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  // Backend trả toàn bộ booking của khách, không hỗ trợ page/status → lọc và cắt trang ở client (chỉ để hiển thị).
  const { data, error, loading, reload } = useLoad(s => bookings.list(s), []);
  const all = (data?.items ?? []).filter(b => !status || b.status === status);
  const pages = Math.max(1, Math.ceil(all.length / LIMIT));
  const cur = Math.min(page, pages);
  const shown = all.slice((cur - 1) * LIMIT, cur * LIMIT);

  return (
    <>
      <div className="row">
        <label className="inline">
          Trạng thái
          <select
            value={status}
            onChange={e => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả</option>
            {BOOKING_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <button className="btn ghost" onClick={reload} disabled={loading}>Làm mới</button>
      </div>

      {loading && !data && <Loading />}
      {error != null && <ErrorBox error={error} onRetry={reload} />}
      {data && !all.length && (
        <Empty>
          {status ? "Không có booking nào ở trạng thái này." : "Bạn chưa có booking nào."} <Link to="/">Chọn phim</Link>
        </Empty>
      )}

      {shown.length > 0 && (
        <>
          <ul className="lines">
            {shown.map(b => {
              const payable = b.status === "HELD" || b.status === "PAYMENT_PENDING";
              return (
                <li key={b.booking_id}>
                  <div>
                    <Link to={`/bookings/${b.booking_id}`}>
                      <b>{b.items.map(i => i.seat_code).join(", ") || b.booking_id.slice(0, 8)}</b>
                    </Link>
                    {b.created_at && <div className="muted small">{fmtTime(b.created_at)}</div>}
                  </div>
                  <span>{vnd(b.total_amount)}</span>
                  <StatusBadge status={b.status} />
                  <div className="row">
                    {payable && (
                      <Link className="btn" to={`/bookings/${b.booking_id}/payment`}>Thanh toán</Link>
                    )}
                    {b.status === "CONFIRMED" && (
                      <Link className="btn ghost" to={`/tickets?booking_id=${b.booking_id}`}>Xem vé</Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <Pager page={cur} limit={LIMIT} total={all.length} onPage={setPage} />
        </>
      )}
    </>
  );
}

export default function TicketsPage() {
  const [sp] = useSearchParams();
  const id = sp.get("booking_id");
  return (
    <>
      <h1>{id ? "Chi tiết vé" : "Vé & Booking của tôi"}</h1>
      {id ? (
        <>
          <p className="row">
            <Link to="/tickets">← Danh sách booking</Link>
            <Link to={`/bookings/${id}`}>Xem booking</Link>
          </p>
          <TicketList bookingId={id} />
        </>
      ) : (
        <MyBookings />
      )}
    </>
  );
}