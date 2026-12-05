import { useState } from "react";
import { Link } from "react-router-dom";
import { catalog } from "../api/endpoints";
import { Empty, ErrorBox, fmtTime, Loading, Pager, useLoad, vnd } from "../components/ui";
import type { Movie } from "../types/api";

const LIMIT = 12;

function Showtimes({ movie }: { movie: Movie }) {
  const { data, error, loading, reload } = useLoad(s => catalog.showtimes(movie.movie_id, undefined, s), [movie.movie_id]);
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data?.items.length) return <Empty>Chưa có suất chiếu sắp tới.</Empty>;
  return (
    <ul className="shows">
      {data.items.map(st => (
        <li key={st.showtime_id}>
          <Link to={`/showtimes/${st.showtime_id}/seats`} className="show">
            <b>{fmtTime(st.start_at)}</b>
            <span>{st.auditorium_name}</span>
            <span className="muted small">{st.base_prices.map(p => `${p.seat_type} ${vnd(p.price_amount)}`).join(" · ")}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function Home() {
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const { data, error, loading, reload } = useLoad(s => catalog.movies({ page, limit: LIMIT, status: "NOW_SHOWING" }, s), [page]);

  return (
    <>
      <div className="row between">
        <h1>Phim đang chiếu</h1>
        <span className="muted small">Suất chiếu sắp tới</span>
      </div>
      {loading && <Loading />}
      {error != null && <ErrorBox error={error} onRetry={reload} />}
      {data && !data.items.length && <Empty>Hiện chưa có phim đang chiếu.</Empty>}
      <div className="movies">
        {data?.items.map(m => (
          <article key={m.movie_id} className="movie">
            {m.poster_url ? <img src={m.poster_url} alt={`Poster ${m.title}`} loading="lazy" /> : <div className="poster-ph" aria-hidden>{m.title.slice(0, 1)}</div>}
            <div className="movie-body">
              <h2>{m.title}</h2>
              <p className="muted small">{m.age_rating} · {m.duration_minutes} phút · {Array.isArray(m.genres) ? m.genres.join(", ") : m.genres}</p>
              <button className="btn ghost" aria-expanded={open === m.movie_id} onClick={() => setOpen(open === m.movie_id ? null : m.movie_id)}>
                {open === m.movie_id ? "Ẩn suất chiếu" : "Xem suất chiếu"}
              </button>
              {open === m.movie_id && <Showtimes movie={m} />}
            </div>
          </article>
        ))}
      </div>
      {data && <Pager page={data.page} limit={data.limit} total={data.total} onPage={setPage} />}
    </>
  );
}
