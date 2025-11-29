-- =====================================================
-- FINSIGHT DATABASE SCHEMA
-- =====================================================

CREATE DATABASE `finsight` 
DEFAULT CHARACTER SET utf8mb4 
COLLATE utf8mb4_0900_ai_ci;

USE finsight;

-- Set timezone to Philippine Time
SET GLOBAL time_zone = '+08:00';
SET time_zone = '+08:00';

-- =====================================================
-- 1. USERS TABLE (Base table - no dependencies)
-- =====================================================
CREATE TABLE users (
    user_id INT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(100) NOT NULL,
    email_add VARCHAR(150) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    verified BOOLEAN DEFAULT FALSE,
    user_description TEXT,
    budgeting_challenges TEXT,
    spending_priority VARCHAR(100),
    confidence_level TINYINT CHECK (confidence_level BETWEEN 1 AND 10),
    is_active BOOLEAN DEFAULT TRUE,
    last_login DATETIME,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_email (email_add)
) ENGINE=InnoDB;

-- =====================================================
-- 2. OTP TABLE (Depends on: users)
-- =====================================================
CREATE TABLE otps (
    otp_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    otp_code VARCHAR(255) NOT NULL,
    type ENUM('signup','reset','2fa') NOT NULL,
    expires_at DATETIME NOT NULL,
    used BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    INDEX idx_user_otp (user_id, type, used, expires_at)
) ENGINE=InnoDB;

-- =====================================================
-- 3. WALLETS TABLE (Depends on: users)
-- =====================================================
CREATE TABLE wallets (
    wallet_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    wallet_name VARCHAR(100) NOT NULL,
    wallet_type ENUM('Cash','Bank','E-Wallet','Savings','Other') NOT NULL,
    wallet_created DATE DEFAULT (CURRENT_DATE),
    wallet_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    INDEX idx_user_wallets (user_id)
) ENGINE=InnoDB;

-- =====================================================
-- 4. CREDIT CARDS TABLE (Depends on: users)
-- =====================================================
CREATE TABLE credit_card (
    credit_card_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    card_provider VARCHAR(100) NOT NULL,
    card_alias VARCHAR(100),
    billing_day INT NOT NULL CHECK (billing_day BETWEEN 1 AND 31),
    due_day INT NOT NULL CHECK (due_day BETWEEN 1 AND 31),
    credit_limit DECIMAL(10,2) NOT NULL DEFAULT 0,
    current_balance DECIMAL(10,2) DEFAULT 0,
    available_credit DECIMAL(10,2) GENERATED ALWAYS AS (credit_limit - current_balance) STORED,
    interest_rate DECIMAL(5,2) DEFAULT 0,
    minimum_payment DECIMAL(10,2) DEFAULT 0,
    card_last_four VARCHAR(4),
    card_color VARCHAR(7) DEFAULT '#4A90E2',
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    INDEX idx_cc_user (user_id)
) ENGINE=InnoDB;

-- =====================================================
-- 5. CATEGORIES TABLE (Depends on: users)
-- =====================================================
CREATE TABLE categories (
    category_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT,
    category_name VARCHAR(100) NOT NULL,
    category_type ENUM('Need', 'Want', 'Savings') NULL,
    transaction_type ENUM('Expense', 'Income') NOT NULL DEFAULT 'Expense',
    is_default BOOLEAN DEFAULT FALSE,
    category_created DATE DEFAULT (CURRENT_DATE),
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    INDEX idx_user_categories (user_id, transaction_type)
) ENGINE=InnoDB;

-- Insert default categories
INSERT INTO categories (user_id, category_name, category_type, transaction_type, is_default) VALUES
-- Expense - Needs
(NULL, 'Food', 'Need', 'Expense', TRUE),
(NULL, 'Transportation', 'Need', 'Expense', TRUE),
(NULL, 'Groceries', 'Need', 'Expense', TRUE),
(NULL, 'Housing', 'Need', 'Expense', TRUE),
(NULL, 'Bills', 'Need', 'Expense', TRUE),
(NULL, 'Rent', 'Need', 'Expense', TRUE),
(NULL, 'Insurance', 'Need', 'Expense', TRUE),
(NULL, 'Health', 'Need', 'Expense', TRUE),
(NULL, 'Miscellaneous', 'Need', 'Expense', TRUE),
-- Expense - Wants
(NULL, 'Shopping', 'Want', 'Expense', TRUE),
(NULL, 'Travel', 'Want', 'Expense', TRUE),
(NULL, 'Subscriptions', 'Want', 'Expense', TRUE),
-- Expense - Savings
(NULL, 'Savings', 'Savings', 'Expense', TRUE),
(NULL, 'Emergency Fund', 'Savings', 'Expense', TRUE),
-- Income
(NULL, 'Salary', NULL, 'Income', TRUE),
(NULL, 'Bonus', NULL, 'Income', TRUE),
(NULL, 'Freelance', NULL, 'Income', TRUE),
(NULL, 'Investment Returns', NULL, 'Income', TRUE);

-- =====================================================
-- 6. INCOME TABLE (Depends on: users, wallets, categories)
-- =====================================================
CREATE TABLE income (
    income_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    wallet_id INT NOT NULL,
    category_id INT,
    amount DECIMAL(12,2) NOT NULL,
    notes TEXT,
    income_date DATE NOT NULL,
    income_created TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    income_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (wallet_id) REFERENCES wallets(wallet_id) ON DELETE CASCADE,
    FOREIGN KEY (category_id) REFERENCES categories(category_id) ON DELETE SET NULL,
    INDEX idx_user_income (user_id),
    INDEX idx_wallet_income (wallet_id),
    INDEX idx_income_date (income_date)
) ENGINE=InnoDB;

-- =====================================================
-- 7. EXPENSES TABLE (Depends on: users, wallets, credit_card, categories)
-- =====================================================
CREATE TABLE expenses (
    expense_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    wallet_id INT NULL,
    credit_card_id INT NULL,
    category_id INT,
    amount_spent DECIMAL(12,2) NOT NULL,
    notes TEXT,
    expense_date DATE NOT NULL,
    is_recurring BOOLEAN DEFAULT FALSE,
    recurring_frequency ENUM('Weekly', 'Monthly', 'Yearly') NULL,
    expense_created TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (wallet_id) REFERENCES wallets(wallet_id) ON DELETE CASCADE,
    FOREIGN KEY (credit_card_id) REFERENCES credit_card(credit_card_id) ON DELETE CASCADE,
    FOREIGN KEY (category_id) REFERENCES categories(category_id) ON DELETE SET NULL,
    INDEX idx_user_expenses (user_id),
    INDEX idx_wallet_expenses (wallet_id),
    INDEX idx_creditcard_expenses (credit_card_id),
    INDEX idx_expense_date (expense_date),
    CHECK (wallet_id IS NOT NULL OR credit_card_id IS NOT NULL)
) ENGINE=InnoDB;

-- =====================================================
-- 8. TRANSACTIONS TABLE (Unified transaction log)
-- Depends on: users, wallets, credit_card, categories
-- =====================================================
CREATE TABLE transactions (
    transaction_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    wallet_id INT NULL,
    credit_card_id INT NULL,
    category_id INT,
    transaction_type ENUM('Income', 'Expense') NOT NULL,
    amount DECIMAL(12,2) NOT NULL,
    notes TEXT,
    transaction_date DATE NOT NULL,
    is_recurring BOOLEAN DEFAULT FALSE,
    recurring_frequency ENUM('Weekly', 'Monthly', 'Yearly') NULL,
    source_table ENUM('income', 'expenses') NOT NULL,
    source_id INT NOT NULL,
    transaction_created TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    transaction_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (wallet_id) REFERENCES wallets(wallet_id) ON DELETE CASCADE,
    FOREIGN KEY (credit_card_id) REFERENCES credit_card(credit_card_id) ON DELETE CASCADE,
    FOREIGN KEY (category_id) REFERENCES categories(category_id) ON DELETE SET NULL,
    INDEX idx_user_transactions (user_id),
    INDEX idx_wallet_transactions (wallet_id),
    INDEX idx_transaction_type (transaction_type),
    INDEX idx_transaction_date (transaction_date),
    INDEX idx_source (source_table, source_id)
) ENGINE=InnoDB;

-- =====================================================
-- 9. CREDIT CARD TRANSACTIONS TABLE
-- Depends on: credit_card, users, categories
-- =====================================================
CREATE TABLE credit_card_transactions (
    cc_transaction_id INT PRIMARY KEY AUTO_INCREMENT,
    credit_card_id INT NOT NULL,
    user_id INT NOT NULL,
    category_id INT,
    amount DECIMAL(10,2) NOT NULL,
    transaction_type ENUM('Purchase', 'Payment', 'Fee', 'Interest', 'Refund') DEFAULT 'Purchase',
    merchant_name VARCHAR(255),
    notes TEXT,
    transaction_date DATE NOT NULL,
    billing_cycle VARCHAR(7),
    is_recurring BOOLEAN DEFAULT FALSE,
    recurring_frequency ENUM('Daily', 'Weekly', 'Monthly', 'Yearly'),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (credit_card_id) REFERENCES credit_card(credit_card_id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (category_id) REFERENCES categories(category_id) ON DELETE SET NULL,
    INDEX idx_cc_trans_card (credit_card_id),
    INDEX idx_cc_trans_date (transaction_date),
    INDEX idx_cc_trans_cycle (billing_cycle)
) ENGINE=InnoDB;

-- =====================================================
-- 10. CREDIT CARD PAYMENTS TABLE
-- Depends on: credit_card, wallets, users
-- =====================================================
CREATE TABLE credit_card_payments (
    payment_id INT PRIMARY KEY AUTO_INCREMENT,
    credit_card_id INT NOT NULL,
    wallet_id INT NOT NULL,
    user_id INT NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    payment_date DATE NOT NULL,
    notes TEXT,
    is_recurring BOOLEAN DEFAULT FALSE,
    recurring_frequency ENUM('Weekly', 'Bi-Weekly', 'Monthly'),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (credit_card_id) REFERENCES credit_card(credit_card_id) ON DELETE CASCADE,
    FOREIGN KEY (wallet_id) REFERENCES wallets(wallet_id) ON DELETE RESTRICT,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    INDEX idx_cc_payments_card (credit_card_id)
) ENGINE=InnoDB;

-- =====================================================
-- 11. BUDGETS TABLE (Depends on: users, wallets)
-- =====================================================
CREATE TABLE budgets (
    budget_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    wallet_id INT NULL,
    budget_name VARCHAR(100) NOT NULL,
    total_income DECIMAL(12,2) NOT NULL,
    budget_rule ENUM('50-30-20', '70-20-10', 'Custom Percentage', 'Custom') NOT NULL DEFAULT 'Custom',
    budget_period ENUM('Monthly', 'Weekly', 'Yearly') NOT NULL DEFAULT 'Monthly',
    start_date DATE NULL,
    end_date DATE NULL,
    budget_created TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    budget_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (wallet_id) REFERENCES wallets(wallet_id) ON DELETE CASCADE,
    INDEX idx_user_budgets (user_id),
    INDEX idx_wallet_budgets (wallet_id),
    INDEX idx_budget_dates (start_date, end_date)
) ENGINE=InnoDB;

-- =====================================================
-- 12. BUDGET ALLOCATIONS TABLE
-- Depends on: budgets, categories, wallets
-- =====================================================
CREATE TABLE budget_allocations (
    allocation_id INT AUTO_INCREMENT PRIMARY KEY,
    budget_id INT NOT NULL,
    category_id INT NOT NULL,
    wallet_id INT NULL,
    allocated_amount DECIMAL(12,2) NOT NULL,
    category_type ENUM('Need', 'Want', 'Savings') NOT NULL,
    allocation_created TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    allocation_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (budget_id) REFERENCES budgets(budget_id) ON DELETE CASCADE,
    FOREIGN KEY (category_id) REFERENCES categories(category_id) ON DELETE CASCADE,
    FOREIGN KEY (wallet_id) REFERENCES wallets(wallet_id) ON DELETE CASCADE,
    INDEX idx_budget_allocations (budget_id),
    INDEX idx_category_allocations (category_id),
    INDEX idx_wallet_allocations (wallet_id)
) ENGINE=InnoDB;

-- =====================================================
-- 13. SAVINGS JARS TABLE (Depends on: users)
-- =====================================================
CREATE TABLE savings_jars (
    savings_jar_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    jar_name VARCHAR(100) NOT NULL,
    deposit_amount DECIMAL(12,2) DEFAULT 0,
    target_amount DECIMAL(12,2) NOT NULL,
    current_amount DECIMAL(12,2) DEFAULT 0,
    start_date DATE NOT NULL,
    end_date DATE,
    savings_jar_created TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    savings_jar_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    INDEX idx_user_savings (user_id)
) ENGINE=InnoDB;

-- =====================================================
-- 14. AI CHAT TABLE (Depends on: users)
-- =====================================================
CREATE TABLE ai_chat (
    chat_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    message_text TEXT NOT NULL,
    response_text TEXT,
    messenger_type ENUM('web','mobile','bot') NOT NULL,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    reference_id VARCHAR(100),
    context_data JSON,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    INDEX idx_user_chat (user_id, timestamp)
) ENGINE=InnoDB;

-- =====================================================
-- 15. SAVINGS JAR TABLE (Depends on: users)
-- =====================================================

-- Savings Challenges Table
CREATE TABLE savings_challenges (
  challenge_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  challenge_name VARCHAR(255) NOT NULL,
  target_amount DECIMAL(15, 2) NOT NULL,
  daily_amount DECIMAL(15, 2) NOT NULL,
  duration_days INT NOT NULL,
  start_date DATE NOT NULL,
  current_amount DECIMAL(15, 2) DEFAULT 0,
  days_completed INT DEFAULT 0,
  status ENUM('Active', 'Completed', 'Paused', 'Ended') DEFAULT 'Active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  INDEX idx_user_status (user_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Savings Deposits Table
CREATE TABLE savings_deposits (
  deposit_id INT AUTO_INCREMENT PRIMARY KEY,
  challenge_id INT NOT NULL,
  user_id INT NOT NULL,
  amount DECIMAL(15, 2) NOT NULL,
  day_number INT NOT NULL,
  notes TEXT,
  deposit_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  edited BOOLEAN DEFAULT FALSE,
  FOREIGN KEY (challenge_id) REFERENCES savings_challenges(challenge_id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  UNIQUE KEY unique_challenge_day (challenge_id, day_number),
  INDEX idx_challenge (challenge_id),
  INDEX idx_edited (edited)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE savings_deposits 
ADD COLUMN edited BOOLEAN DEFAULT FALSE 
AFTER deposit_date;

-- =====================================================
-- NOTIFICATIONS
-- =====================================================

CREATE TABLE notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    title VARCHAR(255),
    message TEXT,
    level ENUM('soft', 'mild', 'heavy'),
    start_date DATETIME,
    totalSpent DECIMAL(10,2),
    totalBudget DECIMAL(10,2),
    is_read TINYINT(1) DEFAULT 0,
    budget_id INT NULL,
    FOREIGN KEY (budget_id) REFERENCES budgets(budget_id) ON DELETE CASCADE
);
USE finsight;
ALTER TABLE users
ADD COLUMN expo_push_token VARCHAR(255) DEFAULT NULL;

ALTER TABLE notifications
ADD COLUMN card_id INT NULL,
ADD COLUMN card_alias VARCHAR(255) NULL,
ADD COLUMN totalLimit DECIMAL(10,2) NULL;

-- UPDATE USERS TABLE
ALTER TABLE users
DROP COLUMN last_login;

-- ===============
-- UPDATE FOR OTP (for account deletion process)
-- ===============
ALTER TABLE otps
DROP FOREIGN KEY otps_ibfk_1;

-- THEN,
ALTER TABLE otps
ADD CONSTRAINT otps_ibfk_1
FOREIGN KEY (user_id) REFERENCES users(user_id)
ON DELETE CASCADE;

-- UPDATE CC PAYMENTS TABLE
ALTER TABLE credit_card_payments
DROP FOREIGN KEY credit_card_payments_ibfk_2;

ALTER TABLE credit_card_payments
ADD FOREIGN KEY (wallet_id) REFERENCES wallets(wallet_id) ON DELETE CASCADE;

-- =====================================================
-- END
-- =====================================================