# Product Requirements — Generalized Historical Brief

## Document purpose

This document preserves the functional and delivery requirements that shaped the Mini CRM. Personal names, employer identity, private URLs, and private workflow identifiers have been removed. Requirement IDs use the neutral PRD-* namespace and remain linked from specifications, sprint plans, and acceptance criteria.

The statements below describe the requested product scope; they do not claim that every milestone or external integration is currently active.

## Problem and objective

Sales opportunities can be missed when conversation context, contact registration, purchases, and follow-up activity are spread across separate tools. The requested product is a small web CRM that connects those signals and gives sales users a visible pipeline and actionable follow-up list.

## Functional scope

1. **Pipeline:** create, edit, view, assign, and move opportunities between stages.
2. **Conversation integration:** create or link an opportunity from a Crisp conversation and retain the conversation reference.
3. **Follow-up:** record notes and activities, assign responsibility, set a next-contact date, and show overdue, stale, and unscheduled opportunities.
4. **Registration and purchase events:** receive signup and purchase events through n8n, identify the contact, and handle duplicate deliveries safely.
5. **Dashboard:** report opportunities, conversions, time from first contact to purchase, follow-up activity, and attributable sales.
6. **Persistence:** store CRM data in PostgreSQL and make it available through the application.

## Business definitions captured in the specification

- An opportunity is overdue when its next-contact date is in the past.
- An opportunity is stale when no follow-up has been recorded for 14 days.
- A sale is attributable when the contact had an opportunity created before the effective purchase time.

These rules are represented in the functional specification and acceptance criteria. Their exact time-zone and boundary behavior is documented with the implementation decisions.

## Integration requirements

- Crisp conversation events are adapted through n8n.
- Signup and purchase events are adapted through n8n and delivered to authenticated CRM webhooks.
- Provider credentials stay in the automation environment; the CRM receives normalized payloads.
- New workflow exports use the CRM - naming convention.
- External workflow imports, credentials, source URLs, and workflow IDs must be configured for the destination environment.
- The CRM should be able to handle retries without creating duplicate business records.

## Architecture and delivery constraints

The developer selects the application stack and data model, records material architecture decisions, and favors a deliverable MVP over unnecessary complexity. Schema changes are versioned and applied explicitly. The CRM should run locally and have a documented container-based path.

The initial plan used a 15-working-day delivery horizon with target checkpoints for repository/bootstrap, authentication and persistence, pipeline/follow-up, integration testing, and an end-to-end demonstration. These were planning targets; dated evidence remains in the sprint and testing records.

## Quality and acceptance intent

- Restrict application access through authentication and server-side authorization.
- Document setup, environment variables, data model, and significant technical decisions.
- Use synthetic data for tests and demonstrations.
- Make webhook processing idempotent and validate duplicate delivery behavior.
- Keep the application operable from documented instructions.
- Demonstrate the flow from conversation through opportunity management, follow-up, signup, purchase, and reporting where the required external test configuration is available.

## Product-owner and application roles

Historical product decisions are attributed to the **responsible product owner** role. This is separate from the application's admin role, which grants application permissions. The product-owner role describes requirement and scope decisions; it is not an application account.

## Source and privacy note

This is a generalized product brief, not a verbatim copy of a private employer document. Organization-specific examples, names, internal communication channels, domains, service IDs, and workflow IDs were removed while retaining the functional intent and traceability.