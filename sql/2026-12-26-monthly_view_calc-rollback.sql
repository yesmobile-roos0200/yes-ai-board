-- 되돌리기: monthly_view_calc 1분 재사용(2026-12-26 migration monthly_view_calc_cache_60s) 이전으로
-- 예전 정의는 12-26 Claude 세션이 바꾸기 직전에 읽어 둔 그대로 (STABLE, 캐시 없음).
-- 1) 함수 되돌리기
create or replace function public.monthly_view_calc(p_month text)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public'
as $function$
declare c jsonb;
begin
  if not public.ai_board_is_member() then raise exception 'not allowed' using errcode='42501'; end if;
  if p_month is null or p_month !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then return null; end if;
  c := public.monthly_calc(p_month);
  if c is null then return null; end if;
  return c || jsonb_build_object(
    'close', public.monthly_close_state_core(p_month),
    'inputs', coalesce((select jsonb_object_agg(t.source_sheet, t.obj) from (
        select source_sheet, jsonb_object_agg(source_field, value) obj
          from public.monthly_input_values where month = p_month group by source_sheet) t), '{}'::jsonb));
end
$function$;
revoke all on function public.monthly_view_calc(text) from public, anon;
grant execute on function public.monthly_view_calc(text) to authenticated, service_role;
-- 2) 캐시 표 지우기 (1) 이후에만)
drop table if exists public.monthly_calc_cache;
