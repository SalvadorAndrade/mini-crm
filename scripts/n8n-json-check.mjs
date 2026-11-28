#!/usr/bin/env node
// Review of an n8n workflow export before it is versioned (integrations/n8n/README.md §5). Offline and read-only: prints
// nodes, connections, credentials (by name) and invoked workflows, and fails (exit 1) on pinned data or values that look
// like secrets or real personal data. Never prints the suspicious value itself, only where it is.
// Usage: node scripts/n8n-json-check.mjs <workflow.json> [--expect-id <id>]
import { readFileSync } from "node:fs";

const SECRET_PATTERNS = [
  ["bearer token", /\bbearer\s+[A-Za-z0-9._~+/=-]{16,}/i],
  ["api key", /\b(sk-[A-Za-z0-9_-]{16,}|xox[abp]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16})\b/],
  ["password field", /^(password|passwd|secret|token|api[_-]?key|client[_-]?secret)$/i],
  ["basic auth in url", /\/\/[^/\s:@]+:[^/\s@]+@/],
  ["jwt", /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
];
const EMAIL = /[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+\.)+[A-Za-z]{2,}/g;
const ALLOWED_EMAIL_DOMAINS = /@(example\.(test|com|org|net))$/i;
const PHONE = /(?<![\w$-])\+?\d[\d\s().-]{9,16}\d(?![\w-])/;

export function reviewWorkflow(workflow, { expectId } = {}) {
  const problems = [];
  if (typeof workflow !== "object" || workflow === null || !Array.isArray(workflow.nodes)) {
    return { problems: ["not an n8n workflow export (no nodes array)"], summary: null };
  }
  if (expectId && workflow.id !== expectId) problems.push(`workflow id is not ${expectId}`);
  const pinned = workflow.pinData && Object.values(workflow.pinData).some((v) => Array.isArray(v) ? v.length : v);
  if (pinned) problems.push(`pinData has content in: ${Object.keys(workflow.pinData).join(", ")}`);

  const walk = (value, path, keyName) => {
    if (typeof value === "string") {
      for (const [label, re] of SECRET_PATTERNS) {
        if (label === "password field") continue;
        if (re.test(value)) problems.push(`${label} at ${path}`);
      }
      if (keyName && SECRET_PATTERNS[2][1].test(keyName) && value && !value.startsWith("={{")) problems.push(`password field at ${path}`);
      for (const m of value.matchAll(EMAIL)) if (!ALLOWED_EMAIL_DOMAINS.test(m[0])) problems.push(`email address at ${path}`);
      if (!value.startsWith("=") && PHONE.test(value) && !/^\d{4}-\d{2}-\d{2}/.test(value)) problems.push(`phone-like number at ${path}`);
    } else if (Array.isArray(value)) value.forEach((v, i) => walk(v, `${path}[${i}]`));
    else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) walk(v, `${path}.${k}`, k);
  };
  workflow.nodes.forEach((node, i) => {
    walk(node.parameters ?? {}, `nodes[${i}](${node.name}).parameters`);
    walk(node.notes ?? "", `nodes[${i}](${node.name}).notes`);
  });

  const summary = {
    id: workflow.id ?? null,
    name: workflow.name ?? null,
    active: workflow.active ?? null,
    nodes: workflow.nodes.map((n) => ({ name: n.name, type: n.type, typeVersion: n.typeVersion, disabled: Boolean(n.disabled) })),
    connections: Object.entries(workflow.connections ?? {}).flatMap(([from, outs]) =>
      Object.values(outs).flatMap((branches) => branches.flatMap((branch, b) => (branch ?? []).map((c) => `${from} [${b}] → ${c.node}`))),
    ),
    credentials: [...new Set(workflow.nodes.flatMap((n) => Object.entries(n.credentials ?? {}).map(([type, c]) => `${type}: ${c?.name ?? "?"}`)))],
    invokedWorkflows: [...new Set(workflow.nodes.filter((n) => n.type === "n8n-nodes-base.executeWorkflow").map((n) => JSON.stringify(n.parameters?.workflowId ?? null)))],
  };
  return { problems: [...new Set(problems)], summary };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [file, flag, expectId] = process.argv.slice(2);
  if (!file || (flag && flag !== "--expect-id")) {
    console.error("usage: node scripts/n8n-json-check.mjs <workflow.json> [--expect-id <id>]");
    process.exit(2);
  }
  let workflow;
  try {
    workflow = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    console.error("n8n-json-check: not valid JSON");
    process.exit(1);
  }
  const { problems, summary } = reviewWorkflow(workflow, { expectId });
  if (summary) console.log(JSON.stringify(summary, null, 2));
  for (const p of problems) console.error(`n8n-json-check: ${p}`);
  process.exit(problems.length ? 1 : 0);
}
