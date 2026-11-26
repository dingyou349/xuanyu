-- Up Migration
-- B8-2 首批：AI 作业表（B8-4 的持久化基础，先于路由落地，避免后续迁移回头改基线）。
--
-- 真值来源：backend/src/main/java/com/horosa/mobile/AiJob.java（AiJob :7-29 / AiAdmission :31-36）。
-- 注意：设计稿 §4.2 设想的 ai_jobs 列（kind/request_json/result_json/attempts 等）与**实际实体**不同；
-- 以实体为准（实体已在生产跑着 Hibernate，回滚 Spring 时列必须对得上），差异记在
-- docs/architecture/2026-10-23-b8-2-schema.md 的类型映射一节。
--
-- 口径同上一个迁移：varchar(n) 保持宽度、Instant → timestamptz(6)、不加 DEFAULT、不建外键。
-- parent_id 与 spec 里的 REFERENCES ai_jobs(id) 不同：按 §4.7 不新增外键，父子关系由应用层保证。

CREATE TABLE ai_jobs (
  id varchar(255) NOT NULL PRIMARY KEY,
  created_at timestamptz(6),
  user_id varchar(255),
  status varchar(255),
  source_ids_json varchar(500),
  summaries_json varchar(200000),
  question varchar(4000),
  template varchar(255),
  parent_id varchar(255),
  parent_question varchar(4000),
  parent_output varchar(16000),
  provider_label varchar(255),
  model varchar(255),
  prompt_version varchar(255),
  output varchar(32000),
  error_code varchar(255),
  started_at timestamptz(6),
  finished_at timestamptz(6),
  version bigint NOT NULL
);

CREATE TABLE ai_admissions (
  id varchar(255) NOT NULL PRIMARY KEY,
  created_at timestamptz(6),
  user_id varchar(255)
);

-- 实体自带的索引（AiJob.java:8-10 / :33 的 @Index，columnList 用属性名书写，Hibernate 会按命名策略转成列名）
CREATE INDEX ai_owner_created ON ai_jobs (user_id, created_at);
CREATE INDEX ai_owner_status ON ai_jobs (user_id, status);
CREATE INDEX ai_admission_owner_time ON ai_admissions (user_id, created_at);

-- spec §4.7 要求的作业扫描索引：worker 取队首任务（AiService.java:114-126 begin() 按 status 过滤）
CREATE INDEX ai_jobs_status_created_idx ON ai_jobs (status, created_at);

-- Down Migration
DROP TABLE IF EXISTS ai_admissions;
DROP TABLE IF EXISTS ai_jobs;
