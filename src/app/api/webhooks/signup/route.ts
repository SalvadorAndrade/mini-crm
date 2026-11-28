// POST /api/webhooks/signup (contratos §2, sprint-007.md). Transport, authentication and responses: webhook-route.ts.
import { processSignupEvent } from "@/integrations/signup";
import { parseSignupEvent, signupIdempotencyKey } from "@/integrations/signup-payload";
import { webhookPost } from "@/integrations/webhook-route";

export const dynamic = "force-dynamic";

export const POST = webhookPost({
  source: "signup",
  secret: () => process.env.CRM_WEBHOOK_SECRET_SIGNUP,
  parse: parseSignupEvent,
  idempotencyKey: signupIdempotencyKey,
  process: processSignupEvent,
  describe: (o) => `${o.status} event=${o.event} contact=${o.contact}`,
});
