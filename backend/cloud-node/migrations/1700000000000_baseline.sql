-- Up Migration
-- B8-2 首批基线：Spring BFF 现有 7 张表的 Postgres 等价 DDL（schema-only，不含数据）。
--
-- 真值来源（不要凭设计稿猜测）：
--   backend/src/main/java/com/horosa/mobile/Entities.java（@Entity/@Table/@Column 注解即列定义）
--   Hibernate 6 依据这些注解生成的 H2 DDL 是"事实标准"，本文件只做等价翻译，不重新设计宽度。
--
-- 口径（docs/superpowers/specs/2026-10-22-b8-rust-node-backend-design.md §4）：
--   · varchar(n) 宽度原样保留（H2 与 Postgres 的 varchar 语义一致，回滚 Spring 时不会因长度不匹配报错）
--   · timestamp(6) → timestamptz(6)：Spring 输出 Instant 带微秒，读侧由 pg 类型解析器保字符串（§4.3 第 2 条）
--   · settings_json / params_json / result_json 用 Postgres json（不是 jsonb）：json 保存输入文本原样，
--     空格、键序、1.0 尾零都不丢；jsonb 会规范化数字与键序，直接破坏 wire format 零变更（§4.3 第 3 条）
--   · 不新增外键：双跑期 Spring 与 Node 的删除顺序不可控，只依赖唯一索引 + 应用层校验（§4.7）
--   · 不加任何 DEFAULT：Hibernate 生成的 DDL 没有 DEFAULT，运行时默认值由应用层给出，
--     加 DEFAULT 会让 "迁移库" 与 "Hibernate 库" 产生行为差异
--
-- 基线检测（§4.5）：生产库可能早已被 ddl-auto=update 建过表。执行本文件前先查
--   SELECT to_regclass('public.accounts');
--   存在且没有 schema_migrations 记录 → 只写入 "baseline applied" 元数据，不执行本文件 DDL。

CREATE TABLE accounts (
  id varchar(255) NOT NULL PRIMARY KEY,
  created_at timestamptz(6),
  email varchar(255) NOT NULL UNIQUE,
  password_hash varchar(255),
  display_name varchar(255),
  role varchar(255),
  status varchar(255)
);

CREATE TABLE sessions (
  id varchar(255) NOT NULL PRIMARY KEY,
  created_at timestamptz(6),
  user_id varchar(255),
  access_hash varchar(255) UNIQUE,
  refresh_hash varchar(255) UNIQUE,
  access_expires timestamptz(6),
  refresh_expires timestamptz(6),
  revoked boolean NOT NULL
);

CREATE TABLE saved_charts (
  id varchar(255) NOT NULL PRIMARY KEY,
  created_at timestamptz(6),
  user_id varchar(255),
  name varchar(255),
  kind varchar(255),
  calculation_format varchar(255),
  core_version varchar(255),
  calculated_at timestamptz(6),
  calculated_at_text varchar(40),
  record_type varchar(255),
  notes varchar(40000),
  settings_json json,
  client_save_id varchar(36),
  payload_hash varchar(64),
  revision bigint,
  updated_at timestamptz(6),
  params_json json,
  result_json json,
  CONSTRAINT saved_chart_user_operation UNIQUE (user_id, client_save_id)
);

CREATE TABLE products (
  id varchar(255) NOT NULL PRIMARY KEY,
  created_at timestamptz(6),
  name varchar(255),
  description varchar(2000),
  amount_fen integer NOT NULL,
  duration_days integer NOT NULL,
  enabled boolean NOT NULL
);

CREATE TABLE purchase_orders (
  id varchar(255) NOT NULL PRIMARY KEY,
  created_at timestamptz(6),
  user_id varchar(255),
  product_id varchar(255),
  product_name varchar(255),
  amount_fen integer NOT NULL,
  duration_days integer NOT NULL,
  status varchar(255),
  provider varchar(255),
  transaction_id varchar(255),
  refund_requested boolean NOT NULL,
  version bigint NOT NULL,
  CONSTRAINT purchase_order_provider_transaction UNIQUE (provider, transaction_id)
);

CREATE TABLE entitlements (
  id varchar(255) NOT NULL PRIMARY KEY,
  created_at timestamptz(6),
  order_id varchar(255) UNIQUE,
  user_id varchar(255),
  product_id varchar(255),
  starts_at timestamptz(6),
  expires_at timestamptz(6),
  revoked boolean NOT NULL
);

CREATE TABLE audits (
  id varchar(255) NOT NULL PRIMARY KEY,
  created_at timestamptz(6),
  actor varchar(255),
  action varchar(255),
  target varchar(255)
);

-- 查询路径索引（spec §4.7 列出的现有查询；不要提前加"未来可能用到"的索引）
-- sessions 鉴权是"查表而非验签"：每个请求按 access_hash 查一次（AccountService.java:123-130），
-- 但 refresh/logout 按 user_id 全量吊销时用到下面的索引。
CREATE INDEX sessions_user_id_idx ON sessions (user_id);
CREATE INDEX saved_charts_owner_updated_idx ON saved_charts (user_id, updated_at DESC);
CREATE INDEX purchase_orders_owner_created_idx ON purchase_orders (user_id, created_at DESC);
CREATE INDEX purchase_orders_status_idx ON purchase_orders (status);
CREATE INDEX entitlements_user_id_idx ON entitlements (user_id);

-- Down Migration
DROP TABLE IF EXISTS audits;
DROP TABLE IF EXISTS entitlements;
DROP TABLE IF EXISTS purchase_orders;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS saved_charts;
DROP TABLE IF EXISTS sessions;
DROP TABLE IF EXISTS accounts;
