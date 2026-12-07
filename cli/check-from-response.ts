/**
 * Fixture check for response → ingest normalizers (no DB writes).
 *
 *   npx tsx cli/check-from-response.ts
 */
import {
  fromAnthropicResponse,
  fromDeepSeekResponse,
  fromOpenAIEmbeddingsResponse,
  fromOpenAIImagesResponse,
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

const deepseek = fromDeepSeekResponse(
  {
    id: "ds-test",
    model: "deepseek-chat",
    usage: { prompt_tokens: 9, completion_tokens: 4, total_tokens: 13 },
  },
  { ...meta, project: "jobsync", keyLabel: "jobsync" },
);

const imagesDalle = fromOpenAIImagesResponse(
  {
    created: 1_700_000_000,
    model: "dall-e-3",
    data: [
      { url: "https://example.com/a.png" },
      { url: "https://example.com/b.png" },
    ],
  },
  { ...meta, project: "stylens", keyLabel: "stylens", agent: "avatar-twin" },
);

const imagesGpt = fromProviderResponse(
  "openai",
  {
    created: 1_700_000_001,
    model: "gpt-image-1",
    data: [{ b64_json: "aaa" }],
    usage: {
      input_tokens: 20,
      output_tokens: 80,
      total_tokens: 100,
    },
  },
  { ...meta, project: "stylens", keyLabel: "stylens", feature: "avatar" },
  "images",
);

const embeddingsThin = fromOpenAIEmbeddingsResponse(
  {
    object: "list",
    model: "text-embedding-3-small",
    data: [{ object: "embedding", index: 0 }, { object: "embedding", index: 1 }],
    usage: { prompt_tokens: 12, total_tokens: 12 },
  },
  { ...meta, project: "stylens", keyLabel: "stylens", agent: "closet-embed" },
);

const embeddingsViaDispatch = fromProviderResponse(
  "openai",
  {
    object: "list",
    model: "text-embedding-3-small",
    data: [{ index: 0 }],
    usage: { prompt_tokens: 5, total_tokens: 5 },
  },
  { ...meta, project: "stylens", keyLabel: "stylens", feature: "identity" },
  "embeddings",
);

let failed = false;
try {
  fromOpenAIResponse({ id: "x", model: "gpt-4o" }, meta);
  failed = true;
} catch {
  // expected — no usage
}

let rejectedEmptyImages = false;
try {
  fromOpenAIImagesResponse({ model: "dall-e-3", data: [] }, meta);
} catch {
  rejectedEmptyImages = true;
}

let rejectedImagesOnOpenRouter = false;
try {
  fromProviderResponse(
    "openrouter",
    { data: [{ url: "https://example.com/x.png" }], model: "dall-e-3" },
    meta,
    "images",
  );
} catch {
  rejectedImagesOnOpenRouter = true;
}

let rejectedEmptyEmbeddings = false;
try {
  fromOpenAIEmbeddingsResponse({ model: "text-embedding-3-small", data: [] }, meta);
} catch {
  rejectedEmptyEmbeddings = true;
}

let rejectedEmbeddingsOnAnthropic = false;
try {
  fromProviderResponse(
    "anthropic",
    {
      model: "text-embedding-3-small",
      data: [{ index: 0 }],
      usage: { prompt_tokens: 1, total_tokens: 1 },
    },
    meta,
    "embeddings",
  );
} catch {
  rejectedEmbeddingsOnAnthropic = true;
}

console.log(
  JSON.stringify(
    {
      openai,
      openrouter,
      anthropic,
      viaDispatch,
      viaDispatchChat,
      deepseek,
      imagesDalle,
      imagesGpt,
      embeddingsThin,
      embeddingsViaDispatch,
      rejectsEmptyUsage: !failed,
      rejectsEmptyImages: rejectedEmptyImages,
      rejectsImagesOnOpenRouter: rejectedImagesOnOpenRouter,
      rejectsEmptyEmbeddings: rejectedEmptyEmbeddings,
      rejectsEmbeddingsOnAnthropic: rejectedEmbeddingsOnAnthropic,
    },
    null,
    2,
  ),
);

if (failed) {
  console.error("expected empty-usage OpenAI response to throw");
  process.exit(1);
}

if (!rejectedEmptyImages) {
  console.error("expected empty images data[] to throw");
  process.exit(1);
}

if (!rejectedImagesOnOpenRouter) {
  console.error("expected kind=images on openrouter to throw");
  process.exit(1);
}

if (!rejectedEmptyEmbeddings) {
  console.error("expected empty embeddings data[] without usage to throw");
  process.exit(1);
}

if (!rejectedEmbeddingsOnAnthropic) {
  console.error("expected kind=embeddings on anthropic to throw");
  process.exit(1);
}

if (imagesDalle.unitType !== "image" || imagesDalle.units !== 2) {
  console.error("expected dalle images → unitType image units=2");
  process.exit(1);
}

if (imagesGpt.unitType !== "image" || imagesGpt.units !== 1) {
  console.error("expected gpt-image → unitType image units=1");
  process.exit(1);
}

if (
  embeddingsThin.unitType !== "embed" ||
  embeddingsThin.units !== 2 ||
  embeddingsThin.inputTokens !== 12
) {
  console.error("expected embeddings → unitType embed units=2 inputTokens=12");
  process.exit(1);
}

if (
  embeddingsViaDispatch.unitType !== "embed" ||
  embeddingsViaDispatch.units !== 1
) {
  console.error("expected dispatch embeddings → unitType embed units=1");
  process.exit(1);
}

if (deepseek.provider !== "deepseek" || deepseek.unitType !== "tokens") {
  console.error("expected deepseek adapter → provider deepseek unitType tokens");
  process.exit(1);
}
