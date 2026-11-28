# Mini CRM — Project Guidance

## Product and architecture

- This repository contains a sales CRM with contacts, opportunities, follow-ups, reporting, role-based administration, and authenticated integration webhooks.
- Next.js App Router and TypeScript implement the application. PostgreSQL is the system of record; Drizzle migrations are explicit and versioned.
- Supabase Auth verifies identity. Application roles and access rules are enforced on the server.
- n8n owns provider-facing orchestration. The CRM validates and processes normalized event contracts.

## Source of truth

- Requirements and traceability: `docs/requirements/` and `docs/specs/`.
- Architecture decisions and schema: `docs/architecture/` and `drizzle/`.
- Sprint plans and delivery records: `docs/planning/`.
- Test approach and dated evidence: `docs/testing/`.
- Operational procedures: `docs/operations/`.
- Portfolio narrative: `docs/portfolio/`.

Preserve the requirements-to-acceptance-to-test traceability when changing behavior. Update linked documents in the same change. Keep historical test results tied to their original date; do not present them as current results without rerunning them.

## Working method

1. Read the relevant requirement, architecture decision, code, and existing tests before editing.
2. State the user-visible or data-contract impact before changing a contract.
3. Make the smallest change that satisfies the accepted requirement.
4. Add or update tests for changed behavior and run the relevant checks when dependencies are available.
5. Record evidence and limitations accurately.

## Security and data

- Never commit secrets, real customer data, private service IDs, or unreviewed exports.
- Use synthetic fixtures and reserved example domains.
- Keep webhook credentials per source, validate before processing, and preserve idempotency and transaction guarantees.
- Check role authorization in server code; a navigation or UI check is not authorization.
- Do not point tests, scripts, or migrations at shared or production services.

## Integrations and infrastructure

- Treat n8n workflow URLs, credentials, and imported workflow IDs as destination-specific configuration.
- The HTTP lookup helper is read-only by design. Preserve its exact-host allowlist, HTTPS restriction, GET/HEAD-only behavior, redirect blocking, and credential path restriction.
- Do not deploy, run external requests, change hosted services, or apply migrations without explicit authorization.
- The GitHub Actions workflow is manual-only in this portfolio copy until its owner enables automated triggers.
