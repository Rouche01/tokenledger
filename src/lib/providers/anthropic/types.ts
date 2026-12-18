export type AnthropicCostResult = {
  amount: string;
  currency?: string;
  description?: string | null;
  model?: string | null;
  cost_type?: string | null;
  token_type?: string | null;
  workspace_id?: string | null;
};

export type AnthropicCostBucket = {
  starting_at: string;
  ending_at: string;
  results: AnthropicCostResult[];
};

export type AnthropicCostReport = {
  data: AnthropicCostBucket[];
  has_more?: boolean;
  next_page?: string | null;
};

export type AnthropicUsageCacheCreation = {
  ephemeral_1h_input_tokens?: number | null;
  ephemeral_5m_input_tokens?: number | null;
};

export type AnthropicUsageResult = {
  model?: string | null;
  uncached_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  cache_creation?: AnthropicUsageCacheCreation | null;
  output_tokens?: number | null;
};

export type AnthropicUsageBucket = {
  starting_at: string;
  ending_at: string;
  results: AnthropicUsageResult[];
};

export type AnthropicUsageReport = {
  data: AnthropicUsageBucket[];
  has_more?: boolean;
  next_page?: string | null;
};
