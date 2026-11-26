export type FalBillingEvent = {
  request_id: string;
  endpoint_id: string;
  timestamp: string;
  quantity?: number;
  output_units?: number;
  unit?: string;
  unit_price?: number;
  percent_discount?: number | null;
  cost_subtotal?: number;
  cost_discount?: number;
  cost_total?: number;
  cost_estimate_nano_usd?: number;
  tags?: Record<string, string>;
};

export type FalBillingEventsResponse = {
  billing_events?: FalBillingEvent[];
  next_cursor?: string | null;
  has_more?: boolean;
};

export type FalAccountBillingResponse = {
  username?: string;
  credits?: {
    current_balance?: number;
    currency?: string;
  };
};
