# Mini CRM — Sales Pipeline & Customer Follow-up

An independent portfolio case study of the software delivery lifecycle: from business requirements and acceptance criteria through architecture, implementation, integration workflows, and documented validation evidence.

**Author:** Salvador Martínez Andrade · **Role:** Technical Project Manager and individual technical contributor · **Status:** source and documentation; no public demo or active external integrations are claimed.

[Read this README in Spanish](README.es.md)

![Next.js](https://img.shields.io/badge/Next.js-16.4.6-000000?logo=next.js&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-5.9.3-3178C6?logo=typescript&logoColor=white) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?logo=postgresql&logoColor=white) ![n8n](https://img.shields.io/badge/n8n-workflows-EA4B71?logo=n8n&logoColor=white)

## Project Highlights

| Evidence | Verified scope |
|---|---|
| Sprint scope and status | The master plan defines 13 MVP scopes (001–013). Sprint 000 bootstrap is closed; Sprint 013 is recorded as complete pending review; Sprint 014 is planned and unexecuted. Per-sprint status varies, so no aggregate completion count is claimed. |
| Architecture decisions | 5 Architecture Decision Records (ADR-001–ADR-005). |
| Automation | 3 principal n8n workflow exports and 4 synthetic simulator workflows. |
| Traceability | Requirements, acceptance criteria, sprint plans, tests, and dated evidence are cross-referenced in the repository. |

## Explore the Project

- [Project Case Study](docs/portfolio/case-study.md)
- [Project Management](docs/portfolio/project-management.md)
- [System Architecture and ADRs](docs/architecture/README.md)
- [Engineering Retrospective](docs/portfolio/engineering-retrospective.md)
- [Requirements and Acceptance Criteria](docs/specs/README.md)
- [Sprint Planning](docs/planning/README.md)
- [Testing Evidence](docs/testing/README.md)
- [Integration Workflows](integrations/n8n/README.md)

## My role

I led product and technical delivery primarily as an individual contributor. My work included translating product needs into requirements, planning incremental delivery, recording architecture decisions, implementing the application and integrations, and defining acceptance criteria and validation evidence. AI-assisted development tools supported the work within a specification-led process; they did not replace technical review or validation. This case study does not claim team leadership.

## Problem and product goals

Sales activity can be fragmented across conversations, registrations, purchases, and manual follow-up. The CRM models contacts and opportunities, records activity, and accepts normalized events through explicit integration contracts. Administrators can review uncertain purchases before they affect attribution and reporting.

## Implemented capabilities

- Email sign-in and account recovery through Supabase Auth, with server-side authorization by application role.
- Contact and opportunity management, a sales pipeline, and optimistic concurrency checks.
- Follow-up scheduling, activity timeline, and dashboard metrics.
- Administration for users, integration events, and purchases requiring review.
- Authenticated webhook handlers for conversation, signup, and purchase events.
- Idempotent event handling, transactional writes, identity-conflict review, purchase attribution, and administrator confirmation or rejection.
- Versioned n8n workflows, schemas, adapters, and synthetic simulators.

These capabilities are present in the source code and local workflow exports. They do not imply a connection to an external n8n instance or production source system.

## Screenshots

> These illustrative screenshots are based on the original interface. Displayed data and selected visual elements have been modified for anonymization. They are static documentation images, not a live demo.

### Dashboard
Commercial and operational indicators.

![Dashboard showing commercial and operational indicators](docs/portfolio/screenshots/dashboard.png)

### Pipeline
Manage opportunities by stage.

![Pipeline showing opportunities organized by stage](docs/portfolio/screenshots/pipeline.png)

### Follow-ups
Track activities, due dates, and overdue work.

![Follow-ups showing activity and due-date controls](docs/portfolio/screenshots/follow-ups.png)

### Contacts
Review and administer contact records.

![Contacts showing the contact administration table](docs/portfolio/screenshots/contacts.png)

### Purchase validation
Review purchases before confirmation and attribution.

![Purchase validation showing purchases awaiting review](docs/portfolio/screenshots/purchase-validation.png)

## Architecture

```mermaid
flowchart LR
  User[CRM user] --> Web[Next.js App Router]
  Web --> Auth[Supabase Auth identity]
  Web --> DAL[Server authorization and CRM services]
  DAL --> DB[(PostgreSQL via Drizzle)]
  Sources[External event sources] --> N8N[n8n adapters]
  Crisp[Crisp conversation] --> N8N
  N8N --> OpenAI[OpenAI enrichment, where configured]
  N8N --> Hooks[Authenticated CRM webhooks]
  Hooks --> DB
  DB --> Review[Admin review and dashboard]
```

The CRM owns validation, idempotency, business transactions, and persistence. n8n owns provider-facing orchestration and maps upstream events to the CRM contracts. Destination endpoints, credentials, and workflow references require configuration.

## Integration workflows

The repository includes three principal exports: Crisp conversation enrichment, signup-to-CRM, and purchase-to-CRM. Four simulator workflows provide synthetic signup and purchase examples. The CRM exposes corresponding handlers under `/api/webhooks/`.

Workflow imports require destination credentials and a CRM base URL. Simulator exports contain placeholders for workflow references in the destination n8n instance. Imports and external executions have not been verified for this portfolio copy. See the [integration workflow guide](integrations/n8n/README.md).

## Technology

| Area | Stack |
|---|---|
| Application | Next.js 16.4.6, React 19.3.1, TypeScript 5.9.3 |
| UI | Tailwind CSS 4.3.3, Lucide React 1.67.0 |
| Data | PostgreSQL 17, Drizzle ORM 0.45.4, postgres.js 3.4.9 |
| Authentication | Supabase Auth, `@supabase/ssr` 0.12.7 |
| Automation | n8n workflows; Crisp and OpenAI adapters in workflow exports |
| Quality and delivery | Vitest 5.0.5, Playwright 1.64.1, ESLint 9.39.5, Docker Compose, GitHub Actions |

Versions come from the checked-in manifest and configuration. See [`package.json`](package.json) and the [application stack ADR](docs/architecture/adr-002-application-stack.md).

## Project management and delivery

The project uses requirements, traceability, acceptance criteria, decision records, sprint plans, testing evidence, and operations guides. The specification-led workflow connects product requirements (`PRD-*`), architecture decisions, sprint deliverables, acceptance criteria, and dated evidence. Historical completion and acceptance status varies by sprint. The source record contains no separate GoalSpec artifacts.

The [project management approach](docs/portfolio/project-management.md) explains prioritization, risk and dependency management, quality gates, and the use of AI-assisted development tools under documented constraints and review.

## Architecture and security decisions

- PostgreSQL constraints and transactions are part of the integrity boundary, including unique idempotency keys and unique external identifiers.
- Webhook credentials are checked before processing; payload size, content type, schema, and event identity are validated.
- Supabase Auth verifies user identity; application roles and authorization are checked server-side.
- Integration payloads are minimized, and test fixtures use synthetic data.
- Drizzle migrations are explicit. The application does not apply schema changes at startup.
- Webhooks use per-source bearer credentials over HTTPS. The documentation discusses stronger signing alternatives; the current implementation is not HMAC-signed.

## Migration baseline

This repository is an independent baseline intended for a **new database**. Its included migrations create the current schema from that baseline. They are not an in-place upgrade path for databases used by earlier installations. The `external_account_id` contract change is not directly compatible with those databases; integrating with an earlier installation requires a separately designed migration and compatibility strategy. No such migration is included here.

## Validation and current limitations

The repository defines unit, PostgreSQL integration, Playwright E2E, lint, TypeScript, build, migration-consistency, and Docker Compose smoke checks. GitHub Actions is configured for manual dispatch only in this portfolio copy. Historical results dated November 18, 2026 are recorded in [`docs/project-state/checkpoint.md`](docs/project-state/checkpoint.md); they have not been rerun against this copy.

- This copy has no installed dependencies and has not received functional test or build validation.
- Authentication depends on Supabase Auth; a self-hosted provider remains future work.
- n8n workflows need destination-specific URLs, credentials, and imported workflow references.
- No production connection or public demo is included or claimed.
- No coverage percentage is configured or claimed.

The expected Node.js line is 24.x. Local requirements and environment variables are in the [setup guide](docs/operations/local-setup.md) and [`.env.example`](.env.example). Common checks are `npm run lint`, `npm run typecheck`, `npm test`, and `npm run test:integration`; browser checks require their documented local setup.

## Roadmap

- Add contract tests for upstream payload changes and evaluate a configurable provider boundary.
- Improve structured observability without logging personal data.
- Evaluate queue-based webhook processing if measured throughput or latency requires it.
- Revisit authentication and deployment portability as separate follow-up projects.

These are future opportunities, not implemented capabilities. The [engineering retrospective](docs/portfolio/engineering-retrospective.md) records the trade-offs.

## Author

**Salvador Martínez Andrade** — Technical Project Manager focused on software delivery, product planning, architecture, and engineering collaboration.
