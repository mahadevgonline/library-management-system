# Integration Testing Report — Athenaeum LMS

**Project:** Athenaeum Library Management System (AJCE)  
**Stack:** HTML5, CSS3, Bootstrap 5, JavaScript (Fetch API), Node.js, Express.js, MySQL 8.0 (`mysql2`), `bcrypt`, `express-session`  
**Database:** `library_management` (Port `3307`)  
**Environment:** Windows / Node `v26.8.1` / MySQL `8.0`  

---

## Test Execution Summary

All **16** end-to-end backend + MySQL integration test cases executed against `http://localhost:3000` passed with **0 failures**.

| ID | Test Case | Expected Result | Actual Result | Status |
| :--- | :--- | :--- | :--- | :--- |
| **TC-01** | Health & MySQL Connection Pool | `GET /api/health` returns `200` with `database: "connected"` | Returned HTTP `200` and `database: "connected"` | **PASS** |
| **TC-02** | Protected Route Enforcement | Unauthenticated request to `/api/books` returns `401` | Returned HTTP `401` | **PASS** |
| **TC-03** | Initial Admin Setup & Guard | First `POST /api/auth/setup` creates `bcrypt`-hashed admin (`201`); repeat call blocked (`409`) | Returned `201` on initial setup and `409` on duplicate attempt | **PASS** |
| **TC-04** | Admin Login & Session Check | Wrong password rejected (`401`); valid login creates session cookie and `/api/auth/me` returns admin | Rejected wrong password (`401`); valid login returned `200` and user profile | **PASS** |
| **TC-05** | Add & Search Books | `POST /api/books` persists book to MySQL (`201`); `GET /api/books?search=...` locates it | Created `BK-1013` (`201`) and returned it in search results | **PASS** |
| **TC-06** | Edit Book & Copy Validation | `PUT /api/books/:id` updates copies; reducing `totalCopies` below active loans rejected (`400`) | Updated copies to `5`; blocked reducing `BK-1001` below active issues (`400`) | **PASS** |
| **TC-07** | Delete Book & Active Issue Guard | Deleting `BK-1001` (with active issues) rejected (`409`); unused book deleted (`200`) | Blocked `BK-1001` (`409`) and deleted `BK-1013` (`200`) | **PASS** |
| **TC-08** | Category CRUD & Delete Guard | Deleting `CAT-01` (with books) rejected (`409`); empty category created (`201`) and deleted (`200`) | Blocked `CAT-01` (`409`) and completed create/delete cycle | **PASS** |
| **TC-09** | Member Registration & Edit | `POST /api/members` creates member (`201`); `PUT /api/members/:id` updates details (`200`) | Registered `MEM-2026-008` and updated phone number | **PASS** |
| **TC-10** | Book Issue, Due Date & Guards | Blocks inactive member (`400`) and duplicate active issue (`409`); valid issue (`201`) decrements stock | Issued `ISS-2026-019`, decremented `BK-1012` available copies, enforced rules | **PASS** |
| **TC-11** | Book Return, Fine Calc & Guard | Restores stock, blocks double return (`409`), computes `overdueDays * finePerDay` | Restored stock, blocked double return (`409`), calculated `₹100` for 10d overdue | **PASS** |
| **TC-12** | Fine Payment & Duplicate Guard | `POST /api/fines/payments` settles fine (`201`); repeat payment blocked (`409`) | Settled `FIN-2026-003` via UPI (`201`) and blocked duplicate payment (`409`) | **PASS** |
| **TC-13** | Dashboard Dynamic Analytics | `GET /api/dashboard` returns live MySQL KPIs and 6-month issue/return series | Returned accurate KPIs (`collectedFines=130`) and 6-month arrays | **PASS** |
| **TC-14** | Reports & CSV Export | `GET /api/reports` filters records (`200`) and `format=csv` returns valid CSV | Returned filtered JSON and CSV starting with `Book ID,ISBN,Title` | **PASS** |
| **TC-15** | Settings Persistence | `PUT /api/settings` persists `finePerDay=15` in MySQL across requests | Updated and verified `finePerDay: 15` on subsequent read | **PASS** |
| **TC-16** | Admin Logout & Revocation | `POST /api/auth/logout` destroys session and subsequent `/api/dashboard` returns `401` | Destroyed session and confirmed `401` on `/api/dashboard` | **PASS** |
