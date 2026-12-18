-- 상담 한 건당 게시글 또는 노션 페이지 하나를 연결한다. 원본은 수정하지 않는다.
create table public.board_reservations (
 id uuid primary key default gen_random_uuid(),
 post_id bigint unique references public.ai_board_posts(id) on delete restrict,
 notion_id text unique check(notion_id ~ '^[0-9a-f]{32}$'),
 kind text not null check(kind in ('상담','보고서')),
 stage text check(stage in ('상담중','견적안내','재연락','방문확정','입고대기','판매완료','보류','종료')),
 customer text not null default '' check(length(customer)<=80),
 model text not null default '' check(length(model)<=100),
 memo text not null default '' check(length(memo)<=1000),
 started date, touched date, callback date, visit_at timestamptz, sold date,
 quoted date, expires date, price bigint check(price between 0 and 999999999),
 terms text not null default '' check(length(terms)<=1000),
 revision uuid not null default gen_random_uuid(),
 editor uuid not null default auth.uid() check(editor is not null),
 check(post_id is not null or notion_id is not null),
 check((kind='보고서' and post_id is not null and stage is null) or
       (kind='상담' and stage is not null and started is not null and touched is not null and touched>=started and length(trim(customer))>0)),
 check(stage is distinct from '방문확정' or visit_at is not null),
 check(stage is distinct from '재연락' or callback is not null),
 check(stage is distinct from '견적안내' or quoted is not null),
 check((stage is not distinct from '판매완료') = (sold is not null)),
 check(sold is null or sold>=started),
 check(expires is null or (quoted is not null and expires>=quoted))
);
alter table public.board_reservations enable row level security;
revoke all on public.board_reservations from public, anon, authenticated;
grant select,insert,update on public.board_reservations to authenticated;
create policy board_reservation_member on public.board_reservations for all to authenticated
 using ((select public.ai_board_is_member()))
 with check ((select public.ai_board_is_member()) and editor=(select auth.uid())
   and (post_id is null or exists(select 1 from public.ai_board_posts p where p.id=post_id and p.category in ('고객예약','견적서'))));
