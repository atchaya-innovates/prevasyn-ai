# PREVASYN — AI-Powered Healthcare Supply Chain Intelligence

**Predict • Prevent • Preserve**

PREVASYN is a full-stack healthcare supply chain intelligence platform built for *"The Last-Mile Healthcare Crisis: Preventing Essential Medicine Stockouts Before They Happen."*

> **Important Disclaimer:** PREVASYN uses synthetic demonstration data only and contains zero patient-identifiable information. It is a healthcare supply-chain decision-support platform—not a replacement for licensed clinical or pharmaceutical professionals.

---

## Core Capabilities

1. **Command Center (`/`)**: Unified operational KPIs derived from the same deterministic calculation pipeline, interactive Recharts visualizations (consumption vs. projected usable stock, 30/60/90-day expiry exposure, facility comparisons), multi-dimensional filters, and a live **"Run Supply Chain Analysis"** execution engine.
2. **Medicine Inventory (`/inventory`)**: Full formulary CRUD (add, edit, archive), lot-level batch tracking, cold-chain storage enforcement, atomic stock adjustments/quarantine/write-offs, pagination, sorting, and an immutable transaction ledger.
3. **Stockout Forecasting Engine (`/predictions`)**: Deterministic weighted moving average demand, demand variability safety stock, lead-time risk detection, days-of-cover, predicted stockout dates, and transparent mathematical explanations.
4. **Expiry Intelligence (`/expiry`)**: First-Expiry-First-Out (FEFO) ranking, 30/60/90-day and expired risk brackets, projected unconsumed waste estimation, and strict prohibition of expired/quarantined batches.
5. **Smart Redistribution Optimizer (`/redistribution`)**: Matches surplus facilities with deficit facilities while enforcing hard healthcare safety constraints (minimum reserve preservation, cold-chain compatibility, shelf-life > transit + 7 days, zero double-counting) and a mandatory human-approval workflow (`Proposed -> Approved -> Dispatched -> Received`).
6. **Procurement Planner (`/procurement`)**: Computes net order quantities after deducting eligible inbound transfers, prevents duplicate open purchase requests, and enforces officer approval gates (`Pending -> Approved -> Ordered -> Received`).
7. **Facility Management (`/facilities`)**: Hospital, clinic, and depot profiles, cold-chain certification, storage capacity tracking, and lead-time management.
8. **PREVASYN AI Assistant (`/assistant`)**: Server-side Gemini API integration behind a provider-independent adapter with Zod output validation and a deterministic fallback engine.
9. **Reports, Notifications & Immutable Audit Logs (`/reports`, `/notifications`, `/users`, `/settings`)**: Filterable CSV exports, print-friendly reports, role-scoped notifications, administrator RBAC management, and append-only audit logs.

---

## System Architecture

```mermaid
flowchart LR
    UI["Next.js App Router UI (Tailwind + Recharts)"] --> API["Next.js Route Handlers (/api/*)"]
    API --> AUTH["Auth & Session Layer (HMAC Cookie / Supabase Auth)"]
    API --> RBAC["Server-Side RBAC & Rate Limiter"]
    API --> ZOD["Zod Validation"]
    API --> SVC["Supply Chain Service Layer"]
    SVC --> ENG["Deterministic Engine (Forecasting, FEFO, Redistribution, Procurement)"]
    SVC --> AI["Provider-Independent AI Adapter (Gemini API + Deterministic Fallback)"]
    SVC --> DB["PostgreSQL (Supabase + RLS) or Synthetic Demo Store"]
```

---

## Database Relationship Design (`supabase/migrations/`)

```mermaid
erDiagram
    FACILITIES ||--o{ PROFILES : scopes
    FACILITIES ||--o{ INVENTORY_BATCHES : holds
    SUPPLIERS ||--o{ MEDICINES : supplies
    MEDICINES ||--o{ INVENTORY_BATCHES : stocked_in
    FACILITIES ||--o{ CONSUMPTION_LOGS : records
    MEDICINES ||--o{ CONSUMPTION_LOGS : consumed_in
    FACILITIES ||--o{ PURCHASE_REQUESTS : requests
    MEDICINES ||--o{ PURCHASE_REQUESTS : ordered_for
    FACILITIES ||--o{ REDISTRIBUTION_ORDERS : transfers_between
    INVENTORY_BATCHES ||--o{ INVENTORY_TRANSACTIONS : logged_in
    PROFILES ||--o{ AUDIT_LOGS : audited_by
```

Normalized PostgreSQL migrations in [`supabase/migrations/`](file:///c:/Users/abina/prevasyn-ai/supabase/migrations/0001_initial_schema.sql):
- `0001_initial_schema.sql` — 14 tables, UUID keys, constraints, indexes, and immutability triggers on `audit_logs` and `inventory_transactions`.
- `0002_rls_policies.sql` — Row Level Security (RLS) and least-privilege facility-scoped policies.
- `0003_atomic_functions.sql` — `atomic_adjust_batch` row-locked (`FOR UPDATE`) transaction function and `handle_new_user()` profile provisioning trigger.

---

## Deterministic Methodologies

### 1. Stockout Forecasting (`src/lib/engine/forecasting.ts`)
- **Usable Stock**: $\sum (\text{onHand} - \text{reserved})$ over active, non-expired batches.
- **Weighted Daily Demand ($WDD$)**: Recency-weighted consumption average ($0.50$ for $\le 14$ days, $0.30$ for $15\text{–}30$ days, $0.20$ for $>30$ days, normalized across populated buckets).
- **Safety Stock**: $\max(\text{defaultSafetyStock}, \lceil 1.65 \times \sigma_{\text{daily}} \times \sqrt{\text{leadTime}} \rceil)$ when $\ge 7$ days of history exist.
- **Reorder Point**: $\lceil WDD \times \text{leadTime} + \text{safetyStock} \rceil$.
- **Days of Cover**: $WDD > 0 \Rightarrow \text{usableStock} / WDD$.

### 2. Expiry & FEFO (`src/lib/engine/expiry.ts`)
- Ranks active non-expired batches per `(facility, medicine)` by ascending `expiry_date`.
- Strictly blocks `expired`, `quarantined`, and $\le 14$-day remaining shelf-life lots from redistribution.

### 3. Redistribution Optimizer (`src/lib/engine/redistribution.ts`)
- Computes source minimum reserve: $\max(\text{safetyStock}, \text{minStock}, \lceil WDD \times \max(\text{leadTime}, 7) \rceil)$.
- Enforces cold-chain compatibility (`coldChainRequired => destination.coldChainCapable`).
- Deducts allocated units across candidate targets to prevent inventory double-counting.

### 4. Procurement Planner (`src/lib/engine/procurement.ts`)
- Subtracts eligible inbound redistribution transfers from gross 30-day + lead-time replenishment need.
- Suppresses duplicate recommendations when `pending_approval`, `approved`, or `ordered` purchase requests exist.

---

## Synthetic Demo Dataset (`src/lib/demo-data.ts`)

Includes **5 facilities** (including ambient-only Facility C to demonstrate cold-chain protection), **15 essential medicines**, **multi-lot batches** (expired, quarantined, 30/60/90-day expiry, safe), **90 days of deterministic consumption history**, and the challenge benchmark quantities:
- **Medicine X (Ceftriaxone 1g IV)**: Facility A = 5, Facility B = 100 (35 reserved by `RO-2026-001`), Facility C = 20
- **Medicine Y (Insulin Glargine — Cold-Chain)**: Facility A = 80, Facility B = 10, Facility C = 15 (quarantined)
- **Medicine Z (Amoxicillin-Clavulanate)**: Facility A = 20, Facility B = 15, Facility C = 120

---

## Security Model

- **Authentication**: HMAC-SHA256 signed `HttpOnly` session cookies in Demo Mode (`src/lib/security/session.ts`), or Supabase Auth (`@supabase/ssr`) when configured.
- **Server-Side RBAC (`src/lib/security/rbac.ts`)**: Enforces `administrator`, `inventory_manager` (facility-scoped or global), `procurement_officer`, and `viewer` permissions on every protected Route Handler.
- **Validation & Safety**: Centralized Zod schemas (`src/lib/validation/schemas.ts`), sliding-window rate limiting (`src/lib/security/rate-limit.ts`), idempotency keys, and immutable audit logs (`405` on `PATCH`/`DELETE`).

---

## Local Setup & Commands

```powershell
# 1. Install dependencies
npm.cmd install

# 2. Configure environment (optional for Demo Mode; defaults to synthetic demo)
copy .env.example .env.local

# 3. Run TypeScript, ESLint, and automated tests
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test

# 4. Build and run production server
npm.cmd run build
npm.cmd run start
```

### Connecting Live Supabase & Gemini
1. Create a Supabase project and execute `supabase/migrations/0001_initial_schema.sql`, `0002_rls_policies.sql`, and `0003_atomic_functions.sql` in order.
2. Set `NEXT_PUBLIC_APP_MODE=supabase`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` in `.env.local` (never commit `.env.local`).
3. Run `npm.cmd run db:seed` to populate the synthetic benchmark dataset.
4. Set `GEMINI_API_KEY` (server-side only) in `.env.local` to enable live Gemini responses; otherwise PREVASYN automatically uses its deterministic fallback engine.

---

## Docker & Google Cloud Run Deployment

Build and deploy using [`Dockerfile`](file:///c:/Users/abina/prevasyn-ai/Dockerfile) and [`deploy/cloudrun.service.yaml`](file:///c:/Users/abina/prevasyn-ai/deploy/cloudrun.service.yaml):

```bash
docker build -t prevasyn-ai:latest .
docker run -p 8080:8080 --env-file .env.local prevasyn-ai:latest
# Health endpoint: GET http://localhost:8080/api/health
```

For Google Cloud Run:
```bash
gcloud builds submit --tag REGION-docker.pkg.dev/PROJECT_ID/prevasyn/prevasyn-ai:latest
gcloud run services replace deploy/cloudrun.service.yaml --region REGION
```

---

## Engineering Documentation
- [`docs/DEMO_WALKTHROUGH.md`](file:///c:/Users/abina/prevasyn-ai/docs/DEMO_WALKTHROUGH.md) — 10-step evaluator demonstration script
- [`docs/REQUIREMENT_TRACEABILITY.md`](file:///c:/Users/abina/prevasyn-ai/docs/REQUIREMENT_TRACEABILITY.md) — Requirement-to-test traceability matrix
