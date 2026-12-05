export type Role = "CUSTOMER" | "STAFF" | "ADMIN";
export interface Page<T> { items: T[]; page: number; limit: number; total: number }
export interface ApiErrorBody { error_code?: string; message?: string; details?: Record<string, unknown> }

export interface Movie { movie_id: string; title: string; poster_url?: string | null; genres: string | string[]; age_rating: string; duration_minutes: number; status: string }
export interface BasePrice { seat_type: string; price_amount: number }
export interface Showtime { showtime_id: string; auditorium_name: string; start_at: string; end_at: string; base_prices: BasePrice[] }

export type SeatStatus = "AVAILABLE" | "HELD" | "SOLD";
export interface Seat { seat_id: string; seat_code: string; seat_type: string; price_amount: number; status: SeatStatus }
export interface SeatMap { showtime_id: string; movie_title: string; auditorium_name: string; start_at: string; aisle_after_seat?: number | null; aisle_after_seats?: number[] | null; seats: Seat[] }

export interface BookingItem { booking_item_id: string; seat_code: string; seat_type: string; unit_price_amount: number }
export interface Booking {
  booking_id: string; status: string; items: BookingItem[]; total_amount: number; currency: string;
  original_expires_at?: string; effective_expires_at?: string; showtime_id?: string; created_at?: string;
  refund?: { status: string; amount?: number } | null;
}
export type Provider = "VNPAY" | "SEPAY";
export interface PayAccepted { booking_id: string; status: string; effective_expires_at: string }
export interface PaymentLink { pay_url: string | null; expires_at: string }

export interface Ticket { ticket_id: string; booking_id?: string; seat_code: string; seat_type?: string; movie_title: string; auditorium_name: string; showtime_start_at: string; status: string; qr_token?: string | null }
export interface QrReissue { ticket_id: string; qr_token: string; status: string }
// POST /check-ins trả về TicketResponse (không có checked_in_at).
export interface CheckInResult { ticket_id: string; seat_code: string; seat_type?: string; movie_title: string; auditorium_name: string; showtime_start_at: string; status: string }
export interface LoginResult { access_token: string; token_type: string }
export interface Me { user_id: string; email: string; full_name: string; phone?: string | null; role: Role }
