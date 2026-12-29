-- 2026-12-29 월간 순이익 목표 (종훈: PC와 폰에서 같이 보이게)
-- 월별 목표 금액 하나만 담는다. 기존 월간 자료 표·계산식·매장 테이블은 건드리지 않는다.
begin;
create table public.monthly_goals (
  month text primary key check (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  amount bigint not null check (amount between 1 and 999999999999),
  updated_at timestamptz not null default now()
);
alter table public.monthly_goals enable row level security;
revoke all on public.monthly_goals from public, anon, authenticated;
grant select, insert, update, delete on public.monthly_goals to authenticated;
create policy monthly_goals_member on public.monthly_goals for all to authenticated
  using ((select public.ai_board_is_member()))
  with check ((select public.ai_board_is_member()));
commit;

-- 되돌리기 (화면을 먼저 되돌린 뒤 실행. 저장한 목표가 지워진다)
-- drop table public.monthly_goals;
