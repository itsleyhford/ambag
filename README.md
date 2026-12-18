# AMBAG

AMBAG records each group member's real contribution in a group project so
teachers can grade fairly. "Ambag" means "contribution."

- **frontend/**: React + Vite + Tailwind CSS v4
- **backend/**: Node.js + Express + MySQL (TiDB Cloud in production)

## Requirements

- Node.js 20 or newer
- MySQL 8 (MySQL Workbench is fine for local development)

## 1. Backend setup

```bash
cd backend
npm install
copy .env.example .env      # Windows (use `cp` on Mac/Linux)
```

Open `backend/.env` and fill in your MySQL password and a long random
`JWT_SECRET`. Then create the tables and demo data:

```bash
npm run db:setup            # drops and recreates every table (development only)
npm run dev                 # API on http://localhost:5000
npm test                    # uses a separate ambag_test database
```

Demo accounts (password `Ambag123!`): `admin@ambag.test`, `teacher@ambag.test`,
`ana@ambag.test`, `ben@ambag.test`, `carla@ambag.test`, `dan@ambag.test`.
Demo class code: `AMBAG3A`.

## 2. Frontend setup

```bash
cd frontend
npm install
npm run dev                 # http://localhost:5173
```

In development Vite forwards `/api` to `http://localhost:5000`, so the login
cookie works without extra settings. `frontend/.env.example` explains
`VITE_API_URL` for deployment.

## Pages so far

| URL | Page |
|---|---|
| `/` | Landing page with the tappable sloth |
| `/login` | Log in |
| `/register` | Create account (student or teacher) |
| `/home` | Signed-in home (needs login) |

## API so far

| Method | URL | What it does |
|---|---|---|
| GET | `/api/health` | Health check |
| POST | `/api/auth/register` | Create a student (logged in right away) or teacher (pending admin approval) |
| POST | `/api/auth/login` | Log in, sets the httpOnly `ambag_token` cookie |
| POST | `/api/auth/logout` | Clears the cookie |
| GET | `/api/auth/me` | The logged-in user |

Register and login are limited to 10 tries per 15 minutes per IP address.
