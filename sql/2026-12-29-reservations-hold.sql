-- 2026-12-29 고객예약 '보류' 탭 (종훈: "고객예약에 개통완료 옆에 보류 만들어줘")
-- board_reservations.stage 허용값에 '진행보류' 하나만 추가한다. 기존 행은 바꾸지 않는다.
-- 기존 '보류'는 화면에서 상담중(3일), '장기보류'는 조건대기로 쓰고 있어서 새 값이 필요하다.
begin;
alter table public.board_reservations drop constraint board_reservations_stage_check;
alter table public.board_reservations add constraint board_reservations_stage_check
  check (stage in ('상담중','견적안내','재연락','방문확정','입고대기','판매완료','보류','종료','장기보류','진행보류'));
commit;

-- 되돌리기 (화면을 먼저 되돌린 뒤 실행. 보류 고객은 조건대기로 옮겨진다)
-- begin;
-- update public.board_reservations set stage='장기보류', revision=gen_random_uuid() where stage='진행보류';
-- alter table public.board_reservations drop constraint board_reservations_stage_check;
-- alter table public.board_reservations add constraint board_reservations_stage_check
--   check (stage in ('상담중','견적안내','재연락','방문확정','입고대기','판매완료','보류','종료','장기보류'));
-- commit;
