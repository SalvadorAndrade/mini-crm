# Repository Agent Instructions

## Project

Mini CRM is a Next.js App Router application backed by PostgreSQL and Drizzle. It provides contacts, opportunities, follow-ups, dashboards, administration, and authenticated webhooks. Supabase Auth verifies identity; server code checks application roles. n8n workflows adapt external events to the CRM contracts.

## Next.js version guidance

This project uses Next.js 16.4.6. Before changing Next.js APIs or conventions, read the relevant guide in `node_modules/next/dist/docs/` for the installed version. In particular, use the App Router metadata API from the installed documentation rather than assuming behavior from a different Next.js version.

## Project references

- Requirements and acceptance: `docs/requirements/`, `docs/specs/`.
- Architecture and schema: `docs/architecture/`, `src/db/schema.ts`, and `drizzle/`.
- Sprints and delivery: `docs/planning/`.
- Tests and dated evidence: `docs/testing/`.
- Operations: `docs/operations/`.
- Portfolio case study: `docs/portfolio/`.

Preserve `PRD-*` requirement traceability across specifications, decisions, plans, and acceptance criteria. Distinguish the product owner role from the application's `admin` authorization role.

## Change and validation rules

- Keep changes within the accepted scope and preserve existing business behavior unless a requirement explicitly changes it.
- Update schemas, migrations, event contracts, workflows, fixtures, tests, and documentation together when changing a data contract.
- Do not run migrations against an existing or hosted database.
- Use synthetic data and reserved example domains. Never add credentials, private identifiers, or real customer information.
- Preserve the HTTP lookup helper's exact-host allowlist, HTTPS enforcement, GET/HEAD-only behavior, redirect blocking, and credential restrictions.
- Run local lint, TypeScript, and relevant tests when dependencies are already available. Do not install dependencies or access external services without authorization.
- Do not deploy or modify hosted infrastructure without explicit authorization.
