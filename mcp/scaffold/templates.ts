import {
  INGEST_ENDPOINTS,
  INGEST_ENV,
} from "../../src/lib/ingest/contract";

export type ScaffoldLanguage = "ts" | "py";
export type ScaffoldFramework = "node" | "cloudflare-worker";

export type ScaffoldInput = {
  language: ScaffoldLanguage;
  project: string;
  keyLabel: string;
  framework?: ScaffoldFramework;
};

function esc(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

export function scaffoldIngestHelper(input: ScaffoldInput): string {
  const project = esc(input.project.trim() || "my-project");
  const keyLabel = esc(input.keyLabel.trim() || project);
  const framework = input.framework ?? "node";

  if (input.language === "py") {
    return pythonHelper(project, keyLabel);
  }
  return framework === "cloudflare-worker"
    ? tsWorkerHelper(project, keyLabel)
    : tsNodeHelper(project, keyLabel);
}

function tsNodeHelper(project: string, keyLabel: string): string {
  return `/**
 * Soft-enable Tokenledger ingest helper (no Tokenledger npm package).
 * Requires ${INGEST_ENV.url} + ${INGEST_ENV.secret}. Missing either → null (no-op).
 * Fire-and-forget: never throw into the product path.
 */
const DEFAULT_PROJECT = '${project}';
const DEFAULT_KEY_LABEL = '${keyLabel}';
const DEFAULT_SOURCE = 'middleware';

export type TokenledgerResponseAdapter = 'openai' | 'openrouter' | 'anthropic';

export type TokenledgerFromResponseInput = {
  adapter: TokenledgerResponseAdapter;
  response: unknown;
  agent?: string;
  feature?: string;
  project?: string;
  keyLabel?: string;
  source?: string;
};

export type TokenledgerFalIngestInput = {
  model: string;
  feature?: string;
  agent?: string;
  costUsd?: number | null;
  units?: number | null;
  unitType?: 'image' | 'request';
  externalId?: string | null;
  occurredAt?: string;
  project?: string;
  keyLabel?: string;
  source?: string;
};

export type TokenledgerService = {
  ingestFromResponse(input: TokenledgerFromResponseInput): void;
  ingestFal(input: TokenledgerFalIngestInput): void;
};

type EnvLike = {
  ${INGEST_ENV.url}?: string;
  ${INGEST_ENV.secret}?: string;
};

export function createTokenledgerService(env: EnvLike): TokenledgerService | null {
  const baseUrl = env.${INGEST_ENV.url}?.trim().replace(/\\/+$/, '');
  const ingestSecret = env.${INGEST_ENV.secret}?.trim();
  if (!baseUrl || !ingestSecret) return null;
  return new TokenledgerServiceImpl(baseUrl, ingestSecret);
}

class TokenledgerServiceImpl implements TokenledgerService {
  constructor(
    private baseUrl: string,
    private ingestSecret: string,
  ) {}

  ingestFromResponse(input: TokenledgerFromResponseInput): void {
    void this.postFromResponse(input).catch((err) => {
      console.warn('tokenledger_ingest_unhandled', err);
    });
  }

  ingestFal(input: TokenledgerFalIngestInput): void {
    void this.postFal(input).catch((err) => {
      console.warn('tokenledger_ingest_unhandled', err);
    });
  }

  private async postFromResponse(input: TokenledgerFromResponseInput): Promise<void> {
    const body = {
      adapter: input.adapter,
      response: input.response,
      project: input.project?.trim() || DEFAULT_PROJECT,
      keyLabel: input.keyLabel?.trim() || DEFAULT_KEY_LABEL,
      source: input.source?.trim() || DEFAULT_SOURCE,
      ...(input.agent?.trim() ? { agent: input.agent.trim() } : {}),
      ...(input.feature?.trim() ? { feature: input.feature.trim() } : {}),
    };
    await this.postJson('${INGEST_ENDPOINTS.fromResponse.path}', body);
  }

  private async postFal(input: TokenledgerFalIngestInput): Promise<void> {
    const model = input.model?.trim();
    if (!model) {
      console.warn('tokenledger_fal_ingest_skipped', { reason: 'missing_model' });
      return;
    }
    const body = {
      provider: 'fal',
      model,
      project: input.project?.trim() || DEFAULT_PROJECT,
      keyLabel: input.keyLabel?.trim() || DEFAULT_KEY_LABEL,
      source: input.source?.trim() || DEFAULT_SOURCE,
      unitType: input.unitType ?? 'image',
      units: input.units ?? 1,
      ...(input.costUsd != null ? { costUsd: input.costUsd } : {}),
      ...(input.externalId?.trim() ? { externalId: input.externalId.trim() } : {}),
      ...(input.occurredAt?.trim() ? { occurredAt: input.occurredAt.trim() } : {}),
      ...(input.agent?.trim() ? { agent: input.agent.trim() } : {}),
      ...(input.feature?.trim() ? { feature: input.feature.trim() } : {}),
    };
    await this.postJson('${INGEST_ENDPOINTS.event.path}', body);
  }

  private async postJson(path: string, body: unknown): Promise<void> {
    try {
      const res = await fetch(\`\${this.baseUrl}\${path}\`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: \`Bearer \${this.ingestSecret}\`,
        },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const snippet = (await res.text().catch(() => '')).slice(0, 200);
        console.warn('tokenledger_ingest_failed', { path, status: res.status, snippet });
      }
    } catch (err) {
      console.warn('tokenledger_ingest_failed', { path, err });
    }
  }
}
`;
}

function tsWorkerHelper(project: string, keyLabel: string): string {
  // Same as node, plus optional ExecutionContext.waitUntil.
  const base = tsNodeHelper(project, keyLabel);
  return base
    .replace(
      `export type TokenledgerFromResponseInput = {
  adapter: TokenledgerResponseAdapter;
  response: unknown;
  agent?: string;
  feature?: string;
  project?: string;
  keyLabel?: string;
  source?: string;
};`,
      `export type TokenledgerFromResponseInput = {
  adapter: TokenledgerResponseAdapter;
  response: unknown;
  agent?: string;
  feature?: string;
  project?: string;
  keyLabel?: string;
  source?: string;
  /** Cloudflare Workers: keep the isolate alive until ingest finishes. */
  ctx?: ExecutionContext;
};`,
    )
    .replace(
      `export type TokenledgerFalIngestInput = {
  model: string;
  feature?: string;
  agent?: string;
  costUsd?: number | null;
  units?: number | null;
  unitType?: 'image' | 'request';
  externalId?: string | null;
  occurredAt?: string;
  project?: string;
  keyLabel?: string;
  source?: string;
};`,
      `export type TokenledgerFalIngestInput = {
  model: string;
  feature?: string;
  agent?: string;
  costUsd?: number | null;
  units?: number | null;
  unitType?: 'image' | 'request';
  externalId?: string | null;
  occurredAt?: string;
  project?: string;
  keyLabel?: string;
  source?: string;
  ctx?: ExecutionContext;
};`,
    )
    .replace(
      `  ingestFromResponse(input: TokenledgerFromResponseInput): void {
    void this.postFromResponse(input).catch((err) => {
      console.warn('tokenledger_ingest_unhandled', err);
    });
  }

  ingestFal(input: TokenledgerFalIngestInput): void {
    void this.postFal(input).catch((err) => {
      console.warn('tokenledger_ingest_unhandled', err);
    });
  }`,
      `  ingestFromResponse(input: TokenledgerFromResponseInput): void {
    this.schedule(input.ctx, () => this.postFromResponse(input));
  }

  ingestFal(input: TokenledgerFalIngestInput): void {
    this.schedule(input.ctx, () => this.postFal(input));
  }

  private schedule(ctx: ExecutionContext | undefined, run: () => Promise<void>): void {
    const promise = run().catch((err) => {
      console.warn('tokenledger_ingest_unhandled', err);
    });
    if (ctx?.waitUntil) ctx.waitUntil(promise);
  }`,
    );
}

function pythonHelper(project: string, keyLabel: string): string {
  return `"""
Soft-enable Tokenledger ingest helper (stdlib only — no Tokenledger package).
Requires ${INGEST_ENV.url} + ${INGEST_ENV.secret}. Missing either → None (no-op).
Fire-and-forget: never raise into the product path.
"""
from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from typing import Any, Literal, Optional

DEFAULT_PROJECT = "${project}"
DEFAULT_KEY_LABEL = "${keyLabel}"
DEFAULT_SOURCE = "middleware"

Adapter = Literal["openai", "openrouter", "anthropic"]


class TokenledgerService:
    def __init__(self, base_url: str, ingest_secret: str) -> None:
        self.base_url = base_url.rstrip("/")
        self.ingest_secret = ingest_secret

    def ingest_from_response(
        self,
        *,
        adapter: Adapter,
        response: Any,
        agent: Optional[str] = None,
        feature: Optional[str] = None,
        project: Optional[str] = None,
        key_label: Optional[str] = None,
        source: Optional[str] = None,
    ) -> None:
        body: dict[str, Any] = {
            "adapter": adapter,
            "response": response,
            "project": (project or DEFAULT_PROJECT).strip(),
            "keyLabel": (key_label or DEFAULT_KEY_LABEL).strip(),
            "source": (source or DEFAULT_SOURCE).strip(),
        }
        if agent and agent.strip():
            body["agent"] = agent.strip()
        if feature and feature.strip():
            body["feature"] = feature.strip()
        self._post("${INGEST_ENDPOINTS.fromResponse.path}", body)

    def ingest_fal(
        self,
        *,
        model: str,
        feature: Optional[str] = None,
        agent: Optional[str] = None,
        cost_usd: Optional[float] = None,
        units: Optional[float] = 1,
        unit_type: Literal["image", "request"] = "image",
        external_id: Optional[str] = None,
        project: Optional[str] = None,
        key_label: Optional[str] = None,
        source: Optional[str] = None,
    ) -> None:
        m = (model or "").strip()
        if not m:
            print("tokenledger_fal_ingest_skipped missing_model")
            return
        body: dict[str, Any] = {
            "provider": "fal",
            "model": m,
            "project": (project or DEFAULT_PROJECT).strip(),
            "keyLabel": (key_label or DEFAULT_KEY_LABEL).strip(),
            "source": (source or DEFAULT_SOURCE).strip(),
            "unitType": unit_type,
            "units": 1 if units is None else units,
        }
        if cost_usd is not None:
            body["costUsd"] = cost_usd
        if external_id and external_id.strip():
            body["externalId"] = external_id.strip()
        if agent and agent.strip():
            body["agent"] = agent.strip()
        if feature and feature.strip():
            body["feature"] = feature.strip()
        self._post("${INGEST_ENDPOINTS.event.path}", body)

    def _post(self, path: str, body: dict[str, Any]) -> None:
        try:
            req = urllib.request.Request(
                f"{self.base_url}{path}",
                data=json.dumps(body).encode("utf-8"),
                headers={
                    "Content-Type": "application/json",
                    "Authorization": f"Bearer {self.ingest_secret}",
                },
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=10) as res:
                if getattr(res, "status", 200) >= 400:
                    print("tokenledger_ingest_failed", path, getattr(res, "status", "?"))
        except Exception as err:  # noqa: BLE001 — never fail the product path
            print("tokenledger_ingest_failed", path, err)


def create_tokenledger_service(
    env: Optional[dict[str, str]] = None,
) -> Optional[TokenledgerService]:
    e = env if env is not None else os.environ
    base = (e.get("${INGEST_ENV.url}") or "").strip().rstrip("/")
    secret = (e.get("${INGEST_ENV.secret}") or "").strip()
    if not base or not secret:
        return None
    return TokenledgerService(base, secret)
`;
}
