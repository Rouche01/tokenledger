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
