# LeakGuard

100% client-side payout & leakage auditor for Amazon, Flipkart, Blinkit, and Zepto sellers.

## Quick Start

Needs Node 20+.

```bash
npm install
npm run dev        # local dev server
npm test           # run unit tests
npm run build      # type-check + production bundle in dist/
```

## Optional Lead Capture Env Vars (`.env`)

- `VITE_FORMSPREE_ID=yourFormId`
- `VITE_WHATSAPP_NUMBER=9198XXXXXXXX`
- `VITE_LEAD_EMAIL=you@domain.com`

If none are set, the lead form cleanly copies the formatted audit request to the user's clipboard.

## Capabilities & Scope

- **Zero Server Upload:** Parsing and reconciliation execute in-browser via Web Worker (`dist/` injects a strict CSP).
- **Wide & Long-Format CSV/Excel:** Supports both separate columns and raw long-format transaction logs (`Row Type` + `Signed Amount`).
- **Indian Defaults:** Day-first (`DD/MM/YYYY`) date parsing, timezone-safe Excel serial date decoding, and an 18% GST multiplier toggle on settlement fees.
- **Policy Reminder:** Always confirm current marketplace claim deadlines and photo/unboxing requirements inside each seller panel before filing.
