import { db } from '../db/database';
import { env } from '../config/env';

export interface CategorizationResult {
  categoryId: number;
  categoryName: string;
  categoryType: 'income' | 'expense' | 'transfer';
  confidence: number;
  cleanedMerchant: string;
  source: 'rule' | 'ai_model' | 'llm';
  reasoning: string;
  matchedSignals: string[];
}

interface RuleRow {
  rule_id: number;
  user_id: string | null;
  category_id: number;
  category_name: string;
  category_type: 'income' | 'expense' | 'transfer';
  keyword_pattern: string;
  match_type: 'contains' | 'regex' | 'exact';
  weight: string;
  hit_count: number;
}

interface HistTxRow {
  category_id: number;
  category_name: string;
  category_type: 'income' | 'expense' | 'transfer';
  merchant_name: string;
  raw_description: string | null;
}

const STOP_WORDS = new Set([
  'pos', 'debit', 'credit', 'card', 'checkcard', 'purchase', 'ach', 'payment', 'sq', 'tst',
  'paypal', 'www', 'com', 'net', 'inc', 'llc', 'corp', 'usa', 'us', 'the', 'and', 'for', 'store',
  'online', 'recurring', 'autopay', 'web', 'auth', 'pending', 'tx', 'ca', 'ny', 'wa', 'fl',
]);

export function cleanMerchantName(raw: string): string {
  let cleaned = raw
    .replace(/\b(POS\s*DEBIT|CHECKCARD|PURCHASE|ACH\s*DEBIT|ACH\s*CREDIT|DEBIT\s*CARD|DIRECT\s*DEP(?:OSIT)?|AUTOPAY|RECURRING)\b/gi, ' ')
    .replace(/\b(SQ\s*\*|TST\s*\*|SP\s*\*|PP\s*\*)\s*/gi, '')
    .replace(/\*[A-Z0-9]{4,}/gi, ' ')
    .replace(/#\d{2,}/g, ' ')
    .replace(/\b\d{4,}\b/g, ' ')
    .replace(/\b[A-Z]{2}\s+\d{5}(?:-\d{4})?\b/g, ' ')
    .replace(/\.com\/bill/gi, '')
    .replace(/[_|/\\]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (!cleaned) cleaned = raw.trim().slice(0, 60);

  // Title case cleanly while keeping short acronyms
  return cleaned
    .split(' ')
    .filter(Boolean)
    .slice(0, 5)
    .map((word) => {
      if (word.length <= 3 && word === word.toUpperCase()) return word;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

async function tryGeminiCategorize(
  rawDescription: string,
  amount: number | undefined,
  transactionType: string,
  categories: { category_id: number; category_name: string; category_type: string }[]
): Promise<{ categoryName: string; confidence: number; reasoning: string } | null> {
  if (!env.GEMINI_API_KEY) return null;
  try {
    const filtered = categories.filter((c) => c.category_type === transactionType);
    const listStr = filtered.map((c) => c.category_name).join(', ');
    const prompt = `Classify this raw bank transaction into exactly one category from [${listStr}]. Return strict JSON: {"categoryName":"...","confidence":0.85,"reasoning":"..."}.\nTransaction: "${rawDescription}", amount: ${amount ?? 'unknown'}, type: ${transactionType}`;

    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
        }),
      }
    );
    if (!resp.ok) return null;
    const json: any = await resp.json();
    const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return null;
    const parsed = JSON.parse(text);
    if (parsed?.categoryName) {
      return {
        categoryName: String(parsed.categoryName),
        confidence: Math.min(Math.max(Number(parsed.confidence || 0.85), 0.5), 0.99),
        reasoning: String(parsed.reasoning || 'Classified via Gemini LLM'),
      };
    }
  } catch {
    return null;
  }
  return null;
}

export const aiCategorizerService = {
  async categorize(params: {
    userId: string;
    rawDescription: string;
    amount?: number;
    transactionType?: 'income' | 'expense' | 'transfer_in' | 'transfer_out';
  }): Promise<CategorizationResult> {
    const txType =
      params.transactionType === 'income'
        ? 'income'
        : params.transactionType === 'transfer_in' || params.transactionType === 'transfer_out'
          ? 'transfer'
          : 'expense';

    const rawLower = params.rawDescription.toLowerCase();
    const cleanedMerchant = cleanMerchantName(params.rawDescription);

    const [categoriesRes, rulesRes, histRes] = await Promise.all([
      db.query<{ category_id: number; category_name: string; category_type: 'income' | 'expense' | 'transfer' }>(
        `SELECT category_id, category_name, category_type
         FROM categories
         WHERE is_system = TRUE OR user_id = $1`,
        [params.userId]
      ),
      db.query<RuleRow>(
        `SELECT r.rule_id, r.user_id, r.category_id, c.category_name, c.category_type,
                r.keyword_pattern, r.match_type, r.weight, r.hit_count
         FROM ai_categorization_rules r
         JOIN categories c ON c.category_id = r.category_id
         WHERE r.is_active = TRUE
           AND (r.user_id IS NULL OR r.user_id = $1)
           AND c.category_type = $2`,
        [params.userId, txType]
      ),
      db.query<HistTxRow>(
        `SELECT t.category_id, c.category_name, c.category_type, t.merchant_name, t.raw_description
         FROM transactions t
         JOIN categories c ON c.category_id = t.category_id
         WHERE t.user_id = $1 AND t.category_id IS NOT NULL AND c.category_type = $2
         ORDER BY t.transaction_date DESC
         LIMIT 400`,
        [params.userId, txType]
      ),
    ]);

    const categories = categoriesRes.rows.filter((c) => c.category_type === txType);
    const fallbackCat =
      categories.find((c) => c.category_name === 'Miscellaneous') ||
      categories[0] || {
        category_id: 1,
        category_name: 'Miscellaneous',
        category_type: txType,
      };

    // 1. Score DB Categorization Rules (user-specific rules get 1.35x boost)
    const ruleScores = new Map<number, { score: number; signals: string[]; cat: { category_id: number; category_name: string; category_type: 'income' | 'expense' | 'transfer' }; matchedRuleIds: number[] }>();

    for (const rule of rulesRes.rows) {
      const pattern = rule.keyword_pattern.toLowerCase();
      let matched = false;
      if (rule.match_type === 'exact') {
        matched = rawLower.trim() === pattern || cleanedMerchant.toLowerCase() === pattern;
      } else if (rule.match_type === 'regex') {
        try {
          matched = new RegExp(rule.keyword_pattern, 'i').test(params.rawDescription);
        } catch {
          matched = false;
        }
      } else {
        matched = rawLower.includes(pattern);
      }

      if (matched) {
        const userBoost = rule.user_id ? 1.35 : 1.0;
        const pts = Number(rule.weight) * userBoost + Math.min(rule.hit_count * 0.02, 0.3);
        const cur = ruleScores.get(rule.category_id) || {
          score: 0,
          signals: [],
          cat: { category_id: rule.category_id, category_name: rule.category_name, category_type: rule.category_type },
          matchedRuleIds: [],
        };
        cur.score += pts;
        cur.signals.push(`rule:"${rule.keyword_pattern}"`);
        cur.matchedRuleIds.push(rule.rule_id);
        ruleScores.set(rule.category_id, cur);
      }
    }

    // 2. Train Laplace-smoothed Multinomial Naive Bayes over user's historical transactions
    const tokens = tokenize(params.rawDescription + ' ' + cleanedMerchant);
    const catDocCounts = new Map<number, number>();
    const catTokenCounts = new Map<number, Map<string, number>>();
    const catTotalTokens = new Map<number, number>();
    const vocab = new Set<string>();

    for (const row of histRes.rows) {
      catDocCounts.set(row.category_id, (catDocCounts.get(row.category_id) || 0) + 1);
      const rowTokens = tokenize(`${row.merchant_name} ${row.raw_description || ''}`);
      let map = catTokenCounts.get(row.category_id);
      if (!map) {
        map = new Map<string, number>();
        catTokenCounts.set(row.category_id, map);
      }
      for (const tok of rowTokens) {
        vocab.add(tok);
        map.set(tok, (map.get(tok) || 0) + 1);
        catTotalTokens.set(row.category_id, (catTotalTokens.get(row.category_id) || 0) + 1);
      }
    }

    const totalDocs = histRes.rows.length;
    const vocabSize = Math.max(vocab.size, 1);
    const nbScores = new Map<number, number>();

    if (totalDocs >= 5 && tokens.length > 0) {
      const logProbs: { catId: number; logP: number }[] = [];
      for (const cat of categories) {
        const docsInCat = catDocCounts.get(cat.category_id) || 0;
        if (docsInCat === 0) continue;
        let logP = Math.log((docsInCat + 0.5) / (totalDocs + categories.length * 0.5));
        const tokMap = catTokenCounts.get(cat.category_id)!;
        const denom = (catTotalTokens.get(cat.category_id) || 0) + vocabSize;
        for (const tok of tokens) {
          const count = tokMap.get(tok) || 0;
          logP += Math.log((count + 1) / denom);
        }
        logProbs.push({ catId: cat.category_id, logP });
      }
      if (logProbs.length > 0) {
        const maxLog = Math.max(...logProbs.map((x) => x.logP));
        const exps = logProbs.map((x) => ({ catId: x.catId, val: Math.exp(x.logP - maxLog) }));
        const sumExp = exps.reduce((acc, x) => acc + x.val, 0);
        for (const e of exps) {
          nbScores.set(e.catId, e.val / (sumExp || 1));
        }
      }
    }

    // 3. Blend rule score + Naive Bayes posterior
    let bestCat = fallbackCat;
    let bestCombined = 0;
    let bestSource: 'rule' | 'ai_model' | 'llm' = 'ai_model';
    let bestSignals: string[] = [];

    for (const cat of categories) {
      const r = ruleScores.get(cat.category_id);
      const nbProb = nbScores.get(cat.category_id) || 0;
      const ruleNormalized = r ? Math.min(r.score / 2.6, 1) : 0;
      const combined = r ? Math.max(ruleNormalized * 0.78 + nbProb * 0.22, ruleNormalized * 0.92) : nbProb * 0.88;

      if (combined > bestCombined) {
        bestCombined = combined;
        bestCat = cat;
        bestSource = r ? 'rule' : 'ai_model';
        bestSignals = [...(r?.signals || [])];
        if (nbProb > 0.25) {
          bestSignals.push(`bayes_p=${(nbProb * 100).toFixed(0)}%`);
        }
      }
    }

    // 4. Optional Gemini LLM fallback for low-confidence ambiguous transactions
    if (bestCombined < 0.62 && env.GEMINI_API_KEY) {
      const llm = await tryGeminiCategorize(params.rawDescription, params.amount, txType, categories);
      if (llm) {
        const matchedCat = categories.find((c) => c.category_name.toLowerCase() === llm.categoryName.toLowerCase());
        if (matchedCat) {
          return {
            categoryId: matchedCat.category_id,
            categoryName: matchedCat.category_name,
            categoryType: matchedCat.category_type,
            confidence: Number(llm.confidence.toFixed(4)),
            cleanedMerchant,
            source: 'llm',
            reasoning: llm.reasoning,
            matchedSignals: ['gemini-2.0-flash'],
          };
        }
      }
    }

    // Increment hit_count on matched rules in the background (best-effort)
    const winningRuleEntry = ruleScores.get(bestCat.category_id);
    if (winningRuleEntry && winningRuleEntry.matchedRuleIds.length > 0) {
      db.query('UPDATE ai_categorization_rules SET hit_count = hit_count + 1 WHERE rule_id = ANY($1::int[])', [
        winningRuleEntry.matchedRuleIds,
      ]).catch(() => {});
    }

    const confidence =
      bestCombined > 0 ? Number(Math.min(Math.max(bestCombined, 0.35), 0.99).toFixed(4)) : 0.35;

    return {
      categoryId: bestCat.category_id,
      categoryName: bestCat.category_name,
      categoryType: bestCat.category_type,
      confidence,
      cleanedMerchant,
      source: bestSource,
      reasoning:
        bestSignals.length > 0
          ? `Matched ${bestSignals.join(', ')} for merchant "${cleanedMerchant}".`
          : `Low-signal transaction defaulted to ${bestCat.category_name}. You can reclassify to teach the AI.`,
      matchedSignals: bestSignals,
    };
  },

  async recordFeedback(params: {
    userId: string;
    rawDescription: string;
    correctedCategoryId: number;
  }): Promise<{ learnedPattern: string; ruleId: number }> {
    const cleaned = cleanMerchantName(params.rawDescription).toLowerCase();
    const pattern = cleaned.split(/\s+/).slice(0, 2).join(' ').slice(0, 80) || params.rawDescription.toLowerCase().slice(0, 40);

    const existing = await db.query<{ rule_id: number }>(
      `SELECT rule_id FROM ai_categorization_rules
       WHERE user_id = $1 AND LOWER(keyword_pattern) = LOWER($2)
       LIMIT 1`,
      [params.userId, pattern]
    );

    if (existing.rows.length > 0) {
      await db.query(
        `UPDATE ai_categorization_rules
         SET category_id = $2, weight = LEAST(weight + 0.50, 5.00), hit_count = hit_count + 1, is_active = TRUE
         WHERE rule_id = $1`,
        [existing.rows[0].rule_id, params.correctedCategoryId]
      );
      return { learnedPattern: pattern, ruleId: existing.rows[0].rule_id };
    }

    const inserted = await db.query<{ rule_id: number }>(
      `INSERT INTO ai_categorization_rules (user_id, category_id, keyword_pattern, match_type, weight, hit_count)
       VALUES ($1, $2, $3, 'contains', 2.60, 1)
       RETURNING rule_id`,
      [params.userId, params.correctedCategoryId, pattern]
    );
    return { learnedPattern: pattern, ruleId: inserted.rows[0].rule_id };
  },
};
