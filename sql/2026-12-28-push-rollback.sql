-- 되돌리기: 2026-12-28 예스코어 푸시 알림 1단계
select cron.unschedule('board_push_morning') where exists (select 1 from cron.job where jobname = 'board_push_morning');
drop trigger if exists trg_board_push_post on public.ai_board_posts;
drop trigger if exists trg_board_push_resv on public.board_reservations;
drop trigger if exists trg_board_push_issue on public.issues;
drop function if exists public.board_push_on_post();
drop function if exists public.board_push_on_resv();
drop function if exists public.board_push_on_issue();
drop function if exists public.board_push_enqueue(text,text,text,text,text,text);
drop function if exists public.board_push_kick(boolean);
drop table if exists public.board_push_queue;
drop table if exists public.board_push_subs;
drop function if exists public.board_push_keys(text, text);
delete from vault.secrets where name in ('board_push_kick_key', 'board_push_vapid_private', 'board_push_vapid_public');
-- pg_net은 남겨 둬도 된다(다른 데 안 씀). 끄려면: drop extension if exists pg_net;
-- 함수 지우기: Supabase 대시보드 Edge Functions > board-push > Delete (또는 supabase functions delete board-push)
