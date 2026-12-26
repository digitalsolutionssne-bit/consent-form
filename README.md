# School Consent Hub (`ConsentForm`)

Zero-cost single-number school WhatsApp consent form platform built for ~200 teachers and ~500 students.

## Architecture
- **Hot Path & Single-Origin Failover Proxy:** Cloudflare Workers (Free Tier) + Cloudflare D1 SQLite (Free Tier, no credit card).
- **Primary Web App Runtime:** Google AI Studio (`server.js` Express + WebSockets live presence).
- **Failover Web App:** GitHub Pages (identical static frontend; transparently served by Cloudflare Worker reverse proxy on AI Studio outages, plus direct client watchdog fallback).
- **Async Reporting & File Vault:** Google Apps Script (Pure V8) + Google Sheets (idempotent async mirror) + Google Drive (reference PDFs, caregiver uploads, immutable daily raw webhook JSONL logs, printable SHA-256 PDF audit reports).

See `AGENTS.md` for account isolation (`digitalsolutionssne@gmail.com`) and Dev/Prod deployment rules.
