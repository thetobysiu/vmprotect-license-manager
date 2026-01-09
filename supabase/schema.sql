-- VMProtect License Management System - Database Schema
-- ======================================================
-- Simple username/password auth (NOT Supabase Auth)
-- Run this in Supabase SQL Editor
--
-- SECURITY NOTES:
-- - RLS enabled on all tables with service_role-only access
-- - Anonymous and authenticated roles have NO access
-- - All database operations go through API routes with session checks
-- - Default admin password is 'admin' - CHANGE IMMEDIATELY after setup!
--
-- PRODUCTION RECOMMENDATIONS:
-- - Consider upgrading password hashing from SHA-256 to bcrypt
-- - Add rate limiting at the application layer
-- - Enable Supabase's built-in rate limiting for additional protection

-- 1. DROP EVERYTHING FIRST
DROP TABLE IF EXISTS approval_requests CASCADE;
DROP TABLE IF EXISTS credit_transactions CASCADE;
DROP TABLE IF EXISTS licenses CASCADE;
DROP TABLE IF EXISTS seller_products CASCADE;
DROP TABLE IF EXISTS users CASCADE;
DROP TABLE IF EXISTS products CASCADE;
DROP TABLE IF EXISTS settings CASCADE;
DROP TYPE IF EXISTS user_role CASCADE;
DROP TYPE IF EXISTS transaction_type CASCADE;
DROP TYPE IF EXISTS request_type CASCADE;
DROP TYPE IF EXISTS request_status CASCADE;

-- 2. CREATE ENUMS
CREATE TYPE user_role AS ENUM ('admin', 'seller');
CREATE TYPE transaction_type AS ENUM ('add', 'deduct');
CREATE TYPE request_type AS ENUM ('refund', 'change_hwid');
CREATE TYPE request_status AS ENUM ('pending', 'approved', 'rejected');

-- 3. CREATE TABLES

-- Settings table (global settings like language)
CREATE TABLE settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    key TEXT UNIQUE NOT NULL,
    value TEXT NOT NULL
);

-- Products table (RSA configurations)
CREATE TABLE products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    product_code TEXT NOT NULL,
    algorithm TEXT DEFAULT 'RSA',
    bits INTEGER DEFAULT 1024,
    public_exp TEXT NOT NULL,
    private_exp TEXT NOT NULL,
    modulus TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Users table (simple username/password, NO Supabase Auth)
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role user_role DEFAULT 'seller',
    name TEXT,
    credit_balance NUMERIC(10,2) DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Seller-Product assignments (many-to-many)
CREATE TABLE seller_products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(seller_id, product_id)
);

-- Licenses table
CREATE TABLE licenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    license_key TEXT UNIQUE NOT NULL,
    seller_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id),
    customer_name TEXT,
    hwid TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    expiry_date DATE,
    duration_months NUMERIC(10,2) DEFAULT 1,
    credits_used NUMERIC(10,2) DEFAULT 1,
    is_active BOOLEAN DEFAULT TRUE,
    refunded BOOLEAN DEFAULT FALSE,
    hwid_change_count INTEGER DEFAULT 0,
    last_hwid_change_at TIMESTAMPTZ
);

-- Credit transactions table (after licenses so we can reference it)
CREATE TABLE credit_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    amount NUMERIC(10,2) NOT NULL,
    transaction_type transaction_type NOT NULL,
    reason TEXT,
    admin_id UUID REFERENCES users(id),
    license_id UUID REFERENCES licenses(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Approval requests table
CREATE TABLE approval_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    license_id UUID NOT NULL REFERENCES licenses(id) ON DELETE CASCADE,
    seller_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    request_type request_type NOT NULL,
    reason TEXT NOT NULL,
    original_hwid TEXT,
    original_license_key TEXT,
    new_hwid TEXT,
    status request_status DEFAULT 'pending',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    resolved_at TIMESTAMPTZ,
    resolved_by UUID REFERENCES users(id)
);

-- 4. CREATE INDEXES
CREATE INDEX idx_licenses_seller ON licenses(seller_id);
CREATE INDEX idx_licenses_product ON licenses(product_id);
CREATE INDEX idx_licenses_expiry ON licenses(expiry_date);
CREATE INDEX idx_transactions_seller ON credit_transactions(seller_id);
CREATE INDEX idx_requests_seller ON approval_requests(seller_id);
CREATE INDEX idx_requests_status ON approval_requests(status);

-- 5. ENABLE RLS with service_role bypass (blocks anon/public access)
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE seller_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE credit_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE licenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE approval_requests ENABLE ROW LEVEL SECURITY;

-- 6. Create policies: ONLY service_role can access (blocks anon key)
CREATE POLICY "Service role full access" ON settings FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service role full access" ON users FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service role full access" ON products FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service role full access" ON seller_products FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service role full access" ON credit_transactions FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service role full access" ON licenses FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service role full access" ON approval_requests FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 7. GRANT SERVICE ROLE ACCESS
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- Revoke public/anon access
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated;

-- 8. CREATE ADMIN USER (username: admin, password: admin)
-- Password hash is SHA-256 of 'admin'
INSERT INTO users (username, password_hash, role, name, credit_balance)
VALUES (
    'admin',
    '8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918',
    'admin',
    'Administrator',
    999999
);

-- 9. INSERT DEFAULT SETTINGS
INSERT INTO settings (key, value) VALUES ('language', 'en');

-- Done! Admin account created with username: admin, password: admin
