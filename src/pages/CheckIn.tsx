import { useEffect, useRef, useState, type FormEvent } from "react";
import { tickets } from "../api/endpoints";
import { describeError } from "../api/client";
import { fmtTime } from "../components/ui";
import type { CheckInResult } from "../types/api";

type Result = { ok: true; data: CheckInResult } | { ok: false; code: string; text: string; extra?: string };
type BD = { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> };

export default function CheckInPage() {
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Result>();
  const [cam, setCam] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const canScan = "BarcodeDetector" in window && Boolean(navigator.mediaDevices?.getUserMedia);

  async function submit(raw: string) {
    const t = raw.trim();
    if (!t || busy) return;
    setBusy(true);
    setRes(undefined);
    try {
      setRes({ ok: true, data: await tickets.checkIn(t) });
    } catch (e) {
      setRes({ ok: false, ...describeError(e) });
    } finally {
      setBusy(false);
      setToken("");
      input.current?.focus(); // không giữ token sau khi gửi
    }
  }
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submit(token);
  };

  // Quét bằng camera (nếu trình duyệt hỗ trợ BarcodeDetector); máy quét QR dạng bàn phím dùng ô nhập bên dưới.
  useEffect(() => {
    if (!cam) return;
    let stream: MediaStream | undefined;
    let stop = false;
    (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (stop || !video.current) {
          s.getTracks().forEach(t => t.stop());
          return;
        }
        stream = s;
        video.current.srcObject = s;
        await video.current.play();
        if (stop) return;
        const det: BD = new (window as unknown as { BarcodeDetector: new (o: object) => BD }).BarcodeDetector({ formats: ["qr_code"] });
        while (!stop && video.current) {
          const r = await det.detect(video.current).catch(() => []);
          if (stop) break;
          if (r[0]?.rawValue) {
            setCam(false);
            await submit(r[0].rawValue);
            break;
          }
          await new Promise(r2 => setTimeout(r2, 300));
        }
      } catch {
        if (!stop) {
          setRes({ ok: false, code: "CAMERA", text: "Không mở được camera. Hãy nhập mã thủ công." });
          setCam(false);
        }
      }
    })();
    return () => {
      stop = true;
      stream?.getTracks().forEach(t => t.stop());
    };
  }, [cam]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="panel narrow">
      <h1>Check-in vé</h1>
      <form onSubmit={onSubmit}>
        <label>
          Mã QR (quét bằng máy quét hoặc dán vào)
          <input ref={input} autoFocus autoComplete="off" spellCheck={false} value={token} onChange={e => setToken(e.target.value)} />
        </label>
        <div className="row">
          <button className="btn" disabled={busy || !token.trim()}>
            {busy ? "Đang kiểm tra…" : "Check-in"}
          </button>
          {canScan && (
            <button type="button" className="btn ghost" onClick={() => setCam(c => !c)}>
              {cam ? "Tắt camera" : "Quét bằng camera"}
            </button>
          )}
        </div>
      </form>
      {cam && <video ref={video} className="cam" muted playsInline />}
      <div aria-live="assertive">
        {res?.ok && (
          <div className="notice ok big">
            <b>Hợp lệ — cho vào</b>
            <div className="seatcode">{res.data.seat_code}</div>
            <div>
              {res.data.movie_title} · {res.data.auditorium_name}
            </div>
            <div className="muted small">
              Suất chiếu {fmtTime(res.data.showtime_start_at)} · Vé chuyển sang {res.data.status}
            </div>
          </div>
        )}
        {res && !res.ok && (
          <div className="notice err big">
            <b>Không cho vào: {res.text}</b>
            {res.extra && <div>{res.extra}</div>}
            <div className="muted small">Mã lỗi: {res.code}</div>
          </div>
        )}
      </div>
    </section>
  );
}