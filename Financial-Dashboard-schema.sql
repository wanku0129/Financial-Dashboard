-- 创建项目收入表
create table if not exists income_records (
  id TEXT primary key,
  date TEXT not null,
  name TEXT not null,
  amount DECIMAL(15, 2) not null,
  original_amount DECIMAL(15, 2),
  currency TEXT default 'RMB',
  user_id TEXT default 'default',
  created_at timestamp with time zone default NOW(),
  updated_at timestamp with time zone default NOW()
);

-- 创建花销规划表
create table if not exists expense_plans (
  id TEXT primary key,
  date TEXT not null,
  name TEXT not null,
  amount DECIMAL(15, 2) not null,
  original_amount DECIMAL(15, 2),
  currency TEXT default 'RMB',
  expected_date TEXT,
  completed BOOLEAN default false,
  completed_date TEXT,
  user_id TEXT default 'default',
  created_at timestamp with time zone default NOW(),
  updated_at timestamp with time zone default NOW()
);

-- 创建存款历史表
create table if not exists savings_history (
  id TEXT primary key,
  date timestamp with time zone not null,
  amount DECIMAL(15, 2) not null,
  change DECIMAL(15, 2),
  details JSONB,
  user_id TEXT default 'default',
  created_at timestamp with time zone default NOW()
);

-- 创建备忘录表
create table if not exists memos (
  id TEXT primary key,
  content TEXT not null,
  tags text[],
  created_at timestamp with time zone default NOW(),
  updated_at timestamp with time zone default NOW(),
  user_id TEXT default 'default'
);

-- 创建用户设置表(存储当前存款和背景)
create table if not exists user_settings (
  user_id TEXT primary key default 'default',
  savings DECIMAL(15, 2) default 0,
  background_image TEXT,
  has_custom_bg BOOLEAN default false,
  updated_at timestamp with time zone default NOW()
);

-- 创建索引以优化查询
create index IF not exists idx_income_date on income_records (date desc);

create index IF not exists idx_expense_date on expense_plans (date desc);

create index IF not exists idx_savings_date on savings_history (date desc);

create index IF not exists idx_memo_updated on memos (updated_at desc);

-- 启用行级安全策略(RLS)
alter table income_records ENABLE row LEVEL SECURITY;

alter table expense_plans ENABLE row LEVEL SECURITY;

alter table savings_history ENABLE row LEVEL SECURITY;

alter table memos ENABLE row LEVEL SECURITY;

alter table user_settings ENABLE row LEVEL SECURITY;

-- 允许匿名访问(生产环境建议使用认证)
create policy "Allow anonymous access to income_records" on income_records for all using (true);

create policy "Allow anonymous access to expense_plans" on expense_plans for all using (true);

create policy "Allow anonymous access to savings_history" on savings_history for all using (true);

create policy "Allow anonymous access to memos" on memos for all using (true);

create policy "Allow anonymous access to user_settings" on user_settings for all using (true);