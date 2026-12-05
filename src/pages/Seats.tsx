import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { bookings, catalog } from "../api/endpoints";
import { useAuth } from "../auth/auth";
import { newIdempotencyKey } from "../api/client";
import { ErrorBox, fmtTime, Loading, useLoad, vnd } from "../components/ui";
import type { Seat } from "../types/api";

const MAX = 8;
const keyStore = {
  get: (k: string) => { try { return sessionStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { sessionStorage.setItem(k, v); } catch { /* ignore */ } },
  del: (k: string) => { try { sessionStorage.removeItem(k); } catch { /* ignore */ } },
};

export default function SeatsPage() {
  const { showtimeId = "" } = useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const { data, error, loading, reload } = useLoad(s => catalog.seats(showtimeId, s), [showtimeId]);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>();

  useEffect(() => {
    setSel(new Set());
    setErr(undefined);
  }, [showtimeId]);

  const num = (code: string) => parseInt(code.replace(/\D/g, ""), 10) || 0;
  const rows = useMemo(() => {
    const m = new Map<string, Seat[]>();
    (data?.seats ?? []).forEach(s => { const r = s.seat_code.match(/^[A-Za-z]+/)?.[0] ?? "?"; m.set(r, [...(m.get(r) ?? []), s]); });
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([r, ss]) => [r, ss.sort((x, y) => num(x.seat_code) - num(y.seat_code))] as const);
  }, [data]);
  const aisles = data?.aisle_after_seats?.length ? data.aisle_after_seats : (data?.aisle_after_seat ? [data.aisle_after_seat] : []); // legacy fallback

  const chosen = (data?.seats ?? []).filter(s => sel.has(s.seat_id));
  const estimate = chosen.reduce((a, s) => a + s.price_amount, 0); // chỉ để tham khảo; tổng tiền chính thức do backend trả về

  function toggle(s: Seat) {
    if (s.status !== "AVAILABLE") return;
    const n = new Set(sel);
    if (n.has(s.seat_id)) n.delete(s.seat_id);
    else if (n.size < MAX) n.add(s.seat_id);
    setSel(n);
  }

  async function book() {
    if (!user) { nav("/login", { state: { from: `/showtimes/${showtimeId}/seats` } }); return; }
    const ids = [...sel].sort();
    // Khóa idempotency gắn với nội dung yêu cầu, lưu qua refresh để không tạo booking trùng.
    const storeKey = `cinesoa.idem.${showtimeId}.${ids.join(",")}`;
    let key = keyStore.get(storeKey);
    if (!key) { key = newIdempotencyKey(); keyStore.set(storeKey, key); }
    setBusy(true); setErr(undefined);
    try {
      const b = await bookings.create(showtimeId, ids, key);
      keyStore.del(storeKey);
      nav(`/bookings/${b.booking_id}`);
    } catch (e) {
      const code = (e as { code?: string }).code;
      // Lỗi nghiệp vụ là kết quả cuối cùng → lần bấm sau là một lần thử mới. Lỗi mạng/5xx giữ key để retry.
      if (code && !["NETWORK_ERROR", "SERVER_ERROR"].includes(code)) keyStore.del(storeKey);
      if (code === "SEAT_UNAVAILABLE") { setSel(new Set()); reload(); }
      setErr(e);
    } finally { setBusy(false); }
  }

  if (loading) return <Loading text="Đang tải sơ đồ ghế…" />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return null;

  return (
    <>
      <h1>{data.movie_title}</h1>
      <p className="muted">{data.auditorium_name} · {fmtTime(data.start_at)}</p>
      <div className="screen" aria-hidden>MÀN HÌNH</div>
      <div className="seatmap" role="group" aria-label="Sơ đồ ghế">
        {rows.map(([r, ss]) => (
          <div className="seat-row" key={r}>
            <span className="row-label">{r}</span>
            {ss.map(s => (
              <span key={s.seat_id} className="seat-wrap">
                <button type="button"
                  className={`seat ${s.seat_type === "VIP" ? "vip" : ""} ${s.status.toLowerCase()} ${sel.has(s.seat_id) ? "selected" : ""}`}
                  disabled={s.status !== "AVAILABLE"} aria-pressed={sel.has(s.seat_id)}
                  aria-label={`Ghế ${s.seat_code}, ${s.seat_type}, ${vnd(s.price_amount)}, ${s.status}`}
                  onClick={() => toggle(s)}>{s.seat_code}</button>
                {aisles.includes(num(s.seat_code)) && <span className="aisle" aria-hidden />}
              </span>
            ))}
          </div>
        ))}
      </div>
      <ul className="legend">
        <li><i className="seat available" /> Còn trống</li><li><i className="seat selected" /> Đang chọn</li>
        <li><i className="seat held" /> Đang giữ</li><li><i className="seat sold" /> Đã bán</li><li><i className="seat vip available" /> VIP</li>
      </ul>
      <div className="bar">
        <div>
          <b>{chosen.length ? chosen.map(s => s.seat_code).join(", ") : "Chưa chọn ghế"}</b>
          <div className="muted small">Tối đa {MAX} ghế · Tạm tính {vnd(estimate)}</div>
        </div>
        <button className="btn" disabled={!chosen.length || busy} onClick={book}>{busy ? "Đang giữ ghế…" : user ? "Giữ ghế và tiếp tục" : "Đăng nhập để đặt vé"}</button>
      </div>
      {err != null && <ErrorBox error={err} />}
      {(err as { code?: string } | undefined)?.code === "DUPLICATE_OPEN_BOOKING" && <p><Link to="/tickets">Xem booking đang mở của bạn →</Link></p>}
      {!user && <p className="muted small">Bạn cần <Link to="/login" state={{ from: `/showtimes/${showtimeId}/seats` }}>đăng nhập</Link> để giữ ghế.</p>}
    </>
  );
}
