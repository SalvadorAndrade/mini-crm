// POST /api/webhooks/crisp (contratos §1, sprint-005.md §3.2). Transport, authentication and responses: webhook-route.ts.
import { crispIdempotencyKey, parseCrispEvent } from "@/integrations/crisp-payload";
import { processCrispEvent } from "@/integrations/crisp";
import { webhookPost } from "@/integrations/webhook-route";

export const dynamic = "force-dynamic";

export const POST = webhookPost({
  source: "crisp",
  secret: () => process.env.CRM_WEBHOOK_SECRET_CRISP,
  parse: parseCrispEvent,
  idempotencyKey: crispIdempotencyKey,
  process: processCrispEvent,
  describe: (o) => `${o.status} event=${o.event ?? "-"} opportunity=${o.opportunity}`,
});
