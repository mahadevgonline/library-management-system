# Athenaeum LMS — Full-Stack Library Management System

A commercial-grade **Library Management System** built with **HTML5, CSS3, JavaScript, Bootstrap 5, Chart.js, Node.js, Express.js, and MySQL** for the **MCA Web Technology & Cloud-Deployed Applications Lab** at **Amal Jyothi College of Engineering (AJCE)**.

---

## Project Architecture

```text
library/
├── index.html                   # Admin dashboard SPA (Fetch API connected)
├── login.html                   # Admin login & first-time setup UI
├── database.sql                 # Complete MySQL schema (10 tables) & sample seed data
├── css/                         # Design system, dashboard & responsive styles
├── js/                          # Frontend modules (data.js = LibraryApi Fetch client)
├── assets/                      # Offline-safe SVG book covers & branding icons
└── backend/
    ├── config/db.js             # mysql2 connection pool
    ├── controllers/             # Express route handlers
    ├── middleware/              # Auth guard & centralized error handler
    ├── routes/                  # Modular REST API routers
    ├── services/                # Business logic & ACID MySQL transactions
    ├── utils/                   # ID generator, activity logger & error helpers
    ├── scripts/setupAdmin.js    # Secure bcrypt administrator setup CLI
    ├── .env.example             # Environment variables template
    ├── package.json
    └── server.js                # Express server + session + static frontend server
```

---

## 1. Database Setup (MySQL)

1. Ensure MySQL Server (`MySQL80` or equivalent) is running.
2. Execute `database.sql` to create the `library_management` database, all 10 tables (`admins`, `categories`, `books`, `members`, `book_issues`, `book_returns`, `fines`, `fine_payments`, `activity_logs`, `settings`), constraints, indexes, and sample records:

```powershell
& "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -u root -p < database.sql
```

---

## 2. Backend Configuration & Startup

1. Copy `backend/.env.example` to `backend/.env` and fill in your MySQL credentials and a strong `SESSION_SECRET`:

```powershell
Copy-Item backend\.env.example backend\.env
```

2. Install backend dependencies:

```powershell
cd backend
npm.cmd install
```

3. Create your initial administrator account (or use the first-run setup form on `login.html` when `admins` is empty):

```powershell
npm.cmd run setup:admin
```

4. Start the Express server (serves both `/api/*` and the frontend):

```powershell
npm.cmd start
```

5. Open `http://localhost:3000/login.html` in your browser.

---

## 3. REST API Documentation

All endpoints below (except `/api/health` and `/api/auth/*`) require an authenticated Express session cookie.

| Module | Endpoint | Description |
| :--- | :--- | :--- |
| **Health** | `GET /api/health` | Check server and MySQL connectivity |
| **Auth** | `GET /api/auth/setup-status` | Check whether initial admin setup is needed |
| **Auth** | `POST /api/auth/setup` | Create initial admin (only when `admins` is empty) |
| **Auth** | `POST /api/auth/login` | Authenticate admin via `bcrypt` & create session |
| **Auth** | `GET /api/auth/me` | Get active authenticated admin |
| **Auth** | `POST /api/auth/logout` | Destroy session |
| **Dashboard** | `GET /api/dashboard` | Live KPIs, 6-month charts, overdue & low-stock alerts |
| **Books** | `GET /api/books` | List/search/filter/sort/paginate books |
| **Books** | `GET /api/books/:id` | Book metadata & active borrowers |
| **Books** | `POST /api/books` | Add new book |
| **Books** | `PUT /api/books/:id` | Update book & validate copies against active issues |
| **Books** | `DELETE /api/books/:id` | Delete or safely archive book |
| **Categories** | `GET /api/categories` | List categories with live title & copy counts |
| **Categories** | `GET /api/categories/:id/books` | List books in a category |
| **Categories** | `POST /api/categories` | Create category |
| **Categories** | `PUT /api/categories/:id` | Update category |
| **Categories** | `DELETE /api/categories/:id` | Delete category (blocked if books assigned) |
| **Members** | `GET /api/members` | List/search/filter/paginate members |
| **Members** | `GET /api/members/:id` | Member profile, history, active loans & pending fines |
| **Members** | `POST /api/members` | Register new member |
| **Members** | `PUT /api/members/:id` | Update details or Active/Inactive status |
| **Members** | `DELETE /api/members/:id` | Remove or deactivate member (blocked if active loans) |
| **Issues** | `GET /api/issues` | List/search/filter issue transactions |
| **Issues** | `GET /api/issues/:id` | Single issue details |
| **Issues** | `POST /api/issues` | Transactional issue (checks status, stock, limit, duplicates) |
| **Returns** | `GET /api/returns` | Completed return history |
| **Returns** | `POST /api/returns` | Transactional return, stock restore & overdue fine generation |
| **Fines** | `GET /api/fines` | Finalized fines + live accruing overdue charges & totals |
| **Fines** | `GET /api/fines/:id` | Single fine record |
| **Fines** | `POST /api/fines/payments` | Record fine payment (prevents duplicate payments) |
| **Reports** | `GET /api/reports` | Filtered reports (`format=csv` downloads CSV) |
| **Settings** | `GET /api/settings` | Fetch library & circulation settings |
| **Settings** | `PUT /api/settings` | Update policies & administrator profile |

---

## 4. Cloud Deployment Guide

Firebase Hosting serves static frontend assets only and cannot execute the Node.js/Express backend or MySQL database. Deploy as three connected tiers:

1. **Cloud MySQL Database** (e.g., Aiven, Railway MySQL, PlanetScale/AWS RDS):
   - Create `library_management` and import `database.sql`.
2. **Express Backend** (e.g., Render, Railway, Google Cloud Run, Fly.io):
   - Deploy the `backend/` folder with `NODE_ENV=production`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `SESSION_SECRET`, `CORS_ORIGIN=https://<your-firebase-domain>`, and `CROSS_SITE_COOKIES=true`.
   - Run `npm run setup:admin` once against the cloud database.
3. **Frontend on Firebase Hosting**:
   - Configure `window.LMS_API_BASE = "https://<your-backend-url>";` in `login.html` and `index.html` before `js/data.js`, then run `firebase deploy --only hosting` for the static files (`index.html`, `login.html`, `css/`, `js/`, `assets/`).
