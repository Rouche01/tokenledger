export type OpenAICostAmount = {
  value?: number;
  currency?: string;
};

export type OpenAICostResult = {
  object?: string;
  amount?: OpenAICostAmount | null;
  line_item?: string | null;
  project_id?: string | null;
  api_key_id?: string | null;
  quantity?: number | null;
  quantity_unit?: string | null;
};

export type OpenAICostBucket = {
  object?: string;
  start_time: number;
  end_time: number;
  results: OpenAICostResult[];
};

export type OpenAICostsPage = {
  object?: string;
  data: OpenAICostBucket[];
  has_more?: boolean;
  next_page?: string | null;
};
