import { db } from '../db/database';
import { accountsRepository } from '../repositories/accounts.repository';
import { budgetsRepository } from '../repositories/budgets.repository';
import { goalsRepository } from '../repositories/goals.repository';
import { transactionsRepository } from '../repositories/transactions.repository';
import { aiForecastService } from './ai-forecast.service';

export const dashboardService = {
  async getSummary(userId: string) {
    const currentMonth = new Date().toISOString().slice(0, 7) + '-01';

    const [netWorth, accounts, cashflowRes, budgets, goals, recentTx, insights, forecastsRes, catSpendRes] =
      await Promise.all([
        accountsRepository.getNetWorthSummary(userId),
        accountsRepository.listByUser(userId),
        db.query<{
          month_start: string;
          total_income: string;
          total_expense: string;
          net_savings: string;
          savings_rate_pct: string;
          rolling_3m_avg_expense: string;
        }>(
          `SELECT month_start::TEXT AS month_start, total_income, total_expense, net_savings, savings_rate_pct, rolling_3m_avg_expense
           FROM v_monthly_cashflow
           WHERE user_id = $1
           ORDER BY month_start ASC
           LIMIT 12`,
          [userId]
        ),
        budgetsRepository.listByMonth(userId, currentMonth),
        goalsRepository.listByUser(userId),
        transactionsRepository.list({ userId, limit: 8, page: 1 }),
        aiForecastService.getInsights(userId, false),
        db.query<{
          forecast_month: string;
          predicted_amount: string;
          lower_bound: string;
          upper_bound: string;
          confidence_score: string;
          trend_direction: string;
        }>(
          `SELECT forecast_month::TEXT AS forecast_month, predicted_amount, lower_bound, upper_bound, confidence_score, trend_direction
           FROM ai_forecasts
           WHERE user_id = $1 AND category_id IS NULL
           ORDER BY forecast_month ASC`,
          [userId]
        ),
        db.query<{
          category_id: number;
          category_name: string;
          color_hex: string;
          monthly_spend: string;
        }>(
          `SELECT category_id, category_name, color_hex, monthly_spend
           FROM v_category_spending_trends
           WHERE user_id = $1 AND month_start = $2::date
           ORDER BY monthly_spend DESC
           LIMIT 7`,
          [userId, currentMonth]
        ),
      ]);

    const cashflow = cashflowRes.rows;
    const latestMonth = cashflow.find((m) => m.month_start.startsWith(currentMonth.slice(0, 7))) || cashflow[cashflow.length - 1];

    return {
      netWorth,
      currentMonthKpis: {
        month: currentMonth,
        income: Number(latestMonth?.total_income ?? 0),
        expense: Number(latestMonth?.total_expense ?? 0),
        netSavings: Number(latestMonth?.net_savings ?? 0),
        savingsRatePct: Number(latestMonth?.savings_rate_pct ?? 0),
      },
      accounts,
      cashflowHistory: cashflow.map((c) => ({
        month: c.month_start,
        income: Number(c.total_income),
        expense: Number(c.total_expense),
        netSavings: Number(c.net_savings),
        rolling3mAvgExpense: Number(c.rolling_3m_avg_expense),
      })),
      totalExpenseForecast: forecastsRes.rows.map((f) => ({
        month: f.forecast_month,
        predicted: Number(f.predicted_amount),
        lower: Number(f.lower_bound),
        upper: Number(f.upper_bound),
        confidence: Number(f.confidence_score),
        trendDirection: f.trend_direction,
      })),
      categorySpending: catSpendRes.rows.map((c) => ({
        categoryId: c.category_id,
        categoryName: c.category_name,
        colorHex: c.color_hex,
        amount: Number(c.monthly_spend),
      })),
      budgets,
      goals,
      recentTransactions: recentTx.items,
      topInsights: insights.slice(0, 5),
    };
  },
};
