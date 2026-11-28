# Case Study: Mini CRM — Sales Pipeline & Customer Follow-up

## Executive summary

Mini CRM is a full-stack sales operations application and a case study of software delivery from business requirements through implementation and documented validation. It models contacts, opportunities, follow-up activity, integration events, purchases, and attribution using a web application, PostgreSQL, and n8n adapters.

Salvador Martínez Andrade led the product and technical work primarily as an individual contributor, using AI-assisted development tools within a specification-led process. The repository retains requirements, architecture decisions, plans, acceptance criteria, tests, and dated evidence so readers can review both the implementation and the delivery approach. This case study does not claim team leadership or current validation of this portfolio copy.

## Product problem

Sales context may arrive through separate channels: conversations, account registrations, purchases, and manual follow-up. The product goal was to give administrators and sales users a consistent way to inspect contacts, manage opportunities, record next steps, review ambiguous events, and understand attribution.

## Delivery lifecycle

1. **Identify the problem.** Product requirements describe fragmented contact and opportunity context, missed follow-up, and the need to connect conversation, registration, and purchase events. See the [product requirements](../requirements/00-product-requirements.md).
2. **Define scope.** The plan separates the MVP scope (sprints 001–013) from Sprint 014, which remains planned and unexecuted. Sprint 000 bootstrap is recorded as closed. Scope and exclusions are documented in the [master sprint plan](../planning/plan-maestro-sprints.md).
3. **Structure requirements.** Product requirements, functional specifications, integration contracts, and non-functional constraints use traceable IDs. The repository contains no separate GoalSpec artifacts.
4. **Prioritize the MVP.** The planning record sequences authentication and the application shell, core CRM workflows, follow-ups, integration handling, reporting, and administration. Security, data integrity, and access control are treated as cross-sprint requirements.
5. **Plan incrementally.** Sprint plans decompose outcomes into deliverables, dependencies, acceptance criteria, validation steps, and risks. The historical records preserve gaps in sprint numbering rather than reconstructing a continuous sequence.
6. **Record architecture decisions.** Five ADRs document the stack, deployment portability, webhook idempotency, session authorization, and n8n integration boundary. See [architecture and ADRs](../architecture/README.md).
7. **Manage risks and dependencies.** The plans track upstream payload uncertainty, identity matching, authentication, database connectivity, email delivery, hosting constraints, and authorization for external changes. Unverified external behavior is recorded as pending rather than assumed.
8. **Implement the scope.** The application contains contact and opportunity management, follow-ups, administration, reporting, authenticated event handlers, and n8n workflow exports. The CRM owns validation, transactions, idempotency, and persistence; n8n adapts provider events to versioned contracts.
9. **Define acceptance.** Acceptance criteria connect requirements to observable UI, API, database, and integration behavior. See [requirements and acceptance criteria](../specs/README.md).
10. **Validate and reflect.** The repository contains dated sprint evidence and test suites. Those records describe historical runs of the source project; they are not current results for this sanitized copy. The [engineering retrospective](engineering-retrospective.md) records trade-offs and future improvements.

The [project management approach](project-management.md) explains traceability and delivery controls in more detail.

## Product scope represented in the code

- Contacts and normalized email/phone identifiers.
- Opportunities with stages, ownership, version checks, and an activity timeline.
- Follow-up queues and a dashboard.
- User administration and application roles.
- Authenticated event endpoints for conversation, registration, and purchase events.
- Duplicate-event handling, transaction boundaries, purchase review, and attribution.
- n8n workflow exports and synthetic simulators for the event adapters.

## Interface overview

Five static screenshots document the dashboard, pipeline, follow-up queue, contacts, and purchase-review screens. Their displayed data and selected visual elements have been modified for anonymization. See the [full screenshot gallery](../../README.md#screenshots).

## Architecture and event flow

```mermaid
flowchart TD
  Operator[Administrator or sales user] --> App[Next.js application]
  App --> Identity[Supabase Auth]
  App --> Services[Server-side authorization and CRM services]
  Services --> Postgres[(PostgreSQL)]
  Conversation[Crisp conversation] --> Automation[n8n workflow]
  Registration[Registration event source] --> Automation
  Purchase[Purchase event source] --> Automation
  Automation --> Enrichment[OpenAI enrichment where configured]
  Automation --> Webhooks[CRM webhook endpoints]
  Webhooks --> Validate[Authenticate, validate, deduplicate]
  Validate --> Postgres
  Postgres --> AdminReview[Admin review and reporting]
```

The CRM is the system of record for its domain data. n8n orchestrates external integrations and converts their inputs to versioned event contracts. Database constraints and transactions support safe handling of retries and concurrent deliveries.

## Key design choices and trade-offs

1. **PostgreSQL constraints complement application checks.** Unique keys and check constraints encode critical invariants close to the stored data.
2. **Webhook processing is synchronous and transactional.** The MVP does not introduce a queue or worker service. This keeps the deployment model simpler while making request duration and retry behavior important operational trade-offs.
3. **n8n is the integration boundary.** Provider orchestration and credentials stay outside the CRM application; the CRM receives normalized events. This adds a separately configured runtime dependency.
4. **Purchase review is explicit.** Incomplete or uncertain events can be reviewed before affecting reporting, at the cost of operational review work.
5. **Schema changes are explicit.** Versioned Drizzle migrations are not run automatically during application startup.
6. **Authentication and application authorization are separate.** Supabase Auth verifies identity; the application database supplies the active account and role.

## Controlled use of AI-assisted development

AI-assisted tools supported implementation and documentation. The project record constrains work through requirements, architecture decisions, sprint scope, acceptance criteria, and explicit validation steps. Human review and evidence remain the basis for claims; AI assistance is not presented as a substitute for testing or as proof that a result works.

## Evidence and limits

The code, migrations, workflow exports, tests, and dated sprint evidence are available in this repository. Sprint 013 is recorded as complete pending review; Sprint 014 is explicitly marked as planned and unexecuted. Other sprint records retain their own open acceptance items and historical status.

This repository is an independent baseline intended for a new database. The included migrations do not upgrade databases from earlier installations. The change to the `external_account_id` integration contract requires a separately designed compatibility strategy for any earlier installation.

No live demo, active external workflow, or production deployment is claimed. This portfolio copy has not received dependency installation, functional test, or build validation. See the [engineering retrospective](engineering-retrospective.md) for current limitations and improvement opportunities.
