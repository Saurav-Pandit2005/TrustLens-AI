<div align="center">

# TrustLens AI

**AI-powered fraud detection, explainable risk scoring and smart transaction monitoring**

Analyze financial transactions, understand the factors behind fraud predictions, and monitor suspicious activity through a unified risk analytics platform.

![React](https://img.shields.io/badge/React-Frontend-61DAFB?logo=react&logoColor=black)
![Tailwind](https://img.shields.io/badge/Tailwind-CSS-06B6D4?logo=tailwindcss&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-Express-339933?logo=node.js&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Database-47A248?logo=mongodb&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-ML%20Service-009688?logo=fastapi&logoColor=white)
![XGBoost](https://img.shields.io/badge/XGBoost-Fraud%20Detection-F7931E)
![SHAP](https://img.shields.io/badge/SHAP-Explainable%20AI-2563EB)

<!-- Replace YOUR_LIVE_DEMO_URL with the deployed frontend URL. -->
<a href="YOUR_LIVE_DEMO_URL">
  <img src="https://img.shields.io/badge/Live-Demo-3B82F6?style=for-the-badge&logo=vercel&logoColor=white" alt="Live Demo"/>
</a>
<a href="https://github.com/Saurav-Pandit2005/TrustLens-AI">
  <img src="https://img.shields.io/badge/GitHub-Repository-181717?style=for-the-badge&logo=github&logoColor=white" alt="GitHub Repository"/>
</a>

</div>

> **Educational project.** Risk estimates are decision-support outputs, not proof of fraud. Blocking refers to the application's transaction status, not an actual bank payment intervention.

---

## Features

| Module | What it does |
|---|---|
| **Authentication** | Account registration, sign-in, password recovery and optional email-based two-factor authentication |
| **Transaction analysis** | Evaluates transaction information using a trained classifier and risk rules |
| **Risk assessment** | Combines model probability and rule-based signals into an overall risk assessment |
| **Explainable AI** | Presents SHAP contributions and triggered rules to explain individual assessments |
| **Transaction monitoring** | Stores assessment history and supports viewing blocked transactions |
| **Analytics dashboard** | Summarizes account-specific transaction activity and risk trends |
| **Fraud alerts** | Configurable in-app and email notifications, including high-risk-only filtering |
| **Automated blocking** | Marks transactions as blocked when enabled and the configured score threshold is reached |
| **Account security** | Session management, new-login notifications and inactivity-based sign-out |
| **User profile** | Personal details, notification preferences and security controls |

## Screenshots

<!-- Add actual screenshots to a screenshots/ directory, then remove the comment markers around this table. The filenames below are suggested, not existing verified files.
<table>
<tr>
<td><img src="screenshots/dashboard.png" alt="Risk analytics dashboard" /></td>
<td><img src="screenshots/analyze.png" alt="Transaction analysis" /></td>
</tr>
<tr>
<td><img src="screenshots/transactions.png" alt="Transaction history" /></td>
<td><img src="screenshots/risk-result.png" alt="Explainable risk assessment" /></td>
</tr>
<tr>
<td><img src="screenshots/alerts.png" alt="Fraud alerts" /></td>
<td><img src="screenshots/profile.png" alt="Account security settings" /></td>
</tr>
</table>
-->

## The ML model

TrustLens AI uses XGBoost for transaction classification, alongside a separate rules engine. The goal is to provide a risk assessment that can be inspected rather than an unexplained binary prediction.

| Component | Responsibility |
|---|---|
| XGBoost | Estimates fraud probability from transaction features |
| Rules engine | Evaluates predefined risk conditions |
| Hybrid scoring | Combines statistical and rule-based evidence |
| SHAP | Explains the model's individual feature contributions |
| Fallback scorer | Allows the service to operate when the ML dependencies are unavailable |

### Transaction analysis workflow

```mermaid
flowchart TD
    A[Transaction input] --> B[Express API]
    B --> C[FastAPI analysis service]
    C --> D[XGBoost prediction]
    C --> E[Risk rules]
    D --> F[Hybrid risk assessment]
    E --> F
    D --> G[SHAP explanation]
    F --> H[Risk decision]
    G --> H
    H --> I[Store assessment in MongoDB]
    I --> J[Result and alerts]
```

The stored evaluation includes the model version, contributing risk factors and triggered rules. The ML health endpoint identifies whether the XGBoost or heuristic scoring path is active.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite, Tailwind CSS |
| Backend | Node.js, Express, Mongoose |
| Database | MongoDB / MongoDB Atlas |
| ML service | Python, FastAPI, XGBoost, SHAP |
| Authentication | JWT, bcrypt, email OTP |
| Communication | REST API, HTTP, SMTP |

## System architecture

```mermaid
flowchart LR
    U[Browser] --> F[React frontend]
    F -->|REST API| B[Express backend]
    B --> M[(MongoDB)]
    B -->|HTTP| P[FastAPI ML service]
    P --> X[XGBoost + SHAP + rules]
```

### Why two backends?

Express owns account management, persistence, alerts and analytics. Python handles prediction and explanations without maintaining its own user database. This separation makes it possible to retrain or replace the model without redesigning the application API.

## Project structure

```text
TrustLens-AI/
├── frontend/          React + Vite + Tailwind
├── backend/           Express API and MongoDB integration
│   └── .env.example   Backend configuration template
├── ml-service/        Python fraud analysis service
│   ├── app/           FastAPI application
│   │   └── main.py
│   ├── ml/            Model training module
│   └── requirements.txt
├── .gitignore
└── README.md
```

## Getting started

### Prerequisites

- Node.js 18+
- Python 3.10+
- MongoDB running locally or a MongoDB Atlas connection string

```bash
git clone https://github.com/Saurav-Pandit2005/TrustLens-AI.git
cd TrustLens-AI
```

### 1. ML service (FastAPI)

Open a terminal in the project root.

```bash
cd ml-service
python -m venv venv
```

Activate the virtual environment:

```powershell
# Windows PowerShell
.\venv\Scripts\Activate.ps1
```

```bash
# macOS / Linux
source venv/bin/activate
```

```bash
pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000
```

Health check: http://localhost:8000/health

### 2. Backend (Node/Express)

Open a second terminal in the project root.

```bash
cd backend
npm install
```

```powershell
# Windows PowerShell
Copy-Item .env.example .env
```

```bash
# macOS / Linux
cp .env.example .env
```

Set the required values in `.env`:

```dotenv
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_long_random_secret
```

Use the repository's `.env.example` for the remaining settings, including SMTP and the automatic blocking threshold. Do not commit your populated `.env` file.

```bash
npm run dev
```

Health check: http://localhost:5000/api/v1/health

### 3. Frontend (React)

Open a third terminal in the project root.

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173, register an account and submit a transaction for analysis.

| Service | Local URL |
|---|---|
| Frontend | http://localhost:5173 |
| Backend | http://localhost:5000 |
| ML service | http://localhost:8000 |

Keep all three services running for the complete workflow.

## Database structure

| Collection | Purpose |
|---|---|
| `users` | Account information, password hashes, preferences and private authentication fields |
| `sessions` | Browser sessions, device information and session expiry |
| `transactions` | Transaction details, risk results, blocking status and embedded evaluation data |

Transactions are scoped to the authenticated user. A compound unique index on user and transaction ID prevents duplicate identifiers within an account.

## API overview

The Express API uses the `/api/v1` prefix.

| Method | Endpoint (relative to prefix) | Purpose |
|---|---|---|
| GET | `/health` | Service status |
| POST | `/auth/register`, `/auth/login` | Account access |
| POST | `/auth/verify-otp`, `/auth/resend-otp` | Two-factor challenge |
| POST | `/auth/forgot-password`, `/auth/reset-password` | Password recovery |
| GET / PATCH | `/auth/me`, `/auth/profile`, `/auth/settings` | Account details and preferences (supported methods vary by route) |
| POST | `/auth/change-password`, `/auth/logout` | Account security |
| GET / DELETE | `/auth/sessions`, `/auth/sessions/:id` | List or revoke sessions |
| POST | `/transactions/analyze` | Submit a transaction for evaluation |
| GET | `/transactions`, `/transactions/:id` | Transaction history and details |
| GET | `/analytics`, `/analytics/summary` | Risk analytics |
| GET | `/alerts` | Fraud notifications |
| POST | `/auth/notifications/test` | Test email notifications |

Protected endpoints require `Authorization: Bearer <token>`. OTP endpoints use a challenge token.

The internal ML service exposes `POST /analyze` and `GET /health`.

## Security and notification controls

- **Two-factor authentication:** email verification code during sign-in when enabled.
- **Password recovery:** expiring, single-use reset links; existing sessions are invalidated after reset.
- **Session management:** revoke individual browser sessions from account settings.
- **Inactivity timeout:** optional sign-out after 15 minutes.
- **Fraud notifications:** choose in-app alerts, email delivery and high-risk-only filtering.
- **Weekly digest:** scheduled summary of account activity.
- **Automatic blocking:** default configured threshold of 85, when the control is enabled.

For email delivery, configure the SMTP settings in `backend/.env`. In development without SMTP, the backend provides a local testing flow for recovery links and OTPs. Do not expose development authentication output in production.

## Testing

Backend integration tests require a test MongoDB database and use a simulated ML dependency.

```powershell
cd backend
$env:MONGODB_TEST_URI="mongodb://127.0.0.1:27017/trustlens_test"
npm test
```

Frontend end-to-end tests require the running application stack. From the project root:

```powershell
cd frontend
$env:VITE_API_BASE_URL="http://127.0.0.1:5000"
npm run test:e2e
```

## Retraining the model

From the project root, with the Python environment activated:

```bash
cd ml-service
python -m ml.train_model
```

## Future scope

- Batch transaction analysis and CSV import
- Model monitoring and drift detection
- Analyst review workflows for flagged transactions
- Evaluation against additional fraud datasets

## Author

**Built by [Saurav Pandit](https://github.com/Saurav-Pandit2005)**

[Portfolio](https://saurav-portfolio-eosin.vercel.app) · [LinkedIn](https://www.linkedin.com/in/saurav2005)

---

<div align="center">
<sub>Built for learning, experimentation and explainable financial risk analysis.</sub>
</div>
