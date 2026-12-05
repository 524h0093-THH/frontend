import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { bookings } from "../api/endpoints";
import { ApiError, savePayContext } from "../api/client";
import { Countdown, ErrorBox, Loading, useLoad } from "../components/ui";
import type { Provider } from "../types/api";

type Phase = "idle" | "preparing" | "ready" | "stopped" | "timeout";
const MAX_POLLS = 20;

export default function PaymentPage() {
  const { bookingId = "" } = useParams();
  const { data: b, error, loading, reload } = useLoad(s => bookings.get(bookingId, s), [bookingId]);
  const [provider, setProvider] = useState<Provider>("VNPAY");
  const [phase, setPhase] = useState<Phase>("idle");
  const [payUrl, setPayUrl] = useState<string>();
  const [err, setErr] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const ac = useRef<AbortController | null>(null);
  const timer = useRef<number>();

  const stop = useCallback(() => { ac.current?.abort(); window.clearTimeout(timer.current); }, []);
  useEffect(() => stop, [stop]); // dừng polling khi unmount

  // 202 → đang chuẩn bị, poll với backoff (không coi là lỗi). 200 → có pay_url. 409/404 → dừng.
  const poll = useCallback((n = 0) => {
    stop();
    const c = new AbortController();
    ac.current = c;
    setPhase("preparing");
    bookings.paymentLink(bookingId, c.signal).then(r => {
      if (r.status === 200 && r.data.pay_url) { setPayUrl(r.data.pay_url); setPhase("ready"); return; }
      if (n + 1 >= MAX_POLLS) { setPhase("timeout"); return; }
      timer.current = window.setTimeout(() => poll(n + 1), Math.min(1000 * 1.5 ** n, 8000));
    }).catch(e => {
      if (c.signal.aborted) return;
      if (e instanceof ApiError && e.code === "NETWORK_ERROR" && n + 1 < MAX_POLLS) { timer.current = window.setTimeout(() => poll(n + 1), 4000); return; }
      setErr(e); setPhase("stopped"); reload();
    });
  }, [bookingId, reload, stop]);

  // Refresh trang khi booking đã PAYMENT_PENDING: tiếp tục poll, không tạo payment attempt mới.
  useEffect(() => { if (b?.status === "PAYMENT_PENDING" && phase === "idle") poll(); }, [b?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (b && b.status !== "HELD" && b.status !== "PAYMENT_PENDING") stop();
  }, [b?.status, stop]); // eslint-disable-line react-hooks/exhaustive-deps

  async function pay() {
    setBusy(true); setErr(undefined);
    try { savePayContext({ bookingId, provider }); await bookings.pay(bookingId, provider); reload(); poll(); }
    catch (e) { setErr(e); reload(); } finally { setBusy(false); }
  }

  if (loading && !b) return <Loading />;
  if (error && !b) return <ErrorBox error={error} onRetry={reload} />;
  if (!b) return null;

  const payable = b.status === "HELD" || b.status === "PAYMENT_PENDING";
  if (!payable) {
    return <div className="notice err">Booking ở trạng thái <b>{b.status}</b> nên không thể thanh toán. <Link to={`/bookings/${bookingId}`}>Xem booking</Link></div>;
  }

  return (
    <section className="panel narrow">
      <h1>Thanh toán</h1>
      <p>Hạn thanh toán: <Countdown until={b.effective_expires_at} onZero={() => { stop(); reload(); }} /></p>
      {b.status === "HELD" && phase === "idle" && (
        <>
          <fieldset>
            <legend>Cổng thanh toán</legend>
            {(["VNPAY", "SEPAY"] as Provider[]).map(p => (
              <label key={p} className="inline"><input type="radio" name="prov" checked={provider === p} onChange={() => setProvider(p)} /> {p}</label>
            ))}
          </fieldset>
          <button className="btn" disabled={busy} onClick={pay}>{busy ? "Đang gửi…" : "Thanh toán"}</button>
        </>
      )}
      {phase === "preparing" && <p role="status" className="notice">Đang chuẩn bị liên kết thanh toán… vui lòng đợi.</p>}
      {phase === "ready" && payUrl && (
        <>
          <p className="notice ok">Liên kết thanh toán đã sẵn sàng.</p>
          <a className="btn" href={payUrl} onClick={() => savePayContext({ bookingId, provider })}>Đến cổng thanh toán</a>
          <p className="muted small">Sau khi thanh toán, hệ thống sẽ tự đưa bạn về trang kết quả; bạn cũng có thể mở lại <Link to={`/bookings/${bookingId}`}>trang booking</Link> để xem.</p>
        </>
      )}
      {phase === "timeout" && (
        <div className="notice err">Liên kết chưa sẵn sàng sau nhiều lần thử.
          <div className="row"><button className="btn ghost" onClick={() => poll()}>Thử lại</button><Link to={`/bookings/${bookingId}`}>Về booking</Link></div></div>
      )}
      {err != null && <ErrorBox error={err} />}
    </section>
  );
}
