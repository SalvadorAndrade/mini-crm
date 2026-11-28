# Engineering Retrospective

## Strengths

- Domain invariants are represented in application rules and PostgreSQL constraints.
- Webhook events use per-source authentication, schema validation, idempotency keys, and transaction boundaries.
- Purchase review distinguishes received events from confirmed business outcomes.
- The integration boundary keeps provider orchestration and credentials outside the CRM application.
- Architecture decisions, migration history, tests, and sprint evidence make trade-offs inspectable.
- Docker Compose and database smoke checks document a local path for validating persistence and migration behavior.

## Decisions that fit the documented scope

- **Drizzle plus reviewed SQL migrations:** keeps schema changes explicit and makes PostgreSQL behavior visible.
- **Synchronous processing:** avoids a queue and worker service in the MVP. Request duration and retry behavior need attention as event volume grows.
- **Database-backed idempotency:** unique keys and transaction handling protect against retries and duplicate deliveries.
- **Human review for uncertain purchases:** protects attribution and reporting from incomplete or ambiguous inputs, at the cost of operational review work.
- **n8n as an adapter layer:** reduces duplicated provider integrations in the app while adding a separately configured runtime dependency.
- **Authentication separated from authorization:** the identity provider verifies the user; the application database determines the account and role.

## Current limitations

- Supabase Auth remains a required identity provider; self-hosted authentication is not implemented.
- n8n workflow exports need destination-specific credentials, URLs, and imported workflow references.
- The available evidence documents historical verification; this portfolio copy has not been installed or functionally tested.
- Observability uses health endpoints, persisted integration state, and platform logs. The repository does not demonstrate a complete metrics, tracing, alerting, or SLO program.
- No coverage percentage is configured or claimed.
- The migration set is an independent fresh-database baseline. It does not provide a direct upgrade path for a database from an earlier installation after the external account field was renamed.

## Improvement opportunities

1. Verify the clean-install path with the documented Node.js version, run existing checks, and record current evidence for this copy.
2. Evaluate webhook signing, credential rotation, rate limiting, and abuse monitoring for a selected deployment model.
3. Evaluate a portable authentication provider and document migration implications before implementation.
4. Define retention and operational review policies for integration event payloads.
5. Set measurable observability goals and performance checks before increasing expected event volume.
6. Revisit synchronous processing only when measured traffic or latency justifies a queue and worker architecture.
7. Design a forward migration and compatibility plan only if an earlier database installation must be connected to this independent baseline.

These are recommendations, not implemented capabilities.
