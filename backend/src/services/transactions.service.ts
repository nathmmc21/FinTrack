import { parse } from 'csv-parse/sync';
import { transactionsRepository } from '../repositories/transactions.repository';
import { aiCategorizerService, cleanMerchantName } from './ai-categorizer.service';
import { Errors } from '../utils/errors';

export const transactionsService = {
  async create(
    userId: string,
    input: {
      accountId: string;
      categoryId?: number | null;
      transactionType: 'income' | 'expense' | 'transfer_in' | 'transfer_out';
      amount: number;
      transactionDate: string;
      merchantName?: string;
      rawDescription?: string;
      notes?: string | null;
      status?: 'pending' | 'posted' | 'void';
      isRecurring?: boolean;
      autoCategorize?: boolean;
    }
  ) {
    const rawDesc = input.rawDescription || input.merchantName || '';
    let categoryId = input.categoryId ?? null;
    let merchantName = input.merchantName?.trim() || cleanMerchantName(rawDesc);
    let aiSuggestedCategoryId: number | null = null;
    let aiConfidence: number | null = null;
    let categorizationSource: 'manual' | 'ai_model' | 'llm' | 'rule' = 'manual';

    if (input.autoCategorize || categoryId === null) {
      const ai = await aiCategorizerService.categorize({
        userId,
        rawDescription: rawDesc || merchantName,
        amount: input.amount,
        transactionType: input.transactionType,
      });
      aiSuggestedCategoryId = ai.categoryId;
      aiConfidence = ai.confidence;
      if (categoryId === null) {
        categoryId = ai.categoryId;
        categorizationSource = ai.source;
      }
      if (!input.merchantName?.trim()) {
        merchantName = ai.cleanedMerchant;
      }
    }

    return transactionsRepository.createViaFunction({
      userId,
      accountId: input.accountId,
      categoryId,
      transactionType: input.transactionType,
      amount: input.amount,
      transactionDate: input.transactionDate,
      merchantName,
      rawDescription: rawDesc || merchantName,
      notes: input.notes ?? null,
      status: input.status ?? 'posted',
      isRecurring: Boolean(input.isRecurring),
      aiSuggestedCategoryId,
      aiConfidence,
      categorizationSource,
    });
  },

  async update(
    transactionId: string,
    userId: string,
    patch: {
      categoryId?: number | null;
      merchantName?: string;
      amount?: number;
      transactionDate?: string;
      notes?: string | null;
      status?: 'pending' | 'posted' | 'void';
      isRecurring?: boolean;
    }
  ) {
    const existing = await transactionsRepository.findById(transactionId, userId);
    if (!existing) {
      throw Errors.notFound('Transaction not found');
    }

    let learnedFeedback: { learnedPattern: string; ruleId: number } | null = null;
    let categorizationSource: 'manual' | undefined;

    if (patch.categoryId !== undefined && patch.categoryId !== null && patch.categoryId !== existing.category_id) {
      categorizationSource = 'manual';
      const sourceText = existing.raw_description || existing.merchant_name;
      if (sourceText) {
        learnedFeedback = await aiCategorizerService.recordFeedback({
          userId,
          rawDescription: sourceText,
          correctedCategoryId: patch.categoryId,
        });
      }
    }

    const updated = await transactionsRepository.update(transactionId, userId, {
      ...patch,
      ...(categorizationSource ? { categorizationSource } : {}),
    });
    if (!updated) throw Errors.notFound('Transaction not found');

    return {
      transaction: updated,
      learnedFeedback,
    };
  },

  async importRaw(params: {
    userId: string;
    accountId: string;
    csvText?: string;
    rows?: Array<{
      transactionDate: string;
      rawDescription: string;
      amount: number;
      transactionType?: 'income' | 'expense';
    }>;
    dryRun?: boolean;
  }) {
    let parsedRows: Array<{
      transactionDate: string;
      rawDescription: string;
      amount: number;
      transactionType: 'income' | 'expense';
    }> = [];

    if (params.rows && params.rows.length > 0) {
      parsedRows = params.rows.map((r) => ({
        transactionDate: r.transactionDate,
        rawDescription: r.rawDescription,
        amount: Math.abs(Number(r.amount)),
        transactionType: r.transactionType ?? (Number(r.amount) < 0 ? 'expense' : 'expense'),
      }));
    } else if (params.csvText && params.csvText.trim().length > 0) {
      const records = parse(params.csvText.trim(), {
        columns: false,
        skip_empty_lines: true,
        trim: true,
      }) as string[][];

      const startIdx =
        records.length > 0 && /date/i.test(records[0][0] || '') && /desc|merchant|memo/i.test(records[0][1] || '')
          ? 1
          : 0;

      for (let i = startIdx; i < records.length; i++) {
        const cols = records[i];
        if (cols.length < 3) continue;
        const dateStr = cols[0];
        const desc = cols[1];
        const rawAmt = Number(String(cols[2]).replace(/[$,\s]/g, ''));
        if (!dateStr || !desc || !Number.isFinite(rawAmt) || rawAmt === 0) continue;
        const explicitType = cols[3]?.toLowerCase();
        const txType: 'income' | 'expense' =
          explicitType === 'income' || explicitType === 'credit'
            ? 'income'
            : explicitType === 'expense' || explicitType === 'debit'
              ? 'expense'
              : rawAmt > 0 && /payroll|direct dep|dividend|interest|refund|stripe payout/i.test(desc)
                ? 'income'
                : 'expense';

        parsedRows.push({
          transactionDate: dateStr.slice(0, 10),
          rawDescription: desc,
          amount: Math.abs(rawAmt),
          transactionType: txType,
        });
      }
    }

    if (parsedRows.length === 0) {
      throw Errors.badRequest('No valid transaction rows found in payload');
    }

    const previewItems = [];
    for (const row of parsedRows) {
      const ai = await aiCategorizerService.categorize({
        userId: params.userId,
        rawDescription: row.rawDescription,
        amount: row.amount,
        transactionType: row.transactionType,
      });

      previewItems.push({
        transactionDate: row.transactionDate,
        rawDescription: row.rawDescription,
        cleanedMerchant: ai.cleanedMerchant,
        amount: row.amount,
        transactionType: row.transactionType,
        suggestedCategoryId: ai.categoryId,
        suggestedCategoryName: ai.categoryName,
        confidence: ai.confidence,
        source: ai.source,
        reasoning: ai.reasoning,
      });
    }

    if (params.dryRun) {
      return {
        dryRun: true,
        count: previewItems.length,
        items: previewItems,
      };
    }

    const inserted = [];
    for (const item of previewItems) {
      const created = await transactionsRepository.createViaFunction({
        userId: params.userId,
        accountId: params.accountId,
        categoryId: item.suggestedCategoryId,
        transactionType: item.transactionType,
        amount: item.amount,
        transactionDate: item.transactionDate,
        merchantName: item.cleanedMerchant,
        rawDescription: item.rawDescription,
        status: 'posted',
        aiSuggestedCategoryId: item.suggestedCategoryId,
        aiConfidence: item.confidence,
        categorizationSource: item.source,
      });
      inserted.push(created);
    }

    return {
      dryRun: false,
      count: inserted.length,
      items: inserted,
    };
  },
};
