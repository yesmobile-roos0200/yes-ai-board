-- 2026-12-05 · 일정(#/issues) 분류에 `물류` 추가 (예스물류 요청)
-- 대상: Supabase 프로젝트 mveldownctofvhwcgnzz / public.issues
-- 이유: `issues_category_check` CHECK 제약이 7종만 허용해 `물류` INSERT가 23514로 막혔다.
--       앱(app.js ISSUE_CATEGORIES)·board-api /issues 도 같은 8종을 쓴다.
-- 안전성: 기존 행은 7종 중 하나이므로 그대로 통과(값을 좁히는 변경 아님). 되돌리려면 아래 ROLLBACK 문 참고.

-- 적용
alter table public.issues drop constraint issues_category_check;
alter table public.issues
  add constraint issues_category_check
  check (category in ('고객예약', '금전', '법무', '매장', '세금·행정', '재고', '물류', '기타'));

-- 되돌리기(2026-12-05 이전 상태로)
-- alter table public.issues drop constraint issues_category_check;
-- alter table public.issues
--   add constraint issues_category_check
--   check (category in ('고객예약', '금전', '법무', '매장', '세금·행정', '재고', '기타'));
