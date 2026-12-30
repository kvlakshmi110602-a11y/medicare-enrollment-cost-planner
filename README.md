# Medicare Enrollment Cost Planner

A full-stack sample project by **Venkata Lakshmi Kothapalli** (United States) — Full Stack Developer.
Contact: vlakshmik1106@gmail.com · Portfolio: https://venkata-lakshmi-kothapalli.netlify.app/

Compare the true annual cost of three Medicare paths — **Original Medicare + Medigap + Part D**,
**Original Medicare + Part D with no supplement**, and a **sample Medicare Advantage plan** — including
premiums, medical cost sharing, prescription share, permanent Part B / Part D late-enrollment
penalties, sample IRMAA income tiers, and enrollment-window status.

> **Sample data only.** Every premium, deductible, copay, and IRMAA figure is illustrative —
> not a CMS amount, not a quote, and not benefits advice.

## What it shows (default sample inputs)

| Option | Premium | Annual total |
|---|---|---|
| Medicare Advantage (sample) | $215/mo | $3,816/yr |
| Original Medicare + Part D (no supplement) | $220/mo | $4,428/yr |
| Original Medicare + Medigap + Part D | $360/mo | $5,220/yr |

Delaying Part B and Part D by 24 months each adds a permanent **+$37/mo** Part B penalty
(10% per full 12 months delayed) and **+$8.40/mo** Part D penalty (1% per month) —
**$10,896 over 20 years** in this sample. At high care use the ranking flips: uncapped 20%
coinsurance makes Original-only the most expensive path, while Advantage cost sharing is
capped at the sample $4,500 out-of-pocket maximum.

## Features

- Three-option comparison ranked by annual total (12 × premium + medical + prescriptions)
- Part B late penalty: +10% per full 12 months delayed; Part D: +1% of base premium per month
- Lifetime penalty cost over a chosen horizon, plus "delay one more year" sensitivity
- Sample IRMAA tiers by income (Part B + Part D surcharges)
- Enrollment-window status: before / in / after the 7-month Initial Enrollment Period
- Hospital deductible per stay, 20% uncapped coinsurance vs Medigap absorption vs Advantage OOP cap
- Low / base / high care-use sensitivity
- REST API with validation, saved scenarios (in-memory), accessible demo UI (labels, focus
  outlines, `aria-live` results, WCAG-minded contrast)

## Tech stack

React.js + TypeScript (UI source in `src/`), JavaScript, HTML5, CSS3, Node.js REST API
(no framework — built-in `http`), Jest-style tests via Node's test runner, Git/GitHub.
Money is handled in integer cents to avoid floating-point drift.

**Interface note:** `npm start` serves the demo page in `public/index.html`, which calls the
same REST API. The React/TypeScript UI in `src/` is source code and is not wired to a build
tool in this repo, so it is not what runs.

## Architecture

![Architecture diagram](docs/architecture.svg)

```mermaid
flowchart LR
  A[Demo UI<br/>public/index.html] -->|POST /api/analyze| B[Node.js REST API<br/>server/server.js]
  B --> C[Cost engine<br/>lib/medicare.js]
  C --> D[Penalties + IRMAA]
  C --> E[3 options ranked<br/>by annual total]
  F[React + TypeScript<br/>src/ source only] -.->|same API contract| B
  G[Tests<br/>tests/medicare.test.js] --> C
```

## Run it

No install step is needed (the server uses only Node.js built-ins).

1. Download this repository (Code → Download ZIP on GitHub) and unzip it.
2. Open a terminal in the unzipped folder.
3. Run the tests: `npm test` (16 tests)
4. Start the demo: `npm start`
5. Open http://localhost:3040 in your browser **on that same computer**
   (localhost means your own computer — it is not a public link).
6. Try this: set "Months delayed Part B" to 24 and "Months delayed Part D" to 24,
   then click **Compare options** and watch the lifetime penalty appear.
7. Stop the server with `Ctrl+C`.

## API

- `GET /api/defaults` — default sample plan
- `POST /api/analyze` — `{ analysis, sensitivity }` for a plan (400 with field errors if invalid)
- `GET /api/scenarios` · `POST /api/scenarios` · `DELETE /api/scenarios/:id` — saved scenarios

## Project structure

```
lib/medicare.js                  pure cost engine (penalties, IRMAA, options, sensitivity)
server/server.js                 Node.js REST API + static demo server (port 3040)
public/index.html                accessible demo interface (what npm start serves)
src/App.tsx, src/types.ts        React/TypeScript UI source (not wired to a build tool)
src/components/MedicarePlanner.tsx
tests/medicare.test.js           16 tests (node --test)
docs/architecture.svg            architecture diagram
```
