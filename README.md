# 🔍 TrustLens AI
*AI-powered fraud detection, explainable risk scoring and smart transaction monitoring* (MERN + ML)

```
trustlens-ai/
├── frontend/     React + Vite + Tailwind          → http://localhost:5173
├── backend/      Node + Express + MongoDB (Mongoose) → http://localhost:5000
└── ml-service/   Python FastAPI (XGBoost + SHAP + rules) → http://localhost:8000
```

```
Browser ──► React ──/api──► Express ──► MongoDB   (users, transactions)
                               │
                               └──HTTP──► Python ML service (model + rules → risk decision)
```

* **frontend** – UI only. Vite proxies `/api` to the Express backend.
* **backend** – auth (JWT + bcrypt), transactions, analytics (Mongo aggregation), alerts. Stores everything in MongoDB. For each analysis it calls the ML service.
* **ml-service** – stateless. No DB, no auth. `POST /analyze` → ML probability + rule score + hybrid score + SHAP factors.

## Prerequisites
Node.js 18+, Python 3.10+, MongoDB (local) **or** a MongoDB Atlas connection string.

## Run (3 terminals)

**1. ML service**
```bash
cd ml-service
python -m venv venv
# Windows: venv\Scripts\activate      Mac/Linux: source venv/bin/activate
pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000
```
Health: http://localhost:8000/health (shows `xgboost` or `heuristic-fallback`).
If `xgboost`/`shap` fail to install, the service still runs with a built-in fallback scorer.

**2. Backend**
```bash
cd backend
npm install
cp .env.example .env        # Windows: copy .env.example .env   → set MONGODB_URI and JWT_SECRET
npm run dev
```
Health: http://localhost:5000/api/v1/health (shows database + ml_service status).

**3. Frontend**
```bash
cd frontend
npm install
npm run dev
```
Open http://localhost:5173 → sign up → analyse a transaction.

## MongoDB collections
* `users` – email, password_hash, full_name, job_title, team, phone, avatar, settings{…}, plus private reset/OTP/known-login fields (never returned by the API).
* `sessions` – one row per signed-in browser (device, IP, last activity). Revoking a row signs that browser out immediately; rows expire automatically (TTL).
* `transactions` – transaction fields + `occurred_at` (the date/time you entered) + risk_score/risk_level/verdict/confidence + `auto_blocked` + embedded `evaluation` (model_version, risk_factors[], triggered_rules[]).
  Unique index on `(user, transaction_id)`.

## API (all under `/api/v1`, protected routes need `Authorization: Bearer <token>`)
| Method | Path | Auth |
|---|---|---|
| GET | `/health` | – |
| POST | `/auth/register`, `/auth/login` | – |
| POST | `/auth/verify-otp`, `/auth/resend-otp` (two-factor second step) | challenge token |
| POST | `/auth/forgot-password`, `/auth/reset-password` | – |
| GET/PATCH | `/auth/me`, `/auth/profile` | ✔ |
| POST | `/auth/change-password`, `/auth/logout`, `/auth/notifications/test` | ✔ |
| GET/PATCH | `/auth/settings` | ✔ |
| GET / DELETE | `/auth/sessions`, `/auth/sessions/:id` | ✔ |
| POST | `/transactions/analyze` | ✔ |
| GET | `/transactions` (`?status=Blocked` too), `/transactions/:id` | ✔ |
| GET | `/analytics`, `/analytics/summary`, `/alerts` | ✔ |

Data is **per user**: each account only sees its own transactions and analytics.

## Forgot password, 2FA & email
`Login → Forgot password?` emails a one-time link (valid 30 min, single use; all old sessions are signed out after a reset).

* **Development (no SMTP set):** nothing can be emailed, so mails are printed in the backend terminal and the reset link / OTP code is also shown on the page. This echo is disabled automatically as soon as `SMTP_HOST` is set or `NODE_ENV=production`.
* **Real emails:** fill the `SMTP_*` block in `backend/.env` (Gmail example inside `.env.example` – use an App Password), restart the backend, use *Profile → Alerts & controls → Test email*.

## What the Profile → Alerts & controls switches really do
| Control | Effect |
|---|---|
| Real-time fraud alerts | Medium+ risk transactions appear in the bell (and result page). Off = bell is muted. |
| High-risk only | Bell / email only for High and Critical. |
| Weekly digest | Monday 08:00 (server time) summary email; *Send sample digest* tests it now. |
| Email alerts | Each alert is also emailed. |
| Two-factor authentication | 6-digit emailed code at every sign-in (max 5 tries). |
| New login alerts | Email when a new browser/IP signs in. |
| Auto-block | Score ≥ `AUTO_BLOCK_THRESHOLD` (85) marks the transaction **Blocked** and counts it in “blocked value”. |
| Auto sign-out after 15 min | Enforced by the browser *and* the server (background polling does not count as activity). |

## Tests
```bash
cd backend  && MONGODB_TEST_URI=mongodb://127.0.0.1:27017/trustlens_test npm test   # API + auth + alerts, real MongoDB, fake ML
cd frontend && npm run test:e2e   # React pages against a RUNNING stack (mongo + ml-service + backend); set VITE_API_BASE_URL=http://127.0.0.1:5000
```

## Retrain the model
```bash
cd ml-service && python -m ml.train_model
```
