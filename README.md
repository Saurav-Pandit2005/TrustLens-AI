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
* `users` – email, password_hash, full_name, role, settings{…}
* `transactions` – transaction fields + risk_score/risk_level/verdict/confidence + embedded `evaluation` (model_version, risk_factors[], triggered_rules[]).
  Unique index on `(user, transaction_id)`.

## API (all under `/api/v1`, protected routes need `Authorization: Bearer <token>`)
| Method | Path | Auth |
|---|---|---|
| GET | `/health` | – |
| POST | `/auth/register`, `/auth/login` | – |
| GET | `/auth/me`, `/auth/sessions` | ✔ |
| GET/PATCH | `/auth/settings` | ✔ |
| POST | `/transactions/analyze` | ✔ |
| GET | `/transactions`, `/transactions/:id` | ✔ |
| GET | `/analytics`, `/analytics/summary`, `/alerts` | ✔ |

Data is **per user**: each account only sees its own transactions and analytics.

## Retrain the model
```bash
cd ml-service && python -m ml.train_model
```
