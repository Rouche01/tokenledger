export type OpenRouterKeyData = {
  label: string;
  is_management_key?: boolean;
  limit: number | null;
  limit_remaining: number | null;
  usage: number;
  usage_daily: number;
  usage_weekly: number;
  usage_monthly: number;
};

export type OpenRouterKeyResponse = {
  data: OpenRouterKeyData;
};

export type OpenRouterActivityItem = {
  date: string;
  model: string;
  model_permaslug?: string;
  endpoint_id?: string;
  prompt_tokens?: number;
  completion_tokens?: number;
  reasoning_tokens?: number;
  cached_tokens?: number;
  requests?: number;
  usage: number;
  provider_name?: string;
};

export type OpenRouterActivityResponse = {
  data: OpenRouterActivityItem[];
};

export type OpenRouterCreditsResponse = {
  data: {
    total_credits: number;
    total_usage: number;
  };
};
