# Consent Form Platform

Zero-cost, single-number school WhatsApp consent form platform built for ~200 teachers and ~500 students — enabling teachers to create multi-question consent forms (with optional PDF/image attachments), collect caregiver responses **one question at a time via WhatsApp**, and visualize results in real time with automatic Google Sheets & Drive archiving.

---

## Simplified Architecture Diagram

```mermaid
flowchart TB
  subgraph Users["Users"]
    T["Teachers & School Admin (Web Browser)"]
    C["Caregivers (WhatsApp Mobile / Web Fallback)"]
  end

  subgraph Edge["Edge & Web UI (Transparent Failover)"]
    CF["Cloudflare Worker (Single-Origin Proxy, REST API & WhatsApp FSM)"]
    AI["Google AI Studio (Primary Web App + WebSocket Live Presence)"]
    GHP["GitHub Pages (Automatic Failover Static UI)"]
  end

  subgraph HotData["Hot Path & Messaging"]
    D1[("Cloudflare D1 SQLite (Forms, Roster, Sessions, Queue, Audit Chain)")]
    META["Meta WhatsApp Cloud API (1 Shared School Number)"]
  end

  subgraph Workspace["Google Workspace Archive (Async HMAC Mirror)"]
    GAS["Google Apps Script V8 (Signed Sync & File Bridge)"]
    SHEETS[("Google Sheets (Master Tabs + Per-Form Form_CODE Tabs)")]
    DRIVE[("Google Drive (Reference PDFs, Uploads, Daily JSONL & Audit PDFs)")]
  end

  T -->|"HTTPS / WebSocket"| CF
  CF -->|"Primary (Healthy)"| AI
  CF -.->|"Auto-Failover (Same URL)"| GHP

  C <-->|"WhatsApp Messages (Free WA Link / 1Q at a time)"| META
  META <-->|"Webhooks (HMAC) & Outbound API"| CF
  C -.->|"Tokenized Web Fallback Link"| CF

  CF <-->|"Low-Latency Read/Write & Dedupe"| D1
  CF -->|"Async Outbox Sync & Media Upload (HMAC)"| GAS
  GAS -->|"Idempotent Mirror & Per-Question Columns"| SHEETS
  GAS -->|"Reference PDFs, Uploads & SHA-256 Audit Packets"| DRIVE
```

---

## How the Components Interact

| Layer | Component | Role in the Stack |
| :--- | :--- | :--- |
| **Single Entry Point & Brain** | **Cloudflare Worker** (`worker/src/index.js`) | Serves as the stable URL for teachers, transparently proxies UI traffic from **Google AI Studio** (failing over seamlessly to **GitHub Pages** on any outage), hosts the authenticated REST API, runs the **1-question-at-a-time WhatsApp FSM**, enforces **`Include − Exclude`** eligibility on `START <CODE>`, enforces the **Either Parent** concurrency rule, and writes hash-chained audit logs. |
| **Hot Transactional Store** | **Cloudflare D1 SQLite** (`worker/schema.sql`) | Sub-50ms operational database storing students, caregivers, groups, forms, active conversation sessions, webhook deduplication (`processed_wamids`), dispatch queue, and async sync outbox. |
| **Primary & Failover Web UI** | **Google AI Studio** (`server.js`) + **GitHub Pages** (`frontend/`) | Identical Tailwind + vanilla ES module frontend. AI Studio adds Express + WebSocket live presence; if AI Studio is unavailable, the Cloudflare Worker transparently serves the GitHub Pages build with zero URL change (plus a client-side watchdog fallback). |
| **Caregiver Messaging** | **Meta WhatsApp Cloud API** | Connects one shared school WhatsApp Business number to all caregivers. Defaults to **$0 free `WA Link`** (caregiver-initiated `START <CODE>` opens a free 24h chat window; auto-refreshes reference PDFs from Drive before sending). Includes a tokenized web fallback link per student. |
| **Reporting & File Vault** | **Google Apps Script + Sheets + Drive** (`backend/Code.js`) | Receives HMAC-signed asynchronous batches from the Worker outbox so Google Workspace quotas never block live WhatsApp replies. Mirrors data to master tabs (`Directory`, `Forms`, `Sessions`, `AuditLog`) plus dedicated per-form tabs (`Form_<CODE>`) with one column per question, and archives reference PDFs, caregiver uploads, daily raw JSONL logs, and SHA-256 printable audit PDFs in Drive. |

---

## Key Capabilities
- **Form Builder & Editor:** Create and edit both draft and already-sent forms (with answered-question safety guards), drag-and-drop question reordering (with invalid-branching warnings), conditional branching, and PDF/image reference attachments with automatic Meta media refresh.
- **Precision Targeting & Fuzzy Exclusions:** Target by **Levels**, **Classes**, **Groups**, or **All Students**, then exclude full groups/levels/classes or individual students via typo-tolerant fuzzy search — backed by conflict detection, zero-recipient blockers, and already-sent duplicate guards.
- **WhatsApp Conversational Flow:** Delivers reference PDF + questions one at a time with fixed max-total counters (`1/N`), full-form pre-submission review (auto-filling `NA` for skipped conditional questions), strict `START <CODE>` target eligibility checks, and race-safe **Either Parent** completion.
- **Customizable Analytics Dashboard:** Per-column sorting (`Asc` / `Desc` / `Reset`), one column per question, interactive SVG **Donut / Bar / Column / By Class / By Level** charts, click-to-cross-filter, customizable widget studio (`+ Add Chart`, reorder, resize, reset), bulk & per-row **Retry Failed**, CSV download, and SHA-256 Audit PDF export.

---

## Environments & Operations
- **Account Isolation:** Strictly deployed under `digitalsolutionssne@gmail.com` (`digitalsolutionssne-bit` on GitHub).
- **Two Environments:** Separate **Dev** (`consent-form-dev`) and **Prod** (`consent-form`) repos, Workers, D1 databases, Apps Scripts, Google Drive folders, and AI Studio apps.
- See [AGENTS.md](./AGENTS.md) for deployment workflows, CI/CD pipelines, and testing standards.
