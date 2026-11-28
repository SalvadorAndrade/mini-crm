// POST /api/webhooks/purchase (contratos §3, sprint-007.md). Transport, authentication and responses: webhook-route.ts.
import { processPurchaseEvent } from "@/integrations/purchase";
import { parsePurchaseEvent, purchaseIdempotencyKey } from "@/integrations/purchase-payload";
import { webhookPost } from "@/integrations/webhook-route";

export const dynamic = "force-dynamic";

export const POST = webhookPost({
  source: "purchase",
  secret: () => process.env.CRM_WEBHOOK_SECRET_PURCHASE,
  parse: parsePurchaseEvent,
  idempotencyKey: purchaseIdempotencyKey,
  process: processPurchaseEvent,
  describe: (o) => (o.status === "ignored" ? `ignored reason=${o.reason}` : `${o.status} event=${o.event} sale=${o.sale} opportunity=${o.opportunity ?? "-"} attribution=${o.attribution}`),
});
