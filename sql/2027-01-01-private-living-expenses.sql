-- 2027-01-01 월간 '관리' 탭 — 생활비 (비공개) 카드 · 종훈 계정 전용 테이블/RLS
-- 값(개인 금융 수치·메모)은 이 파일에 없다. 원천 시트 적재는 Management API 로만 하고,
-- 화면 읽기·쓰기는 본인 계정 로그인 + 아래 RLS 로만 허용한다.
-- 공용 게시판 테이블(ai_board_*)·월간 계산 함수(monthly_view_calc 등)·공용 API 는 건드리지 않는다.
begin;

create table if not exists public.private_living_expenses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  month text not null check (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  item_type text not null check (item_type in ('생활비', '추가생활비', '출금')),
  amount bigint not null check (amount >= 0 and amount <= 999999999999),
  memo text not null default '',
  source_sheet text,
  seed_key text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.private_living_expenses is '종훈 개인 생활비·추가생활비·출금 (본인 계정 전용 · 비공개)';

create index if not exists private_living_expenses_owner_month_idx
  on public.private_living_expenses (owner_id, month desc, created_at desc);

alter table public.private_living_expenses enable row level security;
revoke all on table public.private_living_expenses from public, anon, authenticated;
grant select, insert, update, delete on table public.private_living_expenses to authenticated;

drop policy if exists private_living_expenses_owner_all on public.private_living_expenses;
create policy private_living_expenses_owner_all on public.private_living_expenses
  for all to authenticated
  using ((select auth.uid()) = '0f482f90-64ad-4091-9a04-4c8978f974c3'::uuid)
  with check ((select auth.uid()) = '0f482f90-64ad-4091-9a04-4c8978f974c3'::uuid);

create or replace function public.private_living_expenses_touch()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists private_living_expenses_touch_trg on public.private_living_expenses;
create trigger private_living_expenses_touch_trg
  before update on public.private_living_expenses
  for each row execute function public.private_living_expenses_touch();

notify pgrst, 'reload schema';
commit;

-- 되돌리기 (화면을 먼저 되돌린 뒤 실행. 적재·수정한 생활비 값이 함께 지워진다)
-- drop table public.private_living_expenses;
-- drop function public.private_living_expenses_touch();
