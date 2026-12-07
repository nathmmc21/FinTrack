export type RoleName = 'user' | 'analyst' | 'admin';

export interface UserProfile {
  userId: string;
  email: string;
  fullName: string;
  role: RoleName;
  baseCurrency: string;
  avatarUrl?: string | null;
  authProvider?: 'local' | 'google' | 'hybrid';
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface NetWorthSummary {
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  activeAccountCount: number;
}

export interface Account {
  account_id: string;
  user_id: string;
  institution_id: number | null;
  institution_name: string | null;
  institution_type: string | null;
  account_type_id: number;
  type_code: string;
  account_type_name: string;
  is_liability: boolean;
  account_name: string;
  account_mask: string | null;
  currency: string;
  current_balance: string;
  credit_limit: string | null;
  is_active: boolean;
}

export interface Category {
  category_id: number;
  user_id: string | null;
  category_name: string;
  category_type: 'income' | 'expense' | 'transfer';
  icon: string;
  color_hex: string;
  is_system: boolean;
}

export interface Transaction {
  transaction_id: string;
  user_id: string;
  account_id: string;
  account_name: string;
  category_id: number | null;
  category_name: string | null;
  category_color: string | null;
  transfer_group_id: string | null;
  transaction_type: 'income' | 'expense' | 'transfer_in' | 'transfer_out';
  amount: string;
  transaction_date: string;
  merchant_name: string;
  raw_description: string | null;
  notes: string | null;
  status: 'pending' | 'posted' | 'void';
  is_recurring: boolean;
  ai_suggested_category_id: number | null;
  ai_confidence: string | null;
  categorization_source: 'manual' | 'ai_model' | 'llm' | 'rule';
}

export interface Budget {
  budget_id: string;
  category_id: number;
  category_name: string;
  color_hex: string;
  icon: string;
  period_month: string;
  limit_amount: string;
  alert_threshold_pct: string;
  rollover_enabled: boolean;
  spent_amount: string;
  remaining_amount: string;
  utilization_pct: string;
  budget_status: 'on_track' | 'warning' | 'exceeded';
}

export interface FinancialGoal {
  goal_id: string;
  linked_account_id: string | null;
  linked_account_name: string | null;
  goal_name: string;
  goal_category: string;
  target_amount: string;
  current_amount: string;
  remaining_amount: string;
  progress_pct: string;
  target_date: string | null;
  days_remaining: number | null;
  required_monthly_savings: string | null;
  priority: number;
  status: 'active' | 'completed' | 'paused' | 'cancelled';
}

export interface AIInsight {
  insight_id: string;
  insight_type: string;
  severity: 'info' | 'warning' | 'critical' | 'positive';
  title: string;
  summary: string;
  recommended_action: string | null;
  metric_value: string | null;
  is_dismissed: boolean;
  generated_at: string;
  related_category_id: number | null;
  related_category_name: string | null;
}

export interface AIForecastRow {
  forecast_id: string;
  category_id: number | null;
  category_name: string;
  color_hex: string;
  forecast_month: string;
  predicted_amount: string;
  lower_bound: string;
  upper_bound: string;
  confidence_score: string;
  trend_direction: 'increasing' | 'decreasing' | 'stable';
  model_version: string;
}

export interface SubscriptionItem {
  merchantName: string;
  categoryName: string;
  occurrences: number;
  averageAmount: number;
  annualizedCost: number;
  lastCharged: string;
  isFlaggedRecurring: boolean;
}
