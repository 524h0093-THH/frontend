import { useEffect, useState, type FormEvent } from "react";
import { NavLink, useParams } from "react-router-dom";
import { admin } from "../api/endpoints";
import { Empty, ErrorBox, fmtTime, Loading, Pager, StatusBadge, useLoad, vnd } from "../components/ui";

type Res = "bookings" | "payments" | "refunds" | "tickets";
interface Col { key: string; label: string; kind?: "status" | "money" | "time" }
interface Cfg { title: string; statuses: string[]; cols: Col[]; idKey: string }

// Cột và tham số lọc bám đúng response của từng service (booking/payment/ticket admin endpoints).
const CFG: Record<Res, Cfg> = {
  bookings: { title: "Booking", idKey: "booking_id",
    statuses: ["HELD", "PAYMENT_PENDING", "CONFIRMED", "PAYMENT_FAILED", "CANCELLED", "EXPIRED"],
    cols: [{ key: "booking_id", label: "Booking" }, { key: "user_id", label: "Khách" }, { key: "showtime_id", label: "Suất chiếu" }, { key: "status", label: "Trạng thái", kind: "status" }, { key: "total_amount", label: "Tổng", kind: "money" }, { key: "created_at", label: "Tạo lúc", kind: "time" }] },
  payments: { title: "Thanh toán", idKey: "attempt_id",
    statuses: ["INITIATED", "PENDING", "SUCCEEDED", "FAILED", "REFUND_REQUIRED"],
    cols: [{ key: "attempt_id", label: "Attempt" }, { key: "booking_id", label: "Booking" }, { key: "provider", label: "Cổng" }, { key: "amount", label: "Số tiền", kind: "money" }, { key: "status", label: "Trạng thái", kind: "status" }, { key: "created_at", label: "Tạo lúc", kind: "time" }] },
  refunds: { title: "Hoàn tiền", idKey: "refund_id",
    statuses: ["REQUESTED", "PROCESSING", "REFUNDED", "FAILED", "MANUAL_REVIEW"],
    cols: [{ key: "refund_id", label: "Refund" }, { key: "booking_id", label: "Booking" }, { key: "payment_attempt_id", label: "Attempt" }, { key: "amount", label: "Số tiền", kind: "money" }, { key: "status", label: "Trạng thái", kind: "status" }, { key: "retry_count", label: "Số lần thử" }, { key: "created_at", label: "Tạo lúc", kind: "time" }] },
  tickets: { title: "Vé", idKey: "ticket_id",
    statuses: ["ACTIVE", "USED", "CANCELLED"],
    cols: [{ key: "ticket_id", label: "Vé" }, { key: "booking_id", label: "Booking" }, { key: "user_id", label: "Khách" }, { key: "seat_code", label: "Ghế" }, { key: "movie_title", label: "Phim" }, { key: "showtime_start_at", label: "Suất", kind: "time" }, { key: "status", label: "Trạng thái", kind: "status" }] },
};
// Không bao giờ hiển thị trường bí mật/credential, kể cả khi backend lỡ trả về.
const HIDDEN = /(qr_token|token_hash|secret|signature|pay_url|password)/i;
const LIMIT = 20;

function cell(c: Col, v: unknown) {
  if (v === null || v === undefined || v === "") return "—";
  if (c.kind === "status") return <StatusBadge status={String(v)} />;
  if (c.kind === "money") return vnd(Number(v));
  if (c.kind === "time") return fmtTime(String(v));
  const s = String(v);
  return /^[0-9a-f-]{36}$/i.test(s) ? <code title={s}>{s.slice(0, 8)}</code> : s;
}

// Retry refund: chỉ ADMIN (backend kiểm tra), bắt buộc có lý do, backend chuyển FAILED -> REQUESTED và ghi audit.
function RetryPanel({ refundId, onDone, onCancel }: { refundId: string; onDone: (msg: string) => void; onCancel: () => void }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>();
  async function submit(e: FormEvent) {
    e.preventDefault();
    const r = reason.trim();
    if (!r || busy) return;
    setBusy(true); setErr(undefined);
    try {
      const res = await admin.retryRefund(refundId, r);
      onDone(`Refund ${refundId.slice(0, 8)} đã chuyển sang ${res.status}. Hệ thống sẽ xử lý lại ở chu kỳ worker kế tiếp.`);
    } catch (x) { setErr(x); } finally { setBusy(false); }
  }
  return (
    <form className="panel" onSubmit={submit} aria-label="Thử lại hoàn tiền">
      <h2>Thử lại hoàn tiền <code title={refundId}>{refundId.slice(0, 8)}</code></h2>
      <label>Lý do (bắt buộc, được ghi vào audit log)
        <input autoFocus value={reason} onChange={e => setReason(e.target.value)} maxLength={500} required />
      </label>
      {err != null && <ErrorBox error={err} />}
      <div className="row">
        <button className="btn" disabled={busy || !reason.trim()}>{busy ? "Đang gửi…" : "Xác nhận thử lại"}</button>
        <button type="button" className="btn ghost" onClick={onCancel} disabled={busy}>Hủy</button>
      </div>
    </form>
  );
}

export default function AdminPage() {
  const resource = useParams().resource as Res;
  const cfg = CFG[resource];
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [retrying, setRetrying] = useState<string | null>(null);
  const [notice, setNotice] = useState<string>();

  useEffect(() => { setPage(1); setStatus(""); setRetrying(null); setNotice(undefined); }, [resource]);

  const { data, error, loading, reload } = useLoad(
    s => cfg ? admin.list(resource, { page, limit: LIMIT, status }, s) : Promise.resolve(undefined),
    [resource, page, status]);

  if (!cfg) return <Empty>Màn hình quản trị không tồn tại.</Empty>;
  const cols = cfg.cols.filter(c => !HIDDEN.test(c.key));
  const isRefund = resource === "refunds";

  return (
    <>
      <h1>Quản trị — {cfg.title}</h1>
      <nav className="tabs">
        {(Object.keys(CFG) as Res[]).map(r => <NavLink key={r} to={`/admin/${r}`}>{CFG[r].title}</NavLink>)}
      </nav>
      <div className="row filters">
        <label className="inline">Trạng thái
          <select value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}>
            <option value="">Tất cả</option>{cfg.statuses.map(s => <option key={s}>{s}</option>)}
          </select></label>
        <button className="btn ghost" onClick={reload} disabled={loading}>Làm mới</button>
      </div>
      {notice && <p className="notice ok" role="status">{notice}</p>}
      {retrying && <RetryPanel refundId={retrying} onCancel={() => setRetrying(null)} onDone={m => { setRetrying(null); setNotice(m); reload(); }} />}
      {loading && !data && <Loading />}
      {error != null && <ErrorBox error={error} onRetry={reload} />}
      {data && !data.items.length && <Empty>Không có dữ liệu khớp bộ lọc.</Empty>}
      {data && data.items.length > 0 && (
        <div className="scroll"><table>
          <thead><tr>{cols.map(c => <th key={c.key}>{c.label}</th>)}{isRefund && <th>Thao tác</th>}</tr></thead>
          <tbody>{data.items.map((r, i) => (
            <tr key={String(r[cfg.idKey] ?? i)}>
              {cols.map(c => <td key={c.key}>{cell(c, r[c.key])}</td>)}
              {isRefund && <td>{String(r.status) === "FAILED"
                ? <button className="btn ghost" onClick={() => { setNotice(undefined); setRetrying(String(r.refund_id)); }}>Thử lại</button>
                : <span className="muted small">—</span>}</td>}
            </tr>))}
          </tbody>
        </table></div>
      )}
      {data && <Pager page={data.page} limit={data.limit} total={data.total} onPage={setPage} />}
    </>
  );
}
