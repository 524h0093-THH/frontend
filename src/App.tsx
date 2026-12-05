import { Link, Navigate, NavLink, Route, Routes, useNavigate } from "react-router-dom";
import { RequireRole, useAuth } from "./auth/auth";
import Home from "./pages/Home";
import Login from "./pages/Login";
import SeatsPage from "./pages/Seats";
import BookingPage from "./pages/Booking";
import PaymentPage from "./pages/Payment";
import TicketsPage from "./pages/Tickets";
import CheckInPage from "./pages/CheckIn";
import AdminPage from "./pages/Admin";
import PaymentReturn from "./pages/PaymentReturn";

export default function App() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  return (
    <>
      <header className="top">
        <Link to="/" className="logo">CineSOA</Link>
        <nav>
          <NavLink to="/">Phim</NavLink>
          {user?.role === "CUSTOMER" && <NavLink to="/tickets">Vé của tôi</NavLink>}
          {(user?.role === "STAFF" || user?.role === "ADMIN") && <NavLink to="/staff/check-in">Check-in</NavLink>}
          {user?.role === "ADMIN" && <NavLink to="/admin/bookings">Quản trị</NavLink>}
        </nav>
        <div className="who">
          {user ? (<><span>{user.full_name}</span><button className="btn ghost" onClick={() => { logout(); nav("/"); }}>Đăng xuất</button></>)
                : <Link className="btn" to="/login">Đăng nhập</Link>}
        </div>
      </header>
      <main className="wrap">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/showtimes/:showtimeId/seats" element={<SeatsPage />} />
          <Route path="/bookings/:bookingId" element={<RequireRole roles={["CUSTOMER"]}><BookingPage /></RequireRole>} />
          <Route path="/bookings/:bookingId/payment" element={<RequireRole roles={["CUSTOMER"]}><PaymentPage /></RequireRole>} />
          <Route path="/payments/return/vnpay" element={<PaymentReturn provider="VNPAY" />} />
          <Route path="/payments/return/sepay" element={<PaymentReturn provider="SEPAY" />} />
          <Route path="/tickets" element={<RequireRole roles={["CUSTOMER"]}><TicketsPage /></RequireRole>} />
          <Route path="/staff/check-in" element={<RequireRole roles={["STAFF", "ADMIN"]}><CheckInPage /></RequireRole>} />
          <Route path="/admin" element={<Navigate to="/admin/bookings" replace />} />
          <Route path="/admin/:resource" element={<RequireRole roles={["ADMIN"]}><AdminPage /></RequireRole>} />
          <Route path="*" element={<p className="empty">Không tìm thấy trang.</p>} />
        </Routes>
      </main>
    </>
  );
}
