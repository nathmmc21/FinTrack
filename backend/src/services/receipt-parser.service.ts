import { aiCategorizerService, cleanMerchantName } from './ai-categorizer.service';

export interface ReceiptLineItem {
  name: string;
  price: number;
}

export interface ParsedReceiptResult {
  merchantName: string;
  amount: number | null;
  transactionDate: string;
  lineItems: ReceiptLineItem[];
  categoryId: number;
  categoryName: string;
  confidence: number;
  source: string;
  reasoning: string;
  matchedSignals: string[];
}

const NOISE_HEADER_REGEX =
  /^(welcome|receipt|store\s*#|tel|phone|fax|www\.|http|order\s*#|chk\s*#|check\s*#|server:|cashier:|register|terminal|date:|time:|\d{3}[-.\s]\d{3}[-.\s]\d{4}|\d+\s+[a-z]+\s+(st|ave|rd|blvd|dr|ln|way))/i;

const SUMMARY_LINE_REGEX =
  /\b(sub\s*-?total|subtotal|tax|vat|gst|hst|total|amount\s+due|balance\s+due|change|cash\s+tender|visa|mastercard|amex|discover|debit|credit|tip|gratuity|discount|savings)\b/i;

const MONTH_MAP: Record<string, string> = {
  jan: '01', january: '01',
  feb: '02', february: '02',
  mar: '03', march: '03',
  apr: '04', april: '04',
  may: '05',
  jun: '06', june: '06',
  jul: '07', july: '07',
  aug: '08', august: '08',
  sep: '09', sept: '09', september: '09',
  oct: '10', october: '10',
  nov: '11', november: '11',
  dec: '12', december: '12',
};

function parseAmountToken(raw: string): number | null {
  const cleaned = raw.replace(/^[Ss$]\s*/, '').replace(/,/g, '').trim();
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0 || num > 1000000) return null;
  return Number(num.toFixed(2));
}

function extractDate(lines: string[]): string {
  const joined = lines.join('\n');

  // 1. YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = joined.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    if (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
  }

  // 2. MM/DD/YYYY or MM-DD-YYYY or MM/DD/YY
  const usMatch = joined.match(/\b(\d{1,2})[-/](\d{1,2})[-/]((?:20)?\d{2})\b/);
  if (usMatch) {
    const [, m, d, yRaw] = usMatch;
    const year = yRaw.length === 2 ? `20${yRaw}` : yRaw;
    if (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      return `${year}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
  }

  // 3. Mon DD, YYYY
  const wordMatch = joined.match(
    /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2}),?\s+(20\d{2})\b/i
  );
  if (wordMatch) {
    const month = MONTH_MAP[wordMatch[1].toLowerCase()];
    const day = wordMatch[2].padStart(2, '0');
    if (month) return `${wordMatch[3]}-${month}-${day}`;
  }

  return new Date().toISOString().slice(0, 10);
}

function extractTotalAmount(lines: string[]): number | null {
  const priorityRules: RegExp[] = [
    /\bgrand\s+total\b/i,
    /\b(total\s+due|amount\s+due|balance\s+due|total\s+charged)\b/i,
    /\btotal\b/i,
    /\b(sale|visa|mastercard|amex|debit\s+card|credit\s+card|card\s+tender)\b/i,
  ];

  // Scan bottom-up for explicit total lines (skipping "subtotal")
  for (const regex of priorityRules) {
    for (let i = lines.length - 1; i >= 0; i--) {
      const line = lines[i];
      if (/sub\s*-?total/i.test(line)) continue;
      if (!regex.test(line)) continue;
      const matches = line.match(/[Ss$]?\s*\d{1,3}(?:,\d{3})*\.\d{2}\b/g);
      if (matches && matches.length > 0) {
        const val = parseAmountToken(matches[matches.length - 1]);
        if (val !== null) return val;
      }
    }
  }

  // Fallback: largest plausible dollar amount across receipt lines
  const allAmounts: number[] = [];
  for (const line of lines) {
    const matches = line.match(/[Ss$]?\s*\d{1,3}(?:,\d{3})*\.\d{2}\b/g);
    if (!matches) continue;
    for (const m of matches) {
      const val = parseAmountToken(m);
      if (val !== null) allAmounts.push(val);
    }
  }

  if (allAmounts.length === 0) return null;
  return Math.max(...allAmounts);
}

function extractMerchant(lines: string[]): string {
  for (const line of lines.slice(0, 6)) {
    const stripped = line.replace(/[^a-zA-Z0-9\s&'.-]/g, ' ').replace(/\s{2,}/g, ' ').trim();
    if (stripped.length < 3) continue;
    if (/^\d+$/.test(stripped)) continue;
    if (NOISE_HEADER_REGEX.test(stripped)) continue;
    if (/\d+\.\d{2}$/.test(stripped)) continue;
    return cleanMerchantName(stripped);
  }
  return 'Scanned Receipt';
}

function extractLineItems(lines: string[]): ReceiptLineItem[] {
  const items: ReceiptLineItem[] = [];
  for (const line of lines) {
    if (SUMMARY_LINE_REGEX.test(line)) continue;
    const match = line.match(/^(.{2,48}?)\s+[Ss$]?\s*(\d{1,3}(?:,\d{3})*\.\d{2})\s*[A-Z]?$/);
    if (!match) continue;
    const name = match[1].replace(/^\d+\s*[xX@]\s*/, '').trim();
    const price = parseAmountToken(match[2]);
    if (name.length >= 2 && price !== null && !/^\d+$/.test(name)) {
      items.push({ name, price });
    }
  }
  return items.slice(0, 15);
}

export const receiptParserService = {
  async parseReceiptText(userId: string, rawText: string): Promise<ParsedReceiptResult> {
    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.replace(/[|]+/g, ' ').replace(/\s{2,}/g, ' ').trim())
      .filter((l) => l.length > 0);

    const merchantName = extractMerchant(lines);
    const amount = extractTotalAmount(lines);
    const transactionDate = extractDate(lines);
    const lineItems = extractLineItems(lines);

    const signalText = `${merchantName} ${lineItems.map((i) => i.name).join(' ')} ${lines.slice(0, 8).join(' ')}`;
    const ai = await aiCategorizerService.categorize({
      userId,
      rawDescription: signalText,
      amount: amount ?? undefined,
      transactionType: 'expense',
    });

    return {
      merchantName,
      amount,
      transactionDate,
      lineItems,
      categoryId: ai.categoryId,
      categoryName: ai.categoryName,
      confidence: ai.confidence,
      source: ai.source,
      reasoning: ai.reasoning,
      matchedSignals: ai.matchedSignals,
    };
  },
};
