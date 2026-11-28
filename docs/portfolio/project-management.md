# Project Management and Delivery Approach

## Role and working model

Salvador Martínez Andrade led product and technical delivery primarily as an individual contributor. AI-assisted development tools supported implementation and documentation; requirements, decisions, acceptance criteria, code, and dated evidence are retained for review. This project does not claim leadership of a software team.

## Scope and status

The master plan defines 13 MVP sprint scopes (001–013), with Sprint 000 recorded as the closed technical bootstrap. Sprint 013 is documented as complete pending review. Sprint 014 is a separate follow-up plan and is explicitly unexecuted. Completion and acceptance status varies across the historical sprint records, so this portfolio presents per-sprint evidence instead of a single aggregate completion figure.

## Requirements and traceability

The project starts from product goals and functional, non-functional, integration, operational, and demonstration requirements. Requirement IDs use the generalized `PRD-*` namespace. Specifications, architecture decisions, sprint plans, and acceptance criteria retain cross-references to those IDs. The source record does not contain standalone GoalSpec documents; the PRD, specifications, decision records, and sprint acceptance criteria carry requirements and delivery traceability.

The product owner / responsible product role in historical documents is distinct from the application's `admin` role. The former describes product decisions; the latter is an authorization role implemented in the application.

## Planning and execution

Planning documents describe numbered sprint scopes, dependencies, deliverables, acceptance criteria, risks, and validation steps. Some sprint numbers are intentionally absent from the retained detailed plan files; the project record is preserved rather than reconstructed.

The incremental delivery process is documented as:

1. Define the product requirement and acceptance outcome.
2. Record architecture or integration decisions where a choice affects future work.
3. Break delivery into sprint-sized application, database, integration, and testing tasks.
4. Implement and validate locally before recording dated evidence.
5. Track external dependencies and mark unverified integrations as pending rather than complete.

The master plan treats security, data integrity, and access control as cross-sprint requirements. Sprint records connect scope to observed evidence and retain open acceptance items.

## Quality gates and evidence

The repository defines lint, TypeScript, unit tests, PostgreSQL integration tests, build, Playwright E2E, migration checks, and Docker Compose smoke checks. Sprint evidence records the command or scenario, date, result, and known limitation where available.

GitHub Actions is retained as a technical artifact. In this portfolio copy it is limited to manual dispatch. Historical pass counts remain associated with their original checkpoint date and are not presented as current results for this copy.

## Risk and dependency management

Planning and operations records identify dependencies on authentication, event-source contracts, n8n configuration, database connectivity, hosting constraints, email delivery, and deployment authorization. Risks such as uncertain upstream fields, identity matching, and duplicate event delivery are connected to integration contracts and validation criteria. External behavior is marked unverified when the repository does not contain evidence for it.

The integration boundary makes configuration ownership clear: provider credentials and workflow wiring are environment-specific, while CRM contracts and processing rules are versioned in this repository. Production changes are outside this portfolio copy's validation scope.

## AI-assisted development

AI-assisted tools were part of the development process. Project instructions and planning artifacts constrain work by scope, requirements, acceptance criteria, and review gates. The repository preserves code and dated evidence to support review of both generated and hand-written changes. Tool usage is not treated as validation or a substitute for technical judgment.
