-- 2026-12-28 예스코어 푸시 알림 1단계 (#583 938, 종훈 "푸시 1단계 ㄱㄱ")
-- 알릴 것: ① 결정필요가 된 글 ② 담당이 종훈이 된 글(같은 글이면 1번만) ③ 오늘 방문 예약 변경
-- 밤 23~9시(KST)는 보내지 않고 대기 → 아침 9시 1분에 모아서 보냄. 알림 문구에 고객 이름·번호 없음.
-- 비밀값(호출 키·VAPID 개인키)은 Vault에만 있다. 호출 키는 여기서 DB가 직접 만들고, VAPID 키는 함수가 처음 불릴 때 만든다. 되돌리기: 2026-12-28-push-rollback.sql
create extension if not exists pg_net;

create table if not exists public.board_push_subs (
  id bigserial primary key,
  user_id uuid not null default auth.uid(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  device text default '',
  created_at timestamptz not null default now(),
  last_ok_at timestamptz,
  last_status int,
  fail_count int not null default 0
);
alter table public.board_push_subs enable row level security;
drop policy if exists push_subs_own on public.board_push_subs;
create policy push_subs_own on public.board_push_subs for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create table if not exists public.board_push_queue (
  id bigserial primary key,
  topic text not null,            -- decision | owner | visit
  ref_table text not null,        -- post | resv | issue
  ref_id text not null,
  title text not null,
  body text not null default '',
  url text not null default '#/',
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  result text
);
alter table public.board_push_queue enable row level security;  -- 정책 없음: 화면에서 못 읽음, 함수(service role)만
create unique index if not exists board_push_queue_pending on public.board_push_queue (ref_table, ref_id) where sent_at is null;

-- 호출 키: DB 안에서 무작위로 만든다(아무도 값을 볼 필요 없음)
do $$ begin
  if not exists (select 1 from vault.secrets where name = 'board_push_kick_key') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'board_push_kick_key', '예스코어 푸시 함수 호출 키');
  end if;
end $$;

-- 함수(board-push, service role)만 부르는 키 읽기. VAPID 키가 없으면 함수가 보낸 새 키를 넣고, 있으면 있는 걸 돌려준다.
create or replace function public.board_push_keys(p_pub text, p_priv text)
returns table(pub text, priv text, kick text) language plpgsql security definer set search_path = public, pg_catalog as $$
begin
  if not exists (select 1 from vault.secrets where name = 'board_push_vapid_private') then
    begin
      perform vault.create_secret(p_priv, 'board_push_vapid_private', '예스코어 푸시 VAPID 개인키');
      perform vault.create_secret(p_pub, 'board_push_vapid_public', '예스코어 푸시 VAPID 공개키');
    exception when unique_violation then null;
    end;
  end if;
  return query select
    (select decrypted_secret from vault.decrypted_secrets where name = 'board_push_vapid_public'),
    (select decrypted_secret from vault.decrypted_secrets where name = 'board_push_vapid_private'),
    (select decrypted_secret from vault.decrypted_secrets where name = 'board_push_kick_key');
end $$;
revoke all on function public.board_push_keys(text, text) from public, anon, authenticated;
grant execute on function public.board_push_keys(text, text) to service_role;

-- 함수 깨우기: 낮(9~22시 KST)에만. 밤에는 대기 줄에만 쌓인다.
create or replace function public.board_push_kick(force boolean default false)
returns void language plpgsql security definer set search_path = public, pg_catalog as $$
declare k text; h int := extract(hour from (now() at time zone 'Asia/Seoul'));
begin
  if not force and (h >= 23 or h < 9) then return; end if;
  select decrypted_secret into k from vault.decrypted_secrets where name = 'board_push_kick_key' limit 1;
  if k is null then return; end if;
  perform net.http_post(
    url := 'https://mveldownctofvhwcgnzz.supabase.co/functions/v1/board-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-key', k),
    body := '{"mode":"flush"}'::jsonb,
    timeout_milliseconds := 10000);
exception when others then
  raise warning 'board_push_kick: %', sqlerrm;  -- 알림이 실패해도 글 저장은 막지 않는다
end $$;
revoke all on function public.board_push_kick(boolean) from public, anon, authenticated;

create or replace function public.board_push_enqueue(p_topic text, p_ref_table text, p_ref_id text, p_title text, p_body text, p_url text)
returns void language plpgsql security definer set search_path = public, pg_catalog as $$
begin
  insert into board_push_queue(topic, ref_table, ref_id, title, body, url)
  values (p_topic, p_ref_table, p_ref_id, p_title, coalesce(p_body, ''), coalesce(p_url, '#/'))
  on conflict (ref_table, ref_id) where sent_at is null
  do update set topic = excluded.topic, title = excluded.title, body = excluded.body, url = excluded.url;
  perform board_push_kick(false);
exception when others then
  raise warning 'board_push_enqueue: %', sqlerrm;
end $$;
revoke all on function public.board_push_enqueue(text,text,text,text,text,text) from public, anon, authenticated;

-- ①② 게시판 글
create or replace function public.board_push_on_post()
returns trigger language plpgsql security definer set search_path = public, pg_catalog as $$
declare is_dec boolean; is_own boolean; head text;
begin
  is_dec := new.status = '결정필요' and (tg_op = 'INSERT' or old.status is distinct from new.status);
  is_own := new.owner = '종훈' and (tg_op = 'INSERT' or old.owner is distinct from new.owner);
  if not (is_dec or is_own) then return null; end if;
  -- 고객예약·견적서 글은 제목에 고객 이름이 있을 수 있어 제목을 안 쓴다
  head := case when new.category in ('고객예약', '견적서') then new.category || ' 글 #' || new.id
               else left(regexp_replace(coalesce(new.title, ''), '\s+', ' ', 'g'), 80) end;
  perform board_push_enqueue(case when is_dec then 'decision' else 'owner' end, 'post', new.id::text,
    case when is_dec then '정해 주실 것' else '담당 종훈' end, head, '#/p/' || new.id);
  return null;
end $$;
drop trigger if exists trg_board_push_post on public.ai_board_posts;
create trigger trg_board_push_post after insert or update of status, owner on public.ai_board_posts
  for each row execute function public.board_push_on_post();

-- ③ 오늘 방문 예약 (고객예약 화면의 예약 카드)
create or replace function public.board_push_on_resv()
returns trigger language plpgsql security definer set search_path = public, pg_catalog as $$
declare today date := (now() at time zone 'Asia/Seoul')::date; n_today boolean; o_today boolean := false; msg text;
begin
  n_today := new.visit_at is not null and (new.visit_at at time zone 'Asia/Seoul')::date = today;
  if tg_op = 'UPDATE' then
    o_today := old.visit_at is not null and (old.visit_at at time zone 'Asia/Seoul')::date = today;
    if old.visit_at is not distinct from new.visit_at and old.stage is not distinct from new.stage then return null; end if;
    -- 판매완료·종료로 닫는 건 매장에서 직접 하는 일이라 알리지 않는다
    if new.stage in ('판매완료', '종료') then return null; end if;
  end if;
  if not (n_today or o_today) then return null; end if;
  msg := case when n_today and coalesce(new.stage, '') = '방문확정'
              then to_char(new.visit_at at time zone 'Asia/Seoul', 'HH24:MI') || ' 방문 예약' ||
                   case when tg_op = 'INSERT' or not o_today then '이 생겼어' else '이 바뀌었어' end
              else '오늘 방문 예약 하나가 빠지거나 상태가 바뀌었어' end;
  perform board_push_enqueue('visit', 'resv', new.id::text, '오늘 방문 예약', msg, '#/c/' || '고객예약');
  return null;
end $$;
drop trigger if exists trg_board_push_resv on public.board_reservations;
create trigger trg_board_push_resv after insert or update of visit_at, stage on public.board_reservations
  for each row execute function public.board_push_on_resv();

-- ③ 오늘 방문 예약 (후속관리 표에 들어온 고객예약 일정)
create or replace function public.board_push_on_issue()
returns trigger language plpgsql security definer set search_path = public, pg_catalog as $$
declare today date := (now() at time zone 'Asia/Seoul')::date; n_today boolean; o_today boolean := false; msg text;
begin
  if coalesce(new.category, '') <> '고객예약' and (tg_op = 'INSERT' or coalesce(old.category, '') <> '고객예약') then return null; end if;
  n_today := new.category = '고객예약' and coalesce(new.is_active, true) and new.scheduled_at is not null
             and (new.scheduled_at at time zone 'Asia/Seoul')::date = today;
  if tg_op = 'UPDATE' then
    o_today := old.category = '고객예약' and coalesce(old.is_active, true) and old.scheduled_at is not null
               and (old.scheduled_at at time zone 'Asia/Seoul')::date = today;
    if old.scheduled_at is not distinct from new.scheduled_at and old.status is not distinct from new.status
       and old.is_active is not distinct from new.is_active and old.category is not distinct from new.category then return null; end if;
    -- 완료 처리는 매장에서 직접 하는 일이라 알리지 않는다
    if old.scheduled_at is not distinct from new.scheduled_at and new.status = '완료' then return null; end if;
  end if;
  if not (n_today or o_today) then return null; end if;
  msg := case when n_today
              then to_char(new.scheduled_at at time zone 'Asia/Seoul', 'HH24:MI') || ' 방문 예약' ||
                   case when tg_op = 'INSERT' or not o_today then '이 생겼어' else '이 바뀌었어' end ||
                   case when coalesce(new.status, '') <> '' then ' (' || left(new.status, 12) || ')' else '' end
              else '오늘 방문 예약 하나가 빠졌어' end;
  perform board_push_enqueue('visit', 'issue', new.id::text, '오늘 방문 예약', msg, '#/c/' || '고객예약');
  return null;
end $$;
drop trigger if exists trg_board_push_issue on public.issues;
create trigger trg_board_push_issue after insert or update of scheduled_at, status, is_active, category on public.issues
  for each row execute function public.board_push_on_issue();

-- 아침 9시 1분(KST): 밤사이 쌓인 알림 보내기
select cron.unschedule('board_push_morning') where exists (select 1 from cron.job where jobname = 'board_push_morning');
select cron.schedule('board_push_morning', '1 0 * * *', $$select public.board_push_kick(true)$$);
