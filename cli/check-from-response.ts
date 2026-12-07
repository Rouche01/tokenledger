/**
 * Fixture check for response → ingest normalizers (no DB writes).
 *
 *   npx tsx cli/check-from-response.ts
 */
import {
  fromAnthropicResponse,
  fromOpenAIResponse,
  fromOpenRouterResponse,
  fromProviderResponse,
} from "../src/lib/ingest/from-response";

const meta = {
  project: "jobsync",
  keyLabel: "jobsync",
  agent: "check-from-response",
};

const chatPayload = {
  id: "chatcmpl-dispatch",
  model: "gpt-4.1-mini",
  usage: { prompt_tokens: 10, completion_tokens: 5 },
};

const openai = fromOpenAIResponse(
  {
    id: "chatcmpl-test",
    model: "gpt-4o-mini",
    usage: { prompt_tokens: 120, completion_tokens: 40, total_tokens: 160 },
  },
  meta,
);

const openrouter = fromOpenRouterResponse(
  {
    id: "gen-test",
    model: "anthropic/claude-sonnet-4",
    usage: {
      prompt_tokens: 200,
      completion_tokens: 50,
      cost: 0.0042,
    },
  },
  { ...meta, project: "stylens", keyLabel: "stylens" },
);

const anthropic = fromAnthropicResponse(
  {
    id: "msg_test",
    model: "claude-sonnet-4-20250514",
    usage: { input_tokens: 90, output_tokens: 30 },
  },
  { ...meta, project: "stylens", keyLabel: "stylens", source: "agent" },
);

const viaDispatch = fromProviderResponse("openai", chatPayload, meta);
const viaDispatchChat = fromProviderResponse(
  "openai",
  chatPayload,
  meta,
  "chat",
);

let failed = false;
try {
  fromOpenAIResponse({ id: "x", model: "gpt-4o" }, meta);
  failed = true;
} catch {
  // expected — no usage
}

let rejectedMediaKind = false;
try {
  fromProviderResponse("openai", chatPayload, meta, "images");
} catch {
  rejectedMediaKind = true;
}

console.log(
  JSON.stringify(
    {
      openai,
      openrouter,
      anthropic,
      viaDispatch,
      viaDispatchChat,
      rejectsEmptyUsage: !failed,
      rejectsUnimplementedKind: rejectedMediaKind,
    },
    null,
    2,
  ),
);

if (failed) {
  console.error("expected empty-usage OpenAI response to throw");
  process.exit(1);
}

if (!rejectedMediaKind) {
  console.error("expected kind=images to throw until media parsers ship");
  process.exit(1);
}
