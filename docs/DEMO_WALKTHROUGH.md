# PREVASYN — Reproducible Evaluator Walkthrough

This guide walks an evaluator through all 10 core capabilities using the seeded synthetic regional healthcare dataset.

> **Disclaimer:** All facilities, medicines, batches, consumption logs, and users in Demo Mode are synthetic demonstration data. No patient-identifiable information exists anywhere in the platform.

## 1. Dashboard Overview (`/` & `/login`)
1. Open `/login` and click **Administrator** (`admin@prevasyn.demo`) under *Evaluator Role Quick-Access*.
2. On the **Command Center** (`/`), inspect the 9 live KPIs derived from the deterministic engine:
   - Total Medicines Tracked: `15`
   - Total Facilities: `5`
   - Critical & High Risk Alerts, Expiry Exposure ($), Redistribution Opportunities, Pending Transfer Approvals, and Procurement Recommendations.
3. Click any KPI card to verify navigation to its detailed module.

## 2. Supply Chain Analysis Execution (`/`)
1. Click **Run Supply Chain Analysis** in the Command Center header.
2. Observe the new **Latest Deterministic Analysis Execution** panel showing:
   - Exact ISO execution timestamp
   - Dataset label and total records analyzed
   - Critical/High counts and computed findings with mathematical explanations.

## 3. Stockout Prediction (`/predictions`)
1. Open **Stockout Predictions**.
2. Locate **Medicine X (Ceftriaxone 1g IV)** at **Facility A — Metro General Hospital**:
   - Usable stock: `5` units, weighted daily demand `~4.2/day`, `~1.2` days of cover, Lead-Time Breach Risk flagged (`CRITICAL`).
3. Inspect the transparent calculation basis and recommended action.

## 4. Expiry Intelligence (`/expiry`)
1. Open **Expiry Intelligence**.
2. Review the 4 shelf-life brackets (`Expired`, `≤ 30 Days`, `31–60 Days`, `61–90 Days`).
3. Verify:
   - **Oxytocin (`OXY-A-EXP`)** is marked `Expired` and strictly blocked (`LOCK`) from clinical use and redistribution.
   - **Insulin Glargine (`INS-C-01`)** at Facility C is `Quarantined` and blocked.
   - **Insulin Glargine (`INS-A-01`)** (expires in 26 days) and **Amoxicillin (`AMX-C-01`)** (expires in 24 days) are ranked FEFO `#1`.

## 5. Redistribution Recommendation (`/redistribution`)
1. Open **Smart Redistribution**.
2. Inspect pending transfer **`RO-2026-001`**: transferring `35` units of Medicine X from Facility B (holds `100` units, preserving reserve) to Facility A (`5` units), using near-expiry batch `CEF-B-01`.
3. Verify that **Medicine Y (Cold-Chain)** is never recommended for transfer to **Facility C** (ambient-only).

## 6. Procurement Planning (`/procurement`)
1. Open **Procurement Planner**.
2. Review net replenishment recommendations (already reduced by eligible inbound redistribution quantities and deduplicated against open purchase requests `PR-2026-001` / `PR-2026-002`).
3. Click **Create Purchase Request** on a recommended item and track its approval queue.

## 7. AI Explanation (`/assistant`)
1. Open **PREVASYN AI**.
2. Click *"Which medicines may run out soon?"* or *"Which facilities have safe transferable surplus?"*.
3. Inspect the structured output: **Recommendation**, **Supporting Data**, **Explanation**, **Uncertainty**, and **Required Human Review** (powered by Gemini when `GEMINI_API_KEY` is configured, or the deterministic fallback engine otherwise).

## 8. Human Approval Workflow (`/redistribution` & `/procurement`)
1. On **Smart Redistribution**, click **Approve** on `RO-2026-001`, then **Dispatch Stock**, then **Confirm Receipt & Reconcile**.
2. Verify Facility B's stock decreases atomically and Facility A receives the transferred batch with immutable transaction ledger entries.

## 9. Reports & Analytics (`/reports`)
1. Open **Reports & Audit**.
2. Switch across tabs (`Stockout Risk`, `Expiry Exposure`, `Redistribution`, `Procurement`, `Transactions`, `Immutable Audit Logs`).
3. Click **Export CSV** or **Print Report**.

## 10. Security Restrictions (`/login` + RBAC)
1. Sign out and sign in as **Viewer (Read-Only)** (`viewer@prevasyn.demo`) — verify analysis runs, inventory edits, approvals, and audit log viewing are blocked (`403`).
2. Sign in as **Facility A Manager** (`facilityA.manager@prevasyn.demo`) — verify cross-facility stock adjustments or approvals on Facility B are blocked (`403`).
