# CineSOA Frontend — Quick Start Plan

## Current state

The repository currently contains a static frontend placeholder in `frontend/static/index.html`. There is not yet a React/Vue SPA, frontend build system, or completed customer/admin/staff UI.

The backend services and API contracts are the source of truth. Do not reimplement booking, payment, expiry, refund, ticket, or authorization rules in the browser.

## Scope

Build the frontend in this order:

1. Customer booking flow.
2. Customer payment and ticket flow.
3. Staff QR check-in.
4. Admin read-only screens.
5. Admin refund retry after the backend Phase 5 contract is stable.

Recommended stack: React + TypeScript + Vite. Keep all frontend work under `frontend/` unless a backend contract or deployment change is explicitly agreed.

## Main customer flow

```text
showtime -> seat map -> create booking -> pay -> poll payment link -> tickets/QR
```

Backend endpoints to integrate:

- `GET /api/v1/showtimes/{showtime_id}/seats`
- `POST /api/v1/bookings`
- `GET /api/v1/bookings/{booking_id}`
- `POST /api/v1/bookings/{booking_id}/pay`
- `GET /api/v1/bookings/{booking_id}/payment-link`
- `GET /api/v1/tickets?booking_id=...`
- `POST /api/v1/tickets/{ticket_id}/qr/reissue`
- `POST /api/v1/bookings/{booking_id}/cancel`

## Non-negotiable client rules

- Generate a UUID for each new booking attempt and send it as `Idempotency-Key`.
- Reuse the same idempotency key when retrying that attempt.
- Use `effective_expires_at` from the backend; do not calculate or extend deadlines in the client.
- A `202` payment-link response means payment is still being prepared; poll with backoff instead of showing failure.
- Treat backend status and error codes as authoritative.
- Render a QR code only from the authorized raw `qr_token` response. Never display or store `qr_token_hash`.
- Do not put service tokens, provider secrets, or admin credentials in frontend code.
- Stop polling on terminal status, cancellation, expiry, timeout, or unmount.

## Roles and routes

- Guest/customer: browse showtimes, select seats, book, pay, view tickets.
- Staff: scan/enter QR and show check-in result.
- Admin: view bookings, payments, refunds, and tickets; refund retry requires a reason and ADMIN authorization.

Suggested routes:

```text
/
/showtimes/:showtimeId/seats
/bookings/:bookingId
/bookings/:bookingId/payment
/tickets
/staff/check-in
/admin/bookings
/admin/payments
/admin/refunds
/admin/tickets
```

## API/client structure

Create a small typed API client before building pages:

```text
frontend/src/
  api/          HTTP client and endpoint functions
  auth/         token/session and role helpers
  types/        API request/response types
  features/     booking, payment, tickets, check-in, admin
  components/   shared table, status, error, loading components
  pages/        route-level screens
```

Keep API error handling centralized. Every screen needs loading, empty, unauthorized, validation, network-error, and server-error states.

## Delivery steps

### Step 1 — Bootstrap

- Add the chosen frontend build files under `frontend/`.
- Make the placeholder run locally.
- Add an environment variable for the API base URL.
- Do not hard-code localhost or provider URLs in feature components.

### Step 2 — Customer MVP

- Implement seat-map loading and selection.
- Submit booking with idempotency key.
- Display the backend expiry time.
- Implement payment-link polling with cancellation/cleanup.
- Display tickets and QR.

### Step 3 — Staff check-in

- Add QR input/scanner UI.
- Call `POST /api/v1/check-ins`.
- Show success and each backend error code clearly.

### Step 4 — Admin screens

- Use existing admin endpoints and pagination/filter parameters.
- Add deterministic table pagination and status filters.
- Hide secret fields.
- Add refund retry only after backend contract/tests confirm `FAILED -> REQUESTED` and audit behavior.

## Verification checklist

- Fresh clone can install and run the frontend using the README commands.
- Customer flow works against the gateway API.
- Refreshing a page does not create a duplicate booking.
- Payment polling stops correctly.
- Expired/cancelled bookings cannot be presented as payable.
- QR token/hash rules are respected.
- Non-admin users cannot access admin screens.
- Staff cannot access admin-only operations.
- API errors are visible and actionable.
- Frontend changes do not modify backend state-machine behavior.

## Backend references

- `frontend/README.md`
- `docs/analysis-design/03-use-case-specifications.md`
- `docs/analysis-design/04-booking-state.md`
- `docs/analysis-design/05-payment-attempt-state.md`
- `docs/analysis-design/06-refund-state.md`
- `docs/analysis-design/07-ticket-state.md`
- `docs/analysis-design/10-sequence-seat-hold-race.md`
- `docs/analysis-design/12-sequence-pay-near-expiry.md`
- `docs/analysis-design/13-sequence-payment-success-ticket-issuance.md`
- `docs/analysis-design/15-sequence-paid-booking-cancellation-refund.md`
- `docs/analysis-design/16-sample-seat-map-wireframe.md`

## Working agreement

Frontend work may proceed independently from backend Phase 5 if it only touches `frontend/`. Use mocked responses or the documented API contract when a backend endpoint is still changing. Do not copy incompatible admin schemas from external ZIP files.
