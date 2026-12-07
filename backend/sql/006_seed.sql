-- FinTrack Reference Seed Data (Roles, Institutions, Account Types, System Categories, AI Rules)

-- 1. Roles
INSERT INTO roles (role_name, description, permissions) VALUES
  ('user', 'Standard portfolio & budget owner', '{"accounts":"own","transactions":"own","budgets":"own","goals":"own","ai":"own"}'::jsonb),
  ('analyst', 'Read-only financial & AI telemetry analyst', '{"accounts":"own","transactions":"own","budgets":"own","goals":"own","ai":"own","analytics":"read","db_overview":"read"}'::jsonb),
  ('admin', 'System administrator with RBAC & audit access', '{"accounts":"all","transactions":"all","budgets":"all","goals":"all","ai":"all","analytics":"read","db_overview":"read","users":"manage","audit_logs":"read"}'::jsonb)
ON CONFLICT (role_name) DO NOTHING;

-- 2. Institutions
INSERT INTO institutions (institution_name, institution_type, routing_code, country_code) VALUES
  ('Chase Bank', 'bank', '021000021', 'US'),
  ('Ally Bank', 'bank', '124003116', 'US'),
  ('Fidelity Investments', 'brokerage', '101205681', 'US'),
  ('American Express', 'card_issuer', 'AMEXUS33', 'US'),
  ('Marcus by Goldman Sachs', 'bank', '124085024', 'US'),
  ('Cash Wallet', 'digital_wallet', NULL, 'US')
ON CONFLICT (institution_name) DO NOTHING;

-- 3. Account Types
INSERT INTO account_types (type_code, display_name, is_liability) VALUES
  ('checking', 'Checking Account', FALSE),
  ('savings', 'High-Yield Savings', FALSE),
  ('credit_card', 'Credit Card', TRUE),
  ('investment', 'Investment / Brokerage', FALSE),
  ('cash', 'Cash & Wallet', FALSE)
ON CONFLICT (type_code) DO NOTHING;

-- 4. System Categories
INSERT INTO categories (user_id, category_name, category_type, icon, color_hex, is_system) VALUES
  (NULL, 'Salary & Payroll', 'income', 'briefcase', '#059669', TRUE),
  (NULL, 'Freelance & Consulting', 'income', 'laptop', '#10B981', TRUE),
  (NULL, 'Dividends & Interest', 'income', 'trending-up', '#14B8A6', TRUE),
  (NULL, 'Housing & Rent', 'expense', 'home', '#4F46E5', TRUE),
  (NULL, 'Groceries', 'expense', 'shopping-cart', '#16A34A', TRUE),
  (NULL, 'Dining & Coffee', 'expense', 'coffee', '#EA580C', TRUE),
  (NULL, 'Transportation & Fuel', 'expense', 'car', '#0284C7', TRUE),
  (NULL, 'Utilities & Internet', 'expense', 'zap', '#CA8A04', TRUE),
  (NULL, 'Subscriptions & Software', 'expense', 'repeat', '#7C3AED', TRUE),
  (NULL, 'Shopping & Retail', 'expense', 'shopping-bag', '#DB2777', TRUE),
  (NULL, 'Healthcare & Fitness', 'expense', 'heart-pulse', '#DC2626', TRUE),
  (NULL, 'Entertainment & Travel', 'expense', 'plane', '#2563EB', TRUE),
  (NULL, 'Miscellaneous', 'expense', 'tag', '#64748B', TRUE),
  (NULL, 'Account Transfer', 'transfer', 'arrow-left-right', '#475569', TRUE)
ON CONFLICT DO NOTHING;

-- 5. Default System AI Categorization Rules
INSERT INTO ai_categorization_rules (user_id, category_id, keyword_pattern, match_type, weight)
SELECT NULL, c.category_id, r.pattern, 'contains', r.w
FROM (VALUES
  ('Salary & Payroll', 'payroll', 2.40),
  ('Salary & Payroll', 'direct dep', 2.40),
  ('Salary & Payroll', 'gusto', 2.20),
  ('Salary & Payroll', 'adp ', 2.10),
  ('Freelance & Consulting', 'stripe payout', 2.20),
  ('Freelance & Consulting', 'upwork', 2.10),
  ('Freelance & Consulting', 'consulting', 1.90),
  ('Dividends & Interest', 'dividend', 2.30),
  ('Dividends & Interest', 'interest payment', 2.20),
  ('Dividends & Interest', 'fidelity div', 2.30),
  ('Housing & Rent', 'rent', 2.30),
  ('Housing & Rent', 'avalon', 2.20),
  ('Housing & Rent', 'mortgage', 2.30),
  ('Housing & Rent', 'property mgmt', 2.10),
  ('Groceries', 'wholefds', 2.40),
  ('Groceries', 'whole foods', 2.40),
  ('Groceries', 'trader joe', 2.40),
  ('Groceries', 'kroger', 2.20),
  ('Groceries', 'safeway', 2.20),
  ('Groceries', 'aldi', 2.20),
  ('Groceries', 'costco', 1.90),
  ('Dining & Coffee', 'starbucks', 2.40),
  ('Dining & Coffee', 'blue bottle', 2.30),
  ('Dining & Coffee', 'chipotle', 2.20),
  ('Dining & Coffee', 'sweetgreen', 2.20),
  ('Dining & Coffee', 'doordash', 2.10),
  ('Dining & Coffee', 'uber eats', 2.10),
  ('Dining & Coffee', 'cafe', 1.80),
  ('Dining & Coffee', 'bistro', 1.80),
  ('Transportation & Fuel', 'uber *trip', 2.30),
  ('Transportation & Fuel', 'uber trip', 2.30),
  ('Transportation & Fuel', 'lyft', 2.30),
  ('Transportation & Fuel', 'shell oil', 2.30),
  ('Transportation & Fuel', 'chevron', 2.30),
  ('Transportation & Fuel', 'exxon', 2.20),
  ('Transportation & Fuel', 'metro transit', 2.10),
  ('Utilities & Internet', 'comcast', 2.30),
  ('Utilities & Internet', 'xfinity', 2.30),
  ('Utilities & Internet', 'at&t', 2.10),
  ('Utilities & Internet', 'verizon', 2.10),
  ('Utilities & Internet', 'coned', 2.30),
  ('Utilities & Internet', 'electric', 2.00),
  ('Utilities & Internet', 'water utility', 2.10),
  ('Subscriptions & Software', 'netflix', 2.50),
  ('Subscriptions & Software', 'spotify', 2.50),
  ('Subscriptions & Software', 'apple.com/bill', 2.30),
  ('Subscriptions & Software', 'icloud', 2.30),
  ('Subscriptions & Software', 'openai', 2.40),
  ('Subscriptions & Software', 'adobe', 2.30),
  ('Subscriptions & Software', 'github', 2.30),
  ('Subscriptions & Software', 'aws', 2.10),
  ('Shopping & Retail', 'amzn', 2.20),
  ('Shopping & Retail', 'amazon', 2.20),
  ('Shopping & Retail', 'target', 2.10),
  ('Shopping & Retail', 'best buy', 2.20),
  ('Shopping & Retail', 'uniqlo', 2.10),
  ('Shopping & Retail', 'apple store', 2.10),
  ('Healthcare & Fitness', 'cvs', 2.30),
  ('Healthcare & Fitness', 'walgreens', 2.30),
  ('Healthcare & Fitness', 'equinox', 2.40),
  ('Healthcare & Fitness', 'planet fitness', 2.40),
  ('Healthcare & Fitness', 'pharmacy', 2.20),
  ('Healthcare & Fitness', 'dental', 2.20),
  ('Entertainment & Travel', 'delta air', 2.40),
  ('Entertainment & Travel', 'united air', 2.40),
  ('Entertainment & Travel', 'airbnb', 2.40),
  ('Entertainment & Travel', 'marriott', 2.30),
  ('Entertainment & Travel', 'amc theatre', 2.30),
  ('Entertainment & Travel', 'ticketmaster', 2.30)
) AS r(cat_name, pattern, w)
JOIN categories c ON c.category_name = r.cat_name AND c.is_system = TRUE
ON CONFLICT DO NOTHING;
