# CampusCare AI

CampusCare AI is an intelligent campus issue reporting, triage, maintenance dispatch, and recurring-issue analytics platform. Students report campus facility or support issues with photos, receive instant AI-assisted category and severity suggestions, avoid duplicate tickets through similarity detection, and follow every repair through a 5-stage operational workflow.

---

## Key Features

- **5-Stage Issue Workflow**: End-to-end lifecycle tracking (`Reported → Verified → Assigned → In Progress → Resolved`) with full actor timestamps, progress notes, and post-repair verification photos.
- **Zero-Credential Hackathon Demo Mode**: Preloaded with realistic sample campus data (clearly labeled as simulated) and instant 1-click role switching across **Student**, **Administrator**, and **Maintenance Staff**, plus an interactive **8-Step Hackathon Walkthrough** and one-click reset.
- **AI Intake Classification + Deterministic Fallback**: Photo and text issue analysis powered by `@google/genai` on the Express server (`POST /api/reports/analyze` & `POST /api/triage/score`), with automatic keyword/location rule fallback if `GEMINI_API_KEY` is omitted.
- **Duplicate Detection & Evidence Corroboration**: Automatically surfaces active similar reports in the same building/category so students can attach corroborating notes and photos instead of opening duplicate work orders.
- **0–100 Priority Scoring Engine**: Computes urgency scores from severity, campus zone risk, report volume/corroboration, and ticket age, with audited Administrator score overrides.
- **Recurring-Issue Analytics**: Highlights problematic buildings, frequent categories, recurring locations, team resolution performance, weekly trend breakdown, and rule-derived preventive maintenance recommendations (explicitly distinguishing historical aggregation from predictive modeling).
- **In-App Notifications**: Role-aware notifications for report submission, duplicate detection, staff assignment, status updates, and resolution.
- **PostgreSQL / Cloud SQL + Supabase SQL Ready**: Ships with Drizzle ORM schema (`src/db/schema.ts`), Express API + signed image storage (`server.ts`, `src/lib/imageStorage.ts`), Firebase Auth session verification (`src/middleware/auth.ts`), and a ready-to-run Supabase migration (`supabase/schema.sql`) with Row Level Security policies.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, Recharts, Motion
- **Backend / API**: Node.js, Express (`server.ts`), `@google/genai`
- **Database & Schema**: PostgreSQL (Drizzle ORM in `src/db/schema.ts` for Cloud SQL, plus `supabase/schema.sql` for Supabase PostgreSQL + Storage RLS)
- **Authentication**: Firebase Auth (`src/lib/firebase.ts`, `src/middleware/auth.ts`) with credential-free Hackathon Demo Mode fallback

---

## Local Setup Instructions

### Option A: Quick Start (Credential-Free Hackathon Demo Mode)

You can run the full interactive application—including all 3 roles, the 8-step demo walkthrough, duplicate detection, priority scoring, notifications, and analytics—without configuring any database or external API keys.

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Start the development server**:
   ```bash
   npm run dev
   ```
3. **Open the app**:
   Visit `http://localhost:3000`.
4. **Launch the interactive demo**:
   Click **Explore Workspace** or **Launch 8-Step Demo** on the landing page. Use the top banner to switch between **Student**, **Administrator**, and **Maintenance Staff**, or click **Run Next Step / Auto-Play All 8 Steps** in the Walkthrough tab.

### Option B: Full-Stack Mode (PostgreSQL / Cloud SQL + Gemini AI)

1. **Configure environment variables**:
   ```bash
   cp .env.example .env
   ```
   Fill in:
   - `GEMINI_API_KEY`: Enables Gemini classification on `/api/reports/analyze` and `/api/triage/score`.
   - `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`: PostgreSQL connection settings used by `src/db/index.ts`.
   - Optionally set `IMAGE_SIGNING_SECRET` in your host's secret manager if you want HMAC-signed local image URLs to survive server restarts.
2. **Push database schema** (when connecting a fresh PostgreSQL instance):
   ```bash
   npx drizzle-kit push --config=src/db/drizzle.config.ts
   ```
3. **Verify TypeScript & production build**:
   ```bash
   npm run lint
   npm run build
   ```
4. **Run the server**:
   ```bash
   npm run dev     # Development on http://localhost:3000
   npm run start   # Production (serves dist/ and /api/* on port 3000)
   ```

---

## Supabase SQL Schema Setup

If deploying with Supabase PostgreSQL instead of Cloud SQL:

1. Open your Supabase project's **SQL Editor**.
2. Paste and execute the contents of [`supabase/schema.sql`](./supabase/schema.sql).
3. This creates:
   - Tables: `profiles`, `buildings`, `issues`, `images`, `updates`, `assignments`, `notifications`
   - Foreign keys and performance indexes across codes, buildings, statuses, categories, and timestamps
   - Row Level Security (RLS) policies scoped to `Student`, `Maintenance Staff`, and `Administrator`
   - Seed campus buildings (`Turing Hall`, `Memorial Union`, `North Quad Residence`, etc.)
   - Private Storage bucket `issue-images` (5 MB limit; JPG/PNG/WebP/GIF) with authenticated owner/admin policies

> **Security Note**: Never place `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, or database passwords inside `VITE_*` client variables. Keep all private credentials strictly on the server.

---

## Vercel Deployment Guide

CampusCare AI includes [`vercel.json`](./vercel.json) configured for Vite SPA routing (`npm run build` → `dist/`) and `/api/*` passthrough.

### 1. Deploy the Frontend & Static Preview (Hackathon Demo Mode Ready)

1. Push your repository to GitHub, GitLab, or Bitbucket (or use the Vercel CLI).
2. Import the project in **Vercel** (`Add New → Project`):
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Deploy immediately — Hackathon Demo Mode works out of the box with zero secrets required.

### 2. Deploying with Serverless `/api/*` or Full-Stack Node Hosting

- Because `server.ts` serves a persistent Express runtime (including local disk uploads under `data/uploads/` and Cloud SQL TCP connections), choose one of the following for full-stack production:
  1. **Vercel + External Node/Cloud Run API or Vercel Functions**:
     - Add `GEMINI_API_KEY` and server environment variables in **Vercel Project Settings → Environment Variables** (never prefix secrets with `VITE_`).
     - If hosting `server.ts` on Cloud Run / Render / Railway alongside a Vercel frontend, route `/api/*` in `vercel.json` to your backend service URL.
  2. **Vercel + Supabase Storage/PostgreSQL**:
     - Apply `supabase/schema.sql` to your Supabase project.
     - Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel Environment Variables, and keep `SUPABASE_SERVICE_ROLE_KEY` and `GEMINI_API_KEY` server-side only.

### 3. CLI Quick Deploy

```bash
npm i -g vercel
vercel
vercel --prod
```

---

## 8-Step Hackathon Presentation Flow

1. **Student** selects a sample photo or uploads one and runs AI analysis.
2. **AI Triage** suggests category (`Facilities & HVAC` / `Campus Lighting & Access`), severity, title, and description.
3. **Duplicate Guard** detects an overlapping open issue in the same building and offers one-click evidence attachment or new submission.
4. **Priority Engine** calculates a 0–100 urgency score with transparent factor weights.
5. **Administrator** verifies and assigns maintenance staff (`Marcus Vance`, `Priya Nair`, etc.).
6. **Maintenance Staff** transitions status to `In Progress` → `Resolved` and attaches a verification photo.
7. **In-App Notifications** alert the Student and Admin at each milestone.
8. **Dashboard & Analytics** update KPIs, building breakdowns, and preventive recommendations live.
