// Review of n8n exports before versioning (integrations/n8n/README.md §5). Synthetic workflows only.
import { describe, expect, it } from "vitest";
import { reviewWorkflow } from "./n8n-json-check.mjs";

const clean = () => ({
  id: "crisp-plugin-workflow",
  name: "Datos CRM",
  active: false,
  nodes: [
    { name: "Trigger", type: "n8n-nodes-base.executeWorkflowTrigger", typeVersion: 1, parameters: {} },
    {
      name: "Crisp meta",
      type: "n8n-nodes-base.httpRequest",
      typeVersion: 4.2,
      parameters: { url: "=https://api.crisp.chat/v1/website/{{ $json.website_id }}/conversation/{{ $json.session_id }}/meta", sendHeaders: true },
      credentials: { httpBasicAuth: { id: "1", name: "Crisp plugin" } },
    },
    { name: "Router", type: "n8n-nodes-base.executeWorkflow", typeVersion: 1, parameters: { workflowId: "WORKFLOW_FIXTURE_ID" } },
  ],
  connections: { Trigger: { main: [[{ node: "Crisp meta", type: "main", index: 0 }]] }, "Crisp meta": { main: [[{ node: "Router", type: "main", index: 0 }]] } },
  pinData: {},
});

describe("reviewWorkflow", () => {
  it("summarizes nodes, connections, credentials by name and invoked workflows", () => {
    const { problems, summary } = reviewWorkflow(clean(), { expectId: "crisp-plugin-workflow" });
    expect(problems).toEqual([]);
    expect(summary).toMatchObject({
      id: "crisp-plugin-workflow",
      connections: ["Trigger [0] → Crisp meta", "Crisp meta [0] → Router"],
      credentials: ["httpBasicAuth: Crisp plugin"],
      invokedWorkflows: ['"WORKFLOW_FIXTURE_ID"'],
    });
  });

  it.each([
    ["pinned data", (w) => (w.pinData = { Trigger: [{ json: { session_id: "x" } }] }), /pinData/],
    ["bearer token in a header", (w) => (w.nodes[1].parameters.headerValue = "Bearer abcdefghijklmnop1234"), /bearer token/],
    ["openai-like key", (w) => (w.nodes[1].parameters.note = ["sk-", "abcdefghijklmnopqrstu"].join("")), /api key/],
    ["literal password field", (w) => (w.nodes[1].parameters.password = "hunter2"), /password field/],
    ["basic auth in a url", (w) => (w.nodes[1].parameters.url = "https://user:pw@host.test/x"), /basic auth/],
    ["real-looking email", (w) => (w.nodes[1].parameters.to = "persona@empresa.com.mx"), /email address/],
    ["phone number", (w) => (w.nodes[1].parameters.text = "llamar al 55 1234 5678"), /phone-like/],
    ["wrong id", (w) => (w.id = "otro"), /workflow id/],
  ])("flags %s without echoing the value", (_name, mutate, pattern) => {
    const w = clean();
    mutate(w);
    const { problems } = reviewWorkflow(w, { expectId: "crisp-plugin-workflow" });
    expect(problems.join("\n")).toMatch(pattern);
    for (const secret of ["abcdefghijklmnop1234", "hunter2", "persona@empresa", "1234 5678"]) expect(problems.join("\n")).not.toContain(secret);
  });

  it("accepts expressions in secret-named fields and synthetic emails", () => {
    const w = clean();
    w.nodes[1].parameters.token = "={{ $json.token }}";
    w.nodes[1].parameters.to = "cliente@example.test";
    expect(reviewWorkflow(w).problems).toEqual([]);
  });

  it("rejects something that is not a workflow", () => {
    expect(reviewWorkflow({ foo: 1 }).problems).toEqual(["not an n8n workflow export (no nodes array)"]);
  });
});
