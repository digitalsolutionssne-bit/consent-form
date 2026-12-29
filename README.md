# Consent Form Platform

Zero-cost, single-number school WhatsApp consent form platform built for ~200 teachers and ~500 students — enabling teachers to create multi-question consent forms (with optional PDF/image attachments), collect caregiver responses **one question at a time via WhatsApp**, and visualize results in real time with automatic Google Sheets & Drive archiving.

---

## System Architecture

```mermaid
flowchart LR
  %% Left: Users & Channels
  subgraph L1["1. Users"]
    T(["Teachers & Admin"])
    C(["Caregivers"])
  end

  subgraph L2["2. WhatsApp Channel"]
    META["Meta WhatsApp Cloud API - 1 Shared School Number"]
  end

  %% Center: Single Core Hub
  subgraph L3["3. Core Edge Hub (Cloudflare Free Tier)"]
    CF["Cloudflare Worker - Proxy, REST API & WhatsApp FSM"]
    D1[("Cloudflare D1 SQLite - Live Operational DB")]
  end

  %% Right: Web UI + Async Google Workspace Archive
  subgraph L4["4. Web App Runtime"]
    AI["Google AI Studio - Primary UI & WebSockets"]
    GHP["GitHub Pages - Auto-Failover UI"]
  end

  subgraph L5["5. Google Workspace Archive (Async)"]
    GAS["Google Apps Script V8"]
    SHEETS[("Google Sheets - Master & Form_CODE Tabs")]
    DRIVE[("Google Drive - PDFs, Uploads & Audit Logs")]
  end

  %% Teacher flow (top track)
  T -->|"HTTPS / WS"| CF
  CF -->|"Primary"| AI
  CF -.->|"Auto-Failover"| GHP

  %% Caregiver flow (bottom track)
  C <-->|"WhatsApp Chat"| META
  META <-->|"Webhooks & Replies"| CF
  C -.->|"Web Fallback Link"| CF

  %% Storage & Async Sync (right track)
  CF <-->|"Live Read / Write"| D1
  CF -.->|"HMAC Outbox Sync"| GAS
  GAS -->|"Per-Question Tabs"| SHEETS
  GAS -->|"Files & SHA-256 PDF"| DRIVE

  %% Clean dual-mode-safe styling
  classDef user fill:#0f766e,stroke:#14b8a6,color:#ffffff,stroke-width:1.5px
  classDef hub fill:#065f46,stroke:#10b981,color:#ffffff,stroke-width:2px
  classDef db fill:#1e293b,stroke:#64748b,color:#f8fafc,stroke-width:1.5px
  classDef wa fill:#14532d,stroke:#22c55e,color:#ffffff,stroke-width:1.5px
  classDef ui fill:#1e3a8a,stroke:#60a5fa,color:#ffffff,stroke-width:1.5px
  classDef gws fill:#78350f,stroke:#f59e0b,color:#ffffff,stroke-width:1.5px

  class T,C user
  class CF hub
  class D1 db
  class META wa
  class AI,GHP ui
  class GAS,SHEETS,DRIVE gws
```

### End-to-End Runtime Flow

```mermaid
sequenceDiagram
  autonumber
  actor Teacher
  participant Worker as Cloudflare Worker + D1
  participant Meta as Meta WhatsApp API
  actor Caregiver
  participant GWS as Apps Script + Sheets/Drive

  Teacher->>Worker: Create form, upload reference PDF & pick targets (Include - Exclude)
  Worker->>GWS: Save PDF to Drive & pre-warm Meta media_id
  Teacher-->>Caregiver: Share $0 free WA Link (START CODE)
  Caregiver->>Meta: Tap link & send "START CODE"
  Meta->>Worker: HMAC-verified webhook
  Worker->>Worker: Verify target eligibility & Either Parent rule
  Worker->>Meta: Deliver Reference PDF + Q1 (1/N)
  loop One question at a time (with conditional branching)
    Caregiver->>Meta: Tap button or reply
    Meta->>Worker: Validate, save answer & send next question
  end
  Worker->>Meta: Show full N/N review summary (auto-fill NA for skipped)
  Caregiver->>Meta: Tap "Confirm & Submit"
  Worker->>Worker: Record hash-chained audit event & supersede other caregivers
  Worker-->>Teacher: Live dashboard & dynamic charts update instantly
  Worker-->>GWS: Async HMAC mirror to Sheets (Form_CODE tab) & Drive JSONL
```

---

## How the Components Interact

| Layer | Component | Role in the Stack |
| :--- | :--- | :--- |
| **Core Edge Hub** | **Cloudflare Worker** (`worker/src/index.js`) | Single stable URL for teachers; proxies UI traffic from **Google AI Studio** with transparent failover to **GitHub Pages**; serves the REST API; runs the **1-question-at-a-time WhatsApp FSM**; enforces **`Include − Exclude`** eligibility on `START <CODE>` and the **Either Parent** rule; maintains the SHA-256 hash-chained audit log. |
| **Hot Live Database** | **Cloudflare D1 SQLite** (`worker/schema.sql`) | Sub-50ms operational store for students, caregivers, groups, forms, active conversation sessions, webhook deduplication (`processed_wamids`), dispatch queue, and async sync outbox. |
| **Web App Runtime** | **Google AI Studio** (`server.js`) + **GitHub Pages** (`frontend/`) | Identical Tailwind + vanilla ES module UI. AI Studio adds Express + WebSocket live presence; if AI Studio is unreachable, the Cloudflare Worker transparently serves GitHub Pages at the exact same URL (plus a client-side watchdog fallback). |
| **WhatsApp Channel** | **Meta WhatsApp Cloud API** | Connects one shared school WhatsApp Business number to all caregivers. Defaults to **$0 free `WA Link`** (caregiver-initiated `START <CODE>` opens a free 24h chat window; auto-refreshes reference PDFs from Drive if missing or >25 days old). Includes a tokenized web fallback link per student. |
| **Async Archive & Vault** | **Google Apps Script + Sheets + Drive** (`backend/Code.js`) | Receives HMAC-signed asynchronous batches from the Worker outbox so Google Workspace quotas never slow down WhatsApp replies. Mirrors data to master tabs (`Directory`, `Forms`, `Sessions`, `AuditLog`) plus dedicated per-form tabs (`Form_<CODE>`) with one column per question, and archives reference PDFs, caregiver uploads, daily raw JSONL logs, and SHA-256 printable audit PDFs in Drive. |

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
