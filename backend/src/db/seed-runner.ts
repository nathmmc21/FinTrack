import bcrypt from 'bcryptjs';
import { db } from './database';
import { aiForecastService } from '../services/ai-forecast.service';

function dateOffset(monthsAgo: number, dayOfMonth: number): string {
  const now = new Date();
  const target = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsAgo, 1));
  const maxDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  const clampedDay = Math.min(dayOfMonth, maxDay);
  // If current month and day is in the future, clamp to today
  if (monthsAgo === 0 && clampedDay > now.getUTCDate()) {
    target.setUTCDate(now.getUTCDate());
  } else {
    target.setUTCDate(clampedDay);
  }
  return target.toISOString().slice(0, 10);
}

function monthStartOffset(monthsAgo: number): string {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsAgo, 1));
  return d.toISOString().slice(0, 10);
}

export async function seedDemoData(): Promise<void> {
  const existing = await db.query<{ user_id: string }>('SELECT user_id FROM users WHERE email = $1', ['alex@fintrack.app']);
  if (existing.rows.length > 0) {
    return;
  }

  console.log('[Seed] Creating FinTrack demo users, portfolio accounts, 6-month transactions, budgets, goals, and AI baseline...');

  const [roleRes, instRes, typeRes, catRes] = await Promise.all([
    db.query<{ role_id: number; role_name: string }>('SELECT role_id, role_name FROM roles'),
    db.query<{ institution_id: number; institution_name: string }>('SELECT institution_id, institution_name FROM institutions'),
    db.query<{ account_type_id: number; type_code: string }>('SELECT account_type_id, type_code FROM account_types'),
    db.query<{ category_id: number; category_name: string }>('SELECT category_id, category_name FROM categories WHERE is_system = TRUE'),
  ]);

  const roleMap = new Map(roleRes.rows.map((r) => [r.role_name, r.role_id]));
  const instMap = new Map(instRes.rows.map((i) => [i.institution_name, i.institution_id]));
  const typeMap = new Map(typeRes.rows.map((t) => [t.type_code, t.account_type_id]));
  const catMap = new Map(catRes.rows.map((c) => [c.category_name, c.category_id]));

  const [alexHash, analystHash, adminHash] = await Promise.all([
    bcrypt.hash('FinTrack!2026', 12),
    bcrypt.hash('Analyst!2026', 12),
    bcrypt.hash('Admin!2026', 12),
  ]);

  const alexRes = await db.query<{ user_id: string }>(
    `INSERT INTO users (role_id, email, password_hash, full_name, base_currency)
     VALUES ($1, 'alex@fintrack.app', $2, 'Alex Rivera', 'USD')
     RETURNING user_id`,
    [roleMap.get('user'), alexHash]
  );
  const alexId = alexRes.rows[0].user_id;

  const analystRes = await db.query<{ user_id: string }>(
    `INSERT INTO users (role_id, email, password_hash, full_name, base_currency)
     VALUES ($1, 'analyst@fintrack.app', $2, 'Jordan Lee', 'USD')
     RETURNING user_id`,
    [roleMap.get('analyst'), analystHash]
  );
  const analystId = analystRes.rows[0].user_id;

  const adminRes = await db.query<{ user_id: string }>(
    `INSERT INTO users (role_id, email, password_hash, full_name, base_currency)
     VALUES ($1, 'admin@fintrack.app', $2, 'Morgan Chen', 'USD')
     RETURNING user_id`,
    [roleMap.get('admin'), adminHash]
  );
  const adminId = adminRes.rows[0].user_id;

  // Give Analyst and Admin a starter account so their personal portfolio tab works cleanly
  await db.query(
    `INSERT INTO accounts (user_id, institution_id, account_type_id, account_name, account_mask, current_balance)
     VALUES
       ($1, $3, $5, 'Analyst Operating Checking', '3011', 6450.00),
       ($2, $4, $6, 'Admin Reserve Savings', '9088', 18200.00)`,
    [
      analystId,
      adminId,
      instMap.get('Chase Bank'),
      instMap.get('Ally Bank'),
      typeMap.get('checking'),
      typeMap.get('savings'),
    ]
  );

  // Create Alex's 4 Portfolio Accounts (triggers will adjust balances as transactions insert)
  const accCheckingRes = await db.query<{ account_id: string }>(
    `INSERT INTO accounts (user_id, institution_id, account_type_id, account_name, account_mask, current_balance)
     VALUES ($1, $2, $3, 'Chase Total Checking', '4821', 4200.00) RETURNING account_id`,
    [alexId, instMap.get('Chase Bank'), typeMap.get('checking')]
  );
  const accSavingsRes = await db.query<{ account_id: string }>(
    `INSERT INTO accounts (user_id, institution_id, account_type_id, account_name, account_mask, current_balance)
     VALUES ($1, $2, $3, 'Ally High-Yield Savings', '7109', 14800.00) RETURNING account_id`,
    [alexId, instMap.get('Ally Bank'), typeMap.get('savings')]
  );
  const accBrokerageRes = await db.query<{ account_id: string }>(
    `INSERT INTO accounts (user_id, institution_id, account_type_id, account_name, account_mask, current_balance)
     VALUES ($1, $2, $3, 'Fidelity Core Brokerage', '9340', 32500.00) RETURNING account_id`,
    [alexId, instMap.get('Fidelity Investments'), typeMap.get('investment')]
  );
  const accAmexRes = await db.query<{ account_id: string }>(
    `INSERT INTO accounts (user_id, institution_id, account_type_id, account_name, account_mask, current_balance, credit_limit)
     VALUES ($1, $2, $3, 'Amex Blue Cash Preferred', '1004', 420.00, 12000.00) RETURNING account_id`,
    [alexId, instMap.get('American Express'), typeMap.get('credit_card')]
  );

  const checkingId = accCheckingRes.rows[0].account_id;
  const savingsId = accSavingsRes.rows[0].account_id;
  const brokerageId = accBrokerageRes.rows[0].account_id;
  const amexId = accAmexRes.rows[0].account_id;

  // Insert 6 months of realistic transactions (monthsAgo: 5 down to 0)
  interface SeedTx {
    accountId: string;
    cat: string;
    type: 'income' | 'expense';
    amount: number;
    date: string;
    merchant: string;
    raw: string;
    recurring?: boolean;
    confidence?: number;
    source?: 'manual' | 'rule' | 'ai_model';
  }

  const txs: SeedTx[] = [];

  for (let m = 5; m >= 0; m--) {
    // Bi-weekly Salary + Dividends
    txs.push({
      accountId: checkingId,
      cat: 'Salary & Payroll',
      type: 'income',
      amount: 3450.0,
      date: dateOffset(m, 1),
      merchant: 'Gusto Payroll',
      raw: 'ACH CREDIT GUSTO PAYROLL DIRECT DEP',
      recurring: true,
      confidence: 0.98,
      source: 'rule',
    });
    if (m > 0 || new Date().getUTCDate() >= 15) {
      txs.push({
        accountId: checkingId,
        cat: 'Salary & Payroll',
        type: 'income',
        amount: 3450.0,
        date: dateOffset(m, 15),
        merchant: 'Gusto Payroll',
        raw: 'ACH CREDIT GUSTO PAYROLL DIRECT DEP',
        recurring: true,
        confidence: 0.98,
        source: 'rule',
      });
    }
    txs.push({
      accountId: brokerageId,
      cat: 'Dividends & Interest',
      type: 'income',
      amount: Number((118 + (5 - m) * 6.5).toFixed(2)),
      date: dateOffset(m, 20),
      merchant: 'Fidelity Dividend',
      raw: 'FIDELITY DIV REINVESTMENT VTI',
      recurring: true,
      confidence: 0.95,
      source: 'rule',
    });

    // Housing & Rent
    txs.push({
      accountId: checkingId,
      cat: 'Housing & Rent',
      type: 'expense',
      amount: 2150.0,
      date: dateOffset(m, 2),
      merchant: 'Avalon Bay Apartments',
      raw: 'ACH DEBIT AVALON PROPERTY MGMT RENT',
      recurring: true,
      confidence: 0.97,
      source: 'rule',
    });

    // Utilities & Internet
    txs.push({
      accountId: checkingId,
      cat: 'Utilities & Internet',
      type: 'expense',
      amount: Number((128 + (5 - m) * 3.2).toFixed(2)),
      date: dateOffset(m, 6),
      merchant: 'ConEd Electric',
      raw: 'ACH DEBIT CONED ELECTRIC BILLPAY',
      recurring: true,
      confidence: 0.94,
      source: 'rule',
    });
    txs.push({
      accountId: checkingId,
      cat: 'Utilities & Internet',
      type: 'expense',
      amount: 79.99,
      date: dateOffset(m, 9),
      merchant: 'Comcast Xfinity',
      raw: 'AUTOPAY COMCAST XFINITY INTERNET',
      recurring: true,
      confidence: 0.96,
      source: 'rule',
    });

    // Groceries (2-3 trips per month)
    txs.push({
      accountId: amexId,
      cat: 'Groceries',
      type: 'expense',
      amount: Number((164 + m * 4).toFixed(2)),
      date: dateOffset(m, 4),
      merchant: 'Whole Foods Market',
      raw: 'POS DEBIT WHOLEFDS MKT #10244',
      confidence: 0.96,
      source: 'rule',
    });
    txs.push({
      accountId: amexId,
      cat: 'Groceries',
      type: 'expense',
      amount: Number((138 + (5 - m) * 7).toFixed(2)),
      date: dateOffset(m, 14),
      merchant: "Trader Joe's",
      raw: "CHECKCARD TRADER JOE'S #104",
      confidence: 0.95,
      source: 'rule',
    });
    txs.push({
      accountId: amexId,
      cat: 'Groceries',
      type: 'expense',
      amount: Number((145 + (m % 2) * 22).toFixed(2)),
      date: dateOffset(m, 24),
      merchant: 'Whole Foods Market',
      raw: 'POS DEBIT WHOLE FOODS MKT #10244',
      confidence: 0.96,
      source: 'rule',
    });

    // Dining & Coffee (trending gently upward so AI flags increasing trend)
    const diningBoost = (5 - m) * 28;
    txs.push({
      accountId: amexId,
      cat: 'Dining & Coffee',
      type: 'expense',
      amount: Number((24.5 + diningBoost * 0.15).toFixed(2)),
      date: dateOffset(m, 5),
      merchant: 'Starbucks',
      raw: 'POS DEBIT STARBUCKS STORE #4421',
      confidence: 0.97,
      source: 'rule',
    });
    txs.push({
      accountId: amexId,
      cat: 'Dining & Coffee',
      type: 'expense',
      amount: Number((68.0 + diningBoost * 0.4).toFixed(2)),
      date: dateOffset(m, 12),
      merchant: 'Sweetgreen',
      raw: 'SQ *SWEETGREEN DOWNTOWN',
      confidence: 0.93,
      source: 'rule',
    });
    txs.push({
      accountId: amexId,
      cat: 'Dining & Coffee',
      type: 'expense',
      amount: Number((92.0 + diningBoost * 0.65).toFixed(2)),
      date: dateOffset(m, 19),
      merchant: 'DoorDash',
      raw: 'DOORDASH*BISTRO ORDER',
      confidence: 0.91,
      source: 'rule',
    });

    // Transportation & Fuel
    txs.push({
      accountId: amexId,
      cat: 'Transportation & Fuel',
      type: 'expense',
      amount: Number((54.2 + (m % 3) * 6).toFixed(2)),
      date: dateOffset(m, 8),
      merchant: 'Shell Oil',
      raw: 'SHELL OIL 574420192',
      confidence: 0.95,
      source: 'rule',
    });
    txs.push({
      accountId: amexId,
      cat: 'Transportation & Fuel',
      type: 'expense',
      amount: Number((41.5 + (5 - m) * 3.5).toFixed(2)),
      date: dateOffset(m, 18),
      merchant: 'Uber',
      raw: 'UBER *TRIP HELP.UBER.COM',
      confidence: 0.95,
      source: 'rule',
    });

    // Subscriptions & Software (consistent recurring charges)
    txs.push({
      accountId: amexId,
      cat: 'Subscriptions & Software',
      type: 'expense',
      amount: 15.99,
      date: dateOffset(m, 7),
      merchant: 'Netflix',
      raw: 'ACH DEBIT NETFLIX.COM',
      recurring: true,
      confidence: 0.99,
      source: 'rule',
    });
    txs.push({
      accountId: amexId,
      cat: 'Subscriptions & Software',
      type: 'expense',
      amount: 11.99,
      date: dateOffset(m, 11),
      merchant: 'Spotify',
      raw: 'SPOTIFY USA P32819',
      recurring: true,
      confidence: 0.99,
      source: 'rule',
    });
    txs.push({
      accountId: amexId,
      cat: 'Subscriptions & Software',
      type: 'expense',
      amount: 20.0,
      date: dateOffset(m, 16),
      merchant: 'OpenAI',
      raw: 'OPENAI *CHATGPT SUBSCR',
      recurring: true,
      confidence: 0.97,
      source: 'rule',
    });

    // Healthcare & Fitness
    txs.push({
      accountId: amexId,
      cat: 'Healthcare & Fitness',
      type: 'expense',
      amount: 49.0,
      date: dateOffset(m, 3),
      merchant: 'Planet Fitness',
      raw: 'PLANET FITNESS CLUB FEES',
      recurring: true,
      confidence: 0.97,
      source: 'rule',
    });

    // Shopping & Retail (normal baseline ~120/mo, with an intentional anomaly spike in current month m=0!)
    txs.push({
      accountId: amexId,
      cat: 'Shopping & Retail',
      type: 'expense',
      amount: m === 0 ? 589.0 : Number((95 + (m % 3) * 18).toFixed(2)),
      date: dateOffset(m, 13),
      merchant: m === 0 ? 'Apple Store' : 'Amazon',
      raw: m === 0 ? 'APPLE STORE #R214 ELECTRONICS' : 'AMZN MKTP US*2K91A',
      confidence: 0.94,
      source: 'rule',
    });

    // Entertainment & Travel (occasional)
    if (m === 4 || m === 1 || m === 0) {
      txs.push({
        accountId: amexId,
        cat: 'Entertainment & Travel',
        type: 'expense',
        amount: m === 1 ? 342.0 : m === 4 ? 265.0 : 84.5,
        date: dateOffset(m, 21),
        merchant: m === 0 ? 'AMC Theatres' : 'Delta Air Lines',
        raw: m === 0 ? 'AMC THEATRE TICKETS' : 'DELTA AIR LINES 0062341',
        confidence: 0.94,
        source: 'rule',
      });
    }
  }

  for (const tx of txs) {
    const catId = catMap.get(tx.cat) ?? null;
    await db.query(
      `SELECT fn_record_transaction(
         $1::uuid, $2::uuid, $3::int, $4::varchar, $5::numeric, $6::date,
         $7::varchar, $8::text, NULL, 'posted', $9::boolean, $10::int, $11::numeric, $12::varchar
       )`,
      [
        alexId,
        tx.accountId,
        catId,
        tx.type,
        tx.amount,
        tx.date,
        tx.merchant,
        tx.raw,
        Boolean(tx.recurring),
        catId,
        tx.confidence ?? 0.92,
        tx.source ?? 'rule',
      ]
    );
  }

  // Monthly Budgets for Current Month
  const curMonth = monthStartOffset(0);
  const budgetSeeds: [string, number, number][] = [
    ['Housing & Rent', 2200, 90],
    ['Groceries', 500, 80],
    ['Dining & Coffee', 280, 80],
    ['Transportation & Fuel', 180, 80],
    ['Utilities & Internet', 250, 85],
    ['Subscriptions & Software', 80, 85],
    ['Shopping & Retail', 300, 75],
  ];

  for (const [catName, limit, threshold] of budgetSeeds) {
    const catId = catMap.get(catName);
    if (!catId) continue;
    await db.query(
      `INSERT INTO budgets (user_id, category_id, period_month, limit_amount, alert_threshold_pct)
       VALUES ($1, $2, $3::date, $4, $5)
       ON CONFLICT DO NOTHING`,
      [alexId, catId, curMonth, limit, threshold]
    );
  }

  // Financial Goals
  const goalSeeds = [
    {
      name: '6-Month Emergency Reserve',
      cat: 'emergency_fund',
      target: 20000,
      current: 14800,
      monthsAhead: 8,
      priority: 1,
      linked: savingsId,
    },
    {
      name: 'Japan Autumn Travel Fund',
      cat: 'travel',
      target: 4500,
      current: 2850,
      monthsAhead: 5,
      priority: 2,
      linked: savingsId,
    },
    {
      name: 'Home Down Payment Portfolio',
      cat: 'home',
      target: 60000,
      current: 32500,
      monthsAhead: 24,
      priority: 1,
      linked: brokerageId,
    },
    {
      name: 'Amex Zero-Balance Paydown',
      cat: 'debt_payoff',
      target: 1500,
      current: 1200,
      monthsAhead: 2,
      priority: 3,
      linked: checkingId,
    },
  ];

  for (const g of goalSeeds) {
    const targetDate = new Date();
    targetDate.setUTCMonth(targetDate.getUTCMonth() + g.monthsAhead);
    const goalRes = await db.query<{ goal_id: string }>(
      `INSERT INTO financial_goals (user_id, linked_account_id, goal_name, goal_category, target_amount, current_amount, target_date, priority)
       VALUES ($1, $2, $3, $4, $5, $6, $7::date, $8)
       RETURNING goal_id`,
      [alexId, g.linked, g.name, g.cat, g.target, g.current, targetDate.toISOString().slice(0, 10), g.priority]
    );

    await db.query(
      `INSERT INTO goal_contributions (goal_id, source_account_id, amount, contribution_date, note)
       VALUES ($1, $2, $3, $4::date, 'Initial seeded allocation')`,
      [goalRes.rows[0].goal_id, checkingId, Math.round(g.current * 0.15), dateOffset(1, 10)]
    );
  }

  // Generate AI forecasts & insights immediately for Alex
  await aiForecastService.runForecastAndInsights(alexId);
  console.log('[Seed] Demo portfolio and AI baseline ready.');
}
