# CRE Hub

Single-user deal and contact tracker for a commercial real estate broker (industrial / small-bay / flex).
Next.js + Postgres, password-gated, mobile-first.

## What's in it

- **Contacts / owners**: tiers A/B/C, source, mailing address, multiple properties per owner, conversation log with next follow-up date, search across names, phones and property addresses.
- **Import**: CSV or .xlsx, auto column mapping with manual override, preview, tier check. Rows with the same owner name + mailing address merge into one contact with several properties. Runs in 500-row batches.
- **Pipelines**: leasing and sale tracked separately, stage chips, board view on wide screens, key dates (optionally added to follow-ups), activity feed with stage-change history.
- **Analyzer**: NOI build-up, cap rate, price/SF, DSCR, debt yield, cash-on-cash, break-even occupancy, max price at each threshold ("where the deal breaks"), price × rate sensitivity grid, lease economics (escalations, free rent, TI, NER undiscounted and discounted, landlord payback), commission with tiers, co-broke and house split. Inputs save per deal. Thresholds are set in Settings.
- **Dashboard** and **Follow-ups**: overdue/today/upcoming across contacts and deals; mark done, snooze, reschedule.
- **Training**: a daily 16-question session (12 cards, 3 math drills, 1 spoken scenario) that picks up where you left off, plus open practice by module, a searchable term list, streak, accuracy and weakest items. Reviews are spaced at 1, 3, 7, 14 and 30 days. It never touches contacts, deals or pipeline numbers.

## Local development

```bash
cp .env.example .env.local   # fill in DATABASE_URL, APP_PASSWORD, SESSION_SECRET
npm install
npm run db:migrate
npm run dev
npm test                     # analyzer and training tests
```

Schema changes: edit `src/db/schema.ts`, then `npm run db:generate` and commit the new file in `drizzle/`.
Migrations run automatically on `npm start`.

### Training

- `src/lib/training.ts`: review schedule, daily queue, streak. The session size and new-card limit are in `SESSION`.
- `src/lib/training-content.ts`: starter cards and scenarios. New starter cards are added when a Training page loads. Existing ones are never overwritten, so changing the text of a card here doesn't change a database that already has it.
- `src/lib/training-drills.ts`: math drills. Answers come from `src/lib/analyzer.ts`.
- Every answer is saved through `recordAnswer` in `src/app/(app)/training/actions.ts`. It doesn't refresh pages on purpose, because that would rebuild the queue mid-session.

## Deploy on Railway

1. New project → **Deploy from GitHub repo** → `cre-hub`.
2. In the project, **+ New → Database → PostgreSQL**.
3. On the app service → **Variables**:
   - `DATABASE_URL` = `${{Postgres.DATABASE_URL}}`
   - `APP_PASSWORD` = your password
   - `SESSION_SECRET` (optional) = output of `openssl rand -hex 32`. If unset, the cookie key is derived from the password and database URL.
4. **Settings → Networking → Generate domain**. Railway builds with `npm run build` and starts with `npm start` (which migrates first).

Backups: `pg_dump "$DATABASE_URL" > backup.sql` from any machine with the connection string (Railway shows a public URL under the Postgres service's Connect tab).
