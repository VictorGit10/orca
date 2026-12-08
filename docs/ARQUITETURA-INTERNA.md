# Arquitetura interna do Orça

Referência técnica detalhada. O resumo que as IAs leem está em `../AGENTS.md`.
Este arquivo guarda o detalhe que não cabe no resumo; ele não é uma instrução
separada.

## Project Overview

Orça is a Brazilian Portuguese personal finance app (currency: BRL). Data persists via localStorage (auto-save) with optional Supabase real-time sync across devices. When Supabase env vars are absent, the app works offline-only and opens straight into the app; JSON export/import (in `AjudaModal`) is then the only backup path. When Supabase is configured, `src/Portao.jsx` requires email + code login (Supabase Auth) and checks `orca_membros` before rendering the app. The core workflow: configure once (fixed expenses, income, category goals, emergency reserve), then each month inform the real balance and distribute the resulting saldo livre across categories, investment and savings objectives. v1.3 adds integrated objectives (`D.objs`), an `extra` flag on transactions, an optional advanced Home view, and `schemaVersion` on snapshots.

## Commands

```bash
npm run dev       # Vite dev server with HMR
npm run build     # Production build to dist/
npm run lint      # ESLint 9 flat config (eslint .)
npm run test      # Vitest — run tests once
npm run test:watch # Vitest — watch mode
npm run preview   # Preview production build
```

`npm run backup` reads `.env.local` and, because `events` is protected by RLS, authenticates first: it prompts for the email code, or uses `SUPABASE_SERVICE_ROLE_KEY` if present. It never writes credentials to the repo.

## Architecture

**Component structure:**
- `src/main.jsx` — Renders `Portao` (not `App` directly)
- `src/Portao.jsx` — Auth gate: email + code login, `orca_sou_membro()` membership check, "sem acesso" screen, and the old-address migration notice
- `src/App.jsx` — Shell: navigation, FAB, help button (`?`), modals
- `src/hooks/useAppData.js` — State management hook (localStorage, rollover, computed values, Supabase sync, hist backfill from snapshots)
- `src/store/reducer.js` — Reducer function (`reduceD`), rollover logic (`applyRollover`), and storage keys (`STORAGE_KEY`, `QUEUE_KEY`, `CLIENT_ID`, `FAMILY_ID`)
- `src/lib/supabase.js` — Supabase client initialization, persisted Auth session (`persistSession`, `autoRefreshToken`, PKCE) and `supabaseReady` flag
- `src/utils.js` — Pure functions: `BRL`, `mLeft`, `nowYM`, `prevYM`, `calcSpent`, `calcSumGoals`, `calcGoalsRemaining`, `calcSaldo`, `calcMonthTotal`, `histFromSnaps`, `mergeHist`, `pickBaseline`, etc.
- `scripts/backup.mjs` — Dumps the whole `events` table to JSON (`npm run backup`); reads `.env.local`, never hardcode credentials
- `scripts/publicar-pages.sh` — Author-specific deploy: builds with `.env.local`, publishes the new site and the old-address migration notice
- `supabase/schema.sql` — Step 1: `events` table, Realtime, and open RLS policies
- `supabase/002_login.sql` — Step 2: `orca_membros`, membership functions, and RLS restricted to authenticated members
- `src/palette.js` — Color palette (`P`)
- `src/seed.js` — Initial data (`SEED`)
- `src/components/` — UI components (atoms, HomeTab, SaldoTab, CompTab, HistTab, AnaliseTab shell, AnaliseHistSection, AnalisePlanSection, GastoModal, RemanejoModal, SaldoCalcModal, AjudaModal, GastosFixosSection, EntradasSection)

**State:** `useAppData` hook manages a single `D` object via `useState` and `reduceD`. Computed values (spent, totals, saldo, objectives) use `useMemo`. Data auto-saves to localStorage on every change. Key state added in v1.3: `D.objs` (savings objectives), `D.schemaVersion` (snapshot compatibility), and `tx.extra` (extraordinary flag).

**Navigation:** Tab-based via `useState(0)` — no router library. Five tabs: Início, Saldos, Obrig., Histórico, Análise.

**Monthly rollover:** `applyRollover()` in `src/store/reducer.js` checks if the month changed. If so, it archives the closing month into `D.hist` (per-category goals, reserva, bal, pote — capped at 36 entries), clears the saldo calculator scratchpad (`D.calc`), zeroes balance, clears `inc` (legacy), removes received (`got: true`) reimbursements, resets pending reimbursements to `got: false`, accumulates `investGoal` into `investAcumulado`, and queues a `SNAPSHOT_MONTHLY` event to localStorage for Supabase sync.

**Monthly history (aba Análise):** `D.hist` stores one record per closed month: `{ m: 'YYYY-MM', cats: { catId: goal }, res, bal, inv }`. Spent-per-month is always recomputed from `D.txs` (never pruned); goals/reserva of past months only exist in `hist`. On session start, `catchUp` fetches ALL `SNAPSHOT_MONTHLY` events (not just the latest) and merges them into `hist` via `histFromSnaps` + `mergeHist` (local records win per month) — this backfills history for data created before `hist` existed. Offline-only installs build `hist` from rollovers going forward.

⚠️ **Snapshot month semantics — read before touching `histFromSnaps`.** A `SNAPSHOT_MONTHLY` is written *after* `applyRollover`, so its payload is already the NEW month's state: `payload.lastMonth` is the month starting and `payload.bal` is already zeroed. The goals/reserve inside it are the ones that were in force during the month that just CLOSED. Therefore `histFromSnaps` labels each legacy snapshot with `prevYM(payload.lastMonth)`. Getting this wrong shifts the entire history by one month (it did, before v1.2). Snapshots written by v1.2+ carry `payload.hist` and are used directly instead of being reconstructed.

**Baseline selection (`pickBaseline`):** normally the most recent snapshot. A device that snapshots before finishing catch-up can write an incomplete baseline that freezes the app in a wrong past, so a candidate is rejected when an OLDER snapshot holds more than double its transaction count. `mergeHist` also takes a `minM` floor (the earliest transaction month) to drop phantom months produced by the backfill.

**Saldo calculator:** `D.calc = { accts: [{ id, name, val }], cards: [{ id, name, val }] }` is a month-scoped scratchpad (cleared at rollover) used by `SaldoCalcModal` (button "Calc" next to Saldo informado): sum of accounts minus card invoices. It does NOT change the saldo livre formula — applying it just dispatches `UPD_BAL` with the computed result (supports multiple accounts).

**Styling:** All inline `style={{}}` objects — no CSS framework, no CSS modules. `index.css` has only a global reset and animation keyframes.

**Remanejamento:** The `RemanejoModal` redistributes "saldo livre" across category goals and investment — core budget balancing feature.

**Objectives (`D.objs`):**
- Shape: `{ id, name, target, saved, monthly, paidYm }`.
- `monthly` is a flow commitment subtracted by `calcUnalloc` (like `investGoal`); `saved` is a protected pot subtracted by `calcSaldo` (like `investAcumulado`).
- `+ Aporte` sets `paidYm` to the current month, so the rollover does not credit the same monthly contribution twice. `effectiveObjMonthly` skips objectives already paid this month and objectives that reached the target.
- `applyRollover` adds `monthly` to `saved` only when `paidYm !== closing month`, zeroes `monthly` when the target is reached, and resets `paidYm`. Deleting an objective releases `saved` back to the free balance.
- Events are additive: `ADD_OBJ`, `UPD_OBJ` (partial fields), `DEL_OBJ` (id). Old clients ignore them via `default: return prev`.

**Extraordinary (`tx.extra`):**
- `calcSpent` (category goals) excludes extra; `calcMonthTotal` (cash in Análise) includes extra; `calcMonthRecurring` and `calcExtraTotal` provide the recurring/extra views.
- `ADD_TX` writes `extra: form.extra || false`; `UPD_TX` uses `action.payload.extra ?? old.extra ?? false` so an old-client edit does not erase the flag.
- The UI shows a badge in `HistTab` and a “Fora do padrão” line. Extraordinary money counts in the month’s cash total, but NOT in the Home “Restante do Mês”, which is the remaining of the category goals.

**Snapshots and versioning:**
- `SNAPSHOT_MONTHLY` payload now carries `objs`, the extended `hist` totals (`fixTot`, `instMonth`, `incTot`) and `schemaVersion` (currently 2).
- `pickBaseline` prefers the highest `schemaVersion` among snapshots; `applyRollover`/`loadData`/JSON import stamp the current version.
- Old-client snapshots do not know `extra`/`objs`/new hist fields. If an old client writes a snapshot after new data exists, those fields can be shadowed. Update every device before using objectives/extra; `MIG_RENAME_CAT` self-heals, but `objs`/`extra` do not.

**Login and access (Supabase):**
- `src/Portao.jsx` wraps `App`. Without a session it renders the email/code forms; with a session it calls `orca_sou_membro()` and renders the app only when true, otherwise the "sem acesso" screen.
- Login uses `signInWithOtp({ shouldCreateUser: false })` + `verifyOtp({ type: 'email' })`. The session persists in localStorage and refreshes automatically (PKCE).
- `orca_membros` maps `user_id` → `family_id`. Adding a person requires a row there; creating the auth user alone is not enough.
- `002_login.sql` replaces the open policies from `schema.sql` with `orca_ler` / `orca_gravar`, restricted to `authenticated` users whose `family_id` is in `orca_minhas_familias()`. `events` remains append-only.
- If `orca_sou_membro()` fails (offline, or the migration was not applied), `Portao` lets the device through to preserve offline/local use. This is a deliberate fallback, not a security boundary.
- `VITE_ORCA_HOSTS` / `VITE_ORCA_NOVO_ENDERECO` control the old-address migration notice. Self-hosted deployments must add their host or disable the notice, otherwise they are redirected to the author's site.

**Sync architecture (Supabase):**
- `src/lib/supabase.js` initializes the Supabase client; `supabaseReady` flag indicates env vars are present. When true, a session is required before `useAppData` is mounted.
- Event queue: unsynced actions are stored in localStorage under `orca-queue` and sent via `triggerSync()` on the next online event
- `CLIENT_ID` (per-device UUID) and `FAMILY_ID` (from env) tag every event for multi-device conflict resolution
- RLS filters every read/write by `family_id`; the client also sends `.eq('family_id', FAMILY_ID)` explicitly
- `SNAPSHOT_MONTHLY` events in the `events` table serve as catch-up baselines (chosen by `pickBaseline`, which prefers the highest `schemaVersion`, not blindly the newest)
- New event types (`ADD_OBJ`, `UPD_OBJ`, `DEL_OBJ`, `MIG_RENAME_CAT`) and new payload fields (`extra`, `objs`, `fixTot`, `instMonth`, `incTot`, `schemaVersion`) require no Supabase schema migration — the `events` table stores arbitrary `event_type`/JSONB
- `SNAPSHOT_MONTHLY` is also how a JSON import restores state: it replaces `D` wholesale and propagates the restore to the other devices
- Real-time: Postgres changes subscription pushes remote events from other devices into local state (only after login)

## Key Conventions

- JavaScript only (no TypeScript)
- All UI text is Brazilian Portuguese
- Currency formatting via `BRL()` helper in `utils.js`
- Calculation logic is in pure functions in `utils.js` — testable without React
- ESLint: `no-unused-vars` ignores variables starting with uppercase or underscore
- Never remove or change the meaning of an existing `event_type` — months-old events are still replayed. Changes must be additive; `default: return prev` lets older clients ignore unknown events
- Never hardcode credentials, family ids, or personal record ids in source — this repo is public
- The `anon key` is public by design; the `family_id` is not a secret either. What protects data is the Auth session + the `orca_membros` row + RLS. Never loosen those policies to make a client work; access changes go in `002_login.sql`
- Adding a person means two steps: create the user in Supabase Auth and insert the `user_id`/`family_id` row in `orca_membros`. `shouldCreateUser: false` prevents self-signup
- Data model originally specced in `Apenas histórico/EstruturaBasica.md`, a sibling directory of the author's working copy that is NOT part of this repository

## Saldo Livre Formula

```
Saldo informado + Entradas do mês + Ressarcimentos pendentes - Gastos fixos - Parcelas pendentes - Reserva - Pote de Investimentos - Potes de objetivos = SALDO LIVRE
```

**Important:** The deduction is `investAcumulado` (the accumulated investment pot), NOT `investGoal` (the monthly target). This is by design — the accumulated pot represents money already committed to investments but still sitting in the bank account, so it must be subtracted to reflect the truly free balance. Each month, `applyRollover` adds `investGoal` to `investAcumulado`.

**Ressarcimentos:** Reimbursements are created through the GastoModal with the "reembolsável" toggle. They count toward saldo only from the month after they were created (pending reimbursements from past months). At month rollover, received (`got: true`) reimbursements are removed since their value has already been absorbed into the balance.

Saldo livre − metas das categorias − investGoal − objsMonthly = "disponível para alocar" (positive = surplus, negative = over-budget).

## Home “Restante do Mês”

```
Restante do Mês = soma das metas das categorias - gastos registrados nas categorias
```

`calcGoalsRemaining(cats, spent)` is the big number on Home. It is the remaining of the value the user allocated to the categories (the “livre”), NOT the saldo livre. Category spending consumes the goals; it does not change the saldo livre. Investment, savings objectives and money not yet distributed are separate. Extraordinary spending appears in the “Fora do padrão” line and does not change this number. Do not redefine this as `saldo - monthTotal` or subtract `investGoal`/`objsMonthly` — that was tried and produced a number that did not match the sum of the category remainders.