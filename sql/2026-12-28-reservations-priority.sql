-- 2026-12-28 고객예약 중요도 (종훈: '다시 보기' 대신 중요도 높은 순 보기)
-- board_reservations에 priority 칸 추가: 1=1순위, 2=2순위, NULL=일반. 기존 행 값은 안 바뀜(모두 NULL로 시작).
alter table public.board_reservations add column if not exists priority smallint;
alter table public.board_reservations drop constraint if exists board_reservations_priority_check;
alter table public.board_reservations add constraint board_reservations_priority_check check (priority is null or priority in (1,2));

-- 처음 채우기 (노션 고객장부 관리 우선순위 + 고객예약 글·메모의 순위 언급, 진행 중 3건)
-- update public.board_reservations set priority=1 where post_id=434;
-- update public.board_reservations set priority=2 where post_id in (437,439);

-- 되돌리기 (화면은 priority가 없으면 '일반'으로 보여서 칸만 지워도 깨지지 않음)
-- alter table public.board_reservations drop constraint if exists board_reservations_priority_check;
-- alter table public.board_reservations drop column if exists priority;
