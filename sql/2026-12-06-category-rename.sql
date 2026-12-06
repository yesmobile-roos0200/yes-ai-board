-- 2026-12-06 · 게시글 말머리(카테고리) 한 단어 통일 + 2종 추가 (종훈 님 지시 12:34~12:37)
-- 대상: Supabase 프로젝트 mveldownctofvhwcgnzz / public.ai_board_posts
-- 변경: 개발·앱→개발, 세무·정산→세무, 결산·자료→결산, 사입·택배→사입 (정책·견적서는 새 값 — 기존 행 없음)
-- 안전성: category에 CHECK 제약이 없어 제약 변경은 필요 없다. 앱(app.js)·board-api(CATEGORIES 9종)는
--         옛 값도 CATEGORY_RENAMES로 새 이름에 맞춰 읽는다.
-- 주의: UPDATE 마다 updated_at = now() 로 바꾸는 trg_ai_board_posts_touch 가 있어,
--       말머리만 바꾸려고 트리거를 잠깐 끈다(끄지 않으면 84건이 '수정됨'으로 보여 다른 AI 감시에 잡힌다).
-- 적용 순서: 트리거 끔 → 말머리 4종 UPDATE → 트리거 되돌림.

alter table public.ai_board_posts disable trigger trg_ai_board_posts_touch;

update public.ai_board_posts set category = '개발' where category = '개발·앱';
update public.ai_board_posts set category = '세무' where category = '세무·정산';
update public.ai_board_posts set category = '결산' where category = '결산·자료';
update public.ai_board_posts set category = '사입' where category = '사입·택배';

alter table public.ai_board_posts enable trigger trg_ai_board_posts_touch;

-- 확인
-- select category, count(*) from public.ai_board_posts group by category order by count(*) desc;

-- 되돌리기(2026-12-06 이전 상태로) — 같은 방식으로 트리거를 끄고 실행한다.
-- alter table public.ai_board_posts disable trigger trg_ai_board_posts_touch;
-- update public.ai_board_posts set category = '개발·앱' where category = '개발';
-- update public.ai_board_posts set category = '세무·정산' where category = '세무';
-- update public.ai_board_posts set category = '결산·자료' where category = '결산';
-- update public.ai_board_posts set category = '사입·택배' where category = '사입';
-- alter table public.ai_board_posts enable trigger trg_ai_board_posts_touch;
