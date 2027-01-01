/* 예스코어 게시판 — 월간 탭 (#/monthly) · 2026-12-04 추가 · 읽기 전용
   v4: 첫 화면 아래(재고·매입판매, 비용 TOP5, 판매 흐름, 월간 체크, 더보기 상세)까지 — 계산·화면은 monthly-core.js(월간 앱 원본 발췌)
   월간 예스통신 앱(웹앱 185) 첫 화면(이달 순이익 ~ 일일수익·일일비용)을 같은 모양·같은 계산으로 보여 준다.
   자료: monthly_t1_* (월간 시트 복사본 · 'Apps Script 월간 DB복사'가 10분마다 갱신)
         used_t2_items · used_t2_cash (중고 DB · 이번 달 '지난달 같은 기간' 비교만)
   쓰기 없음. 게시판 app.js 와는 window.YesMonthly.show(db, host, force, nav) 하나로만 연결한다.
   스타일은 그림자 DOM 안에서만 적용되 게시판 화면에 영향이 없다.
   v5(2026-12-04): 상단 두 줄(`월간`/`메뉴` + `최신 확인`/`< 2026-12 >`)을 게시판 상단 바 한 줄로 통합 —
     월 선택은 app.js 가 넘긴 #nav-month 에 그린다(paintNav).
   v7(2026-12-07): 게시판 상단 기본틀(5×2 그리드)을 그대로 두고, 그 아래 소제목 탭(종합·중고·손익·+ 입력·관리)을
     app.js 가 넘긴 #nav-month-tabs 에 그린다(paintTabs) — 그림자 안 `.mv-menu` 는 그리지 않고, `● 실시간` 배지는 없앴다.
     v7.1: 소제목 탭과 `< 2026-12 >` 를 한 줄에(390px 포함) — 지난 달의 `이번 달로`는 폰에서 아래 얇은 줄(#nav-month-today)로 내린다.
   v6(2026-12-06 3단계): 종합·손익을 시트 10분 복사본이 아니라 Supabase monthly_view_calc(DB 계산기)로 읽는다 —
     [+ 입력] 저장 후 1~2초 안에 반영. 과거월·시트 마감월은 frozen_row 값 그대로, DB 마감월은 마감 스냅샷.
     `관리` 탭을 열어 월 마감(경고형 잠금: 마감=값 고정·입력 차단, 해제=사유 기록)을 붙였다. */
(() => {
  'use strict';
  const VER = '20270101-3';
  const SHEETS = ['월별요약_표준', '표준수정_수동입력', '월마감스냅샷', '중고앱연동', '저장로그'];
  const S = { db: null, host: null, root: null, css: null, data: null, at: 0, loading: null, month: '', tab: 'home', manual: false, lastDay: '', timer: null, navEl: null, statusEl: null, tabsEl: null, todayEl: null, calc: null, calcSig: '', close: null, calcApplied: false };

  /* ---------- 공통 (월간 앱과 같은 규칙) ---------- */
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function escapeHtml(v){ return String(v ?? '').replace(/[&<>"']/g, s => ESC[s]); }
  function escapeAttr(v){ return escapeHtml(v).replace(/`/g,'&#96;'); }
  function n_(v){ if (v === null || v === undefined || v === '') return 0; return Number(String(v).replace(/,/g, '').replace(/원/g, '').replace(/대/g, '').replace(/건/g, '').replace(/개/g, '').trim()) || 0; }
  function roundWon_(v){ const n = n_(v); return n < 0 ? -Math.round(Math.abs(n)) : Math.round(n); }
  function formatWon_(v){ return roundWon_(v).toLocaleString('ko-KR') + '원'; }
  /* '2026-12' → '12월 ' (형식이 다르면 빈 글자) */
  function monthName_(m){ const x = /^\d{4}-(\d{2})$/.exec(String(m || '')); return x ? Number(x[1]) + '월 ' : ''; }
  function formatSignedWon_(v){ const n = roundWon_(v); if (n > 0) return '+' + n.toLocaleString('ko-KR') + '원'; if (n < 0) return n.toLocaleString('ko-KR') + '원'; return '+0원'; }
  function formatWonClient_(n){ return (Math.round(Number(n) || 0)).toLocaleString('ko-KR') + '원'; }
  function nowSignedV49_(n){ n = Math.round(Number(n) || 0); return (n > 0 ? '+' : (n < 0 ? '-' : '')) + formatWonClient_(Math.abs(n)); }
  function nowMdV49_(ymd){ const s = String(ymd || ''); return s.length >= 10 ? (Number(s.slice(5,7)) + '/' + Number(s.slice(8,10))) : ''; }

  /* 한국시간 기준 날짜 조각 */
  function kst(d){
    const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(d);
    const g = (t) => (p.find(x => x.type === t) || {}).value || '';
    return { y: g('year'), m: g('month'), d: g('day'), hh: g('hour'), mi: g('minute'), ss: g('second') };
  }
  function kstYmd(d){ const k = kst(d); return k.y + '-' + k.m + '-' + k.d; }
  function curMonth(){ return kstYmd(new Date()).slice(0, 7); }
  /* 시트 칸 → 'yyyy-MM' (날짜 칸은 복사 때 UTC 문자열이 되므로 한국시간으로 되돌린다) */
  function normMonth(v){
    if (v === null || v === undefined || v === '') return '';
    const s = String(v).trim();
    if (/^\d{4}-\d{2}-\d{2}T/.test(s)) { const d = new Date(s); return isNaN(d) ? '' : kstYmd(d).slice(0, 7); }
    const m = s.match(/^(\d{4})[-.\/년\s]*(\d{1,2})/);
    return m ? m[1] + '-' + String(Number(m[2])).padStart(2, '0') : '';
  }
  function toDate(v){ if (!v) return null; const d = new Date(v); return isNaN(d) ? null : d; }
  function prevMonthOf(m){ const y = Number(m.slice(0, 4)), mm = Number(m.slice(5, 7)); return mm === 1 ? (y - 1) + '-12' : y + '-' + String(mm - 1).padStart(2, '0'); }

  /* ---------- 카드 (월간 앱 index.html 원본 그대로) ---------- */
  function solidKpiIcon_(detailKey){
    const icons = {
      postpaid: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.2c0-1.1 2.2-2 4.9-2s4.9.9 4.9 2-2.2 2-4.9 2-4.9-.9-4.9-2Zm0 2.15c.9.8 2.65 1.35 4.9 1.35s4-.55 4.9-1.35v1.55c0 1.1-2.2 2-4.9 2S5 17 5 15.9v-1.55Zm0 3.65c.9.8 2.65 1.35 4.9 1.35s4-.55 4.9-1.35v.55c0 1.1-2.2 2-4.9 2S5 19.65 5 18.55V18Zm9-13.8 5.7 5.7a2.2 2.2 0 0 1 0 3.1l-3 3c-.15-.2-.32-.38-.52-.55v-3.25c0-2.05-2.75-3.5-6.28-3.5-.43 0-.85.02-1.25.06L12.9 4.5a.8.8 0 0 1 1.1-.3Zm2.35 3.1a1.25 1.25 0 1 0 0-2.5 1.25 1.25 0 0 0 0 2.5Z" fill="currentColor"></path></svg>',
      used: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.7 3h6.6A2.7 2.7 0 0 1 16 5.7v7.7a2.7 2.7 0 0 1-2.7 2.7H6.7A2.7 2.7 0 0 1 4 13.4V5.7A2.7 2.7 0 0 1 6.7 3Zm1.1 2.25a.65.65 0 0 0-.65.65v7.25c0 .36.29.65.65.65h4.4c.36 0 .65-.29.65-.65V5.9a.65.65 0 0 0-.65-.65H7.8Zm8.15 9.05c0-.85 1.55-1.55 3.45-1.55s3.45.7 3.45 1.55-1.55 1.55-3.45 1.55-3.45-.7-3.45-1.55Zm0 1.8c.66.58 1.9.95 3.45.95s2.79-.37 3.45-.95v1.25c0 .85-1.55 1.55-3.45 1.55s-3.45-.7-3.45-1.55V16.1Zm0 2.95c.66.58 1.9.95 3.45.95s2.79-.37 3.45-.95v.25c0 .85-1.55 1.55-3.45 1.55s-3.45-.7-3.45-1.55v-.25Z" fill="currentColor"></path></svg>',
      fixed: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.2 2.8h11.6A1.2 1.2 0 0 1 19 4v15.9a.9.9 0 0 1-1.33.8L15.5 19.6l-2.18 1.1a.72.72 0 0 1-.64 0l-2.18-1.1-2.17 1.1a.9.9 0 0 1-1.33-.8V4a1.2 1.2 0 0 1 1.2-1.2Zm2.1 4.1v1.7h7.4V6.9H8.3Zm0 4v1.7h7.4v-1.7H8.3Zm0 4v1.7h5.4v-1.7H8.3Z" fill="currentColor"></path></svg>',
      variable: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.2 5h15.6A2.2 2.2 0 0 1 22 7.2v9.6a2.2 2.2 0 0 1-2.2 2.2H4.2A2.2 2.2 0 0 1 2 16.8V7.2A2.2 2.2 0 0 1 4.2 5Zm0 2.3v2.25H22V7.3H4.2Zm2.1 6.05A1.1 1.1 0 0 0 5.2 14.4v.1a1.1 1.1 0 0 0 1.1 1.1h3a1.1 1.1 0 0 0 1.1-1.1v-.1a1.1 1.1 0 0 0-1.1-1.1h-3Zm7 0A1.1 1.1 0 0 0 12.2 14.4v.1a1.1 1.1 0 0 0 1.1 1.1h4.4a1.1 1.1 0 0 0 1.1-1.1v-.1a1.1 1.1 0 0 0-1.1-1.1h-4.4Z" fill="currentColor"></path></svg>'
    };
    return icons[detailKey] || '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Z" fill="currentColor"></path></svg>';
  }
  function stat(color, icon, title, value, meta, detailKey){
    const valueCls = String(value || '').trim().startsWith('-') ? ' neg' : '';
    const tone = (detailKey === 'postpaid' || detailKey === 'used') ? 'income' : ((detailKey === 'fixed' || detailKey === 'variable') ? 'expense' : 'neutral');
    const cardTone = tone !== 'neutral' ? ' ' + tone : '';
    const iconTone = tone !== 'neutral' ? tone : color;
    const iconHtml = solidKpiIcon_(detailKey);
    return `<article class="stat-card${cardTone}"><button class="more-mini" type="button">더보기</button><div class="stat-top"><div class="ico ${escapeAttr(iconTone)}">${iconHtml}</div><div class="stat-title">${escapeHtml(title)}</div></div><div class="stat-value${valueCls}">${escapeHtml(value)}</div><div class="stat-meta">${meta}</div></article>`;
  }
  function op(icon, name, value){
    const cls = String(value).trim().startsWith('-') ? 'neg' : '';
    const tone = /비용|지출|매입/.test(String(name || '')) ? 'expense' : 'income';
    return `<article class="op-card ${tone}"><div class="op-title"><span>${icon}</span><span>${escapeHtml(name)}</span></div><div class="op-value ${cls}">${escapeHtml(value)}</div></article>`;
  }
  function heroSplit(d){
    const p = Number(d.postpaidTotal || 0), u = Number(d.usedTotal || 0), total = p + u;
    if(p > 0 && u > 0 && total > 0){
      const pp = Math.round((p / total) * 100); const up = 100 - pp;
      return `<div class="hero-donut"><div class="donut" style="background:conic-gradient(var(--income) 0 ${pp}%, var(--expense) ${pp}% 100%)"></div><div class="donut-legend"><div><span class="dot blue"></span>후불 ${pp}%</div><div><span class="dot green"></span>중고 ${up}%</div></div></div>`;
    }
    let label = p < 0 && u > 0 ? '중고 보전' : (u < 0 && p > 0 ? '후불 보전' : '수익구조');
    let usedLine = `중고 ${escapeHtml(d.usedTotalText)}`;
    if(d.usedLinkMissing && u === 0){ label = p > 0 ? '후불 중심' : '중고 연동 전'; usedLine = '중고 연동 전'; }
    return `<div class="split-note"><strong>${escapeHtml(label)}</strong><div>후불 ${escapeHtml(d.postpaidTotalText)}</div><div>${usedLine}</div></div>`;
  }
  function formatTopSyncTime_(value){
    const dt = parseTopSyncDate_(value);
    if(!dt) return '';
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const day = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
    const diff = Math.round((today - day) / 86400000);
    const hm = `${String(dt.getHours()).padStart(2,'0')}:${String(dt.getMinutes()).padStart(2,'0')}`;
    if(diff === 0) return `오늘 ${hm}`;
    if(diff === 1) return `어제 ${hm}`;
    return `${String(dt.getMonth()+1).padStart(2,'0')}/${String(dt.getDate()).padStart(2,'0')} ${hm}`;
  }
  function parseTopSyncDate_(value){
    const s = String(value || '').trim();
    if(!s || s === '-') return null;
    let m = s.match(/(\d{4})[.\/-](\d{1,2})[.\/-](\d{1,2}).*?(\d{1,2}):(\d{2})/);
    if(m) return new Date(Number(m[1]), Number(m[2])-1, Number(m[3]), Number(m[4]), Number(m[5]));
    m = s.match(/(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일.*?(\d{1,2}):(\d{2})/);
    if(m) return new Date(Number(m[1]), Number(m[2])-1, Number(m[3]), Number(m[4]), Number(m[5]));
    m = s.match(/(\d{1,2})[\/-](\d{1,2}).*?(\d{1,2}):(\d{2})/);
    if(m){
      const now = new Date();
      return new Date(now.getFullYear(), Number(m[1])-1, Number(m[2]), Number(m[3]), Number(m[4]));
    }
    m = s.match(/(\d{1,2}):(\d{2})/);
    if(m){
      const now = new Date();
      return new Date(now.getFullYear(), now.getMonth(), now.getDate(), Number(m[1]), Number(m[2]));
    }
    const dt = new Date(s);
    return isNaN(dt.getTime()) ? null : dt;
  }
  function isTopSyncStale_(value){
    const dt = parseTopSyncDate_(value);
    if(!dt) return false;
    return (Date.now() - dt.getTime()) > 48 * 60 * 60 * 1000;
  }
  function rangeType_(month){
    if (month >= '2024-07' && month <= '2025-12') return 'real';
    if (month >= '2026-01' && month <= '2026-04') return 'blank';
    if (month === '2026-05') return 'transition';
    if (month >= '2026-06') return 'live';
    return '';
  }

  /* ---------- 자료 읽기 ---------- */
  /* Supabase는 한 번에 1000줄까지라 나눠 읽는다 */
  async function pageAll(make){
    const out = [];
    for (let from = 0; from < 50000; from += 4000) {   /* 4쪽씩 동시에 받는다(순서는 그대로) */
      const res = await Promise.all([0, 1, 2, 3].map(i => make().range(from + i * 1000, from + i * 1000 + 999)));
      let done = false;
      for (const r of res) {
        if (r.error) throw r.error;
        const d = r.data || [];
        out.push.apply(out, d);
        if (d.length < 1000) { done = true; break; }
      }
      if (done) break;
    }
    return out;
  }
  /* 같은 RPC를 한 번 불러올 때 두 번 부르지 않는다(15초, fetchAll 시작 때 비움) */
  const rpcMemo_ = {};
  function rpcOnce_(name, args){
    const key = name + '|' + JSON.stringify(args), h = rpcMemo_[key];
    if (h && Date.now() - h.at < 15000) return h.p;
    const p = Promise.resolve(S.db.rpc(name, args));
    rpcMemo_[key] = { at: Date.now(), p };
    p.then(r => { if (r && r.error) delete rpcMemo_[key]; }, () => { delete rpcMemo_[key]; });
    return p;
  }
  async function fetchAll(){
    const db = S.db;
    const curM = curMonth();
    S.calc = null; S.calcSig = '';
    Object.keys(rpcMemo_).forEach(k => { delete rpcMemo_[k]; });
    fetchViewCalc(curM).catch(() => {});   /* 계산기 호출을 원장 조회와 동시에 시작 */
    loadCompare(curM).catch(() => {});   /* 이번 달 비교 조회도 동시에 시작(같은 RPC는 한 번만) */
    /* 중고 담당 래퍼(2026-12-05): used_t2_month_live = 이번 달 요약(jsonb), used_t2_returns_month = 그 달 반품·교환. 기준값은 used_t2_settings 'highage' */
    const liveP = rpcOnce_('used_t2_month_live', { p_month: curM }).then(r => r, e => ({ error: e }));
    const retOne = (m) => rpcOnce_('used_t2_returns_month', { p_month: m }).then(r => { if (r.error) throw r.error; return r.data || []; });
    const retP = Promise.all([retOne(prevMonthOf(curM)), retOne(curM)]).then(([a, b]) => { const seen = {}; return a.concat(b).filter(x => x && !seen[x.id] && (seen[x.id] = 1)); }).catch(e => { console.warn('월간 반품 기록', e); return null; });
    const hsP = db.from('used_t2_settings').select('value').eq('key', 'highage').limit(1).then(r => { try { const v = r.data && r.data[0] && r.data[0].value; const o = typeof v === 'string' ? JSON.parse(v) : v; return (o && o.price && o.days) ? { price: Number(o.price), days: Number(o.days) } : null; } catch (_) { return null; } }, () => null);
    const [hd, rows, rn, items, cash] = await Promise.all([
      db.from('monthly_t1_sheets').select('sheet,headers'),
      pageAll(() => db.from('monthly_t1_rows').select('sheet,row_no,cells').order('sheet', { ascending: true }).order('row_no', { ascending: true })),
      db.from('monthly_t1_runs').select('snapshot_at,finished_at').order('id', { ascending: false }).limit(1),
      pageAll(() => db.from('used_t2_items').select('manage_id,in_date,brand,model,capacity,color,grade,imei_serial,supplier,buy_price,wish_price,status,sold_date,sold_price,sold_to,pay_method,memo,photo,col_s_note,imei,margin_sheet,hold_days_sheet,row_no').order('row_no', { ascending: true })),
      pageAll(() => db.from('used_t2_cash').select('cash_id,cash_date,month,category,content,amount,pay_method,memo,status,created_text,updated_text,row_no').order('row_no', { ascending: true }))
    ]);
    const rw = { data: rows };
    const err = hd.error || rn.error;
    if (err) throw err;
    const raw = {}; (hd.data || []).forEach(r => { raw[r.sheet] = { headers: (r.headers || []).map(h => String(h === null || h === undefined ? '' : h).trim()), rows: [] }; });
    rows.forEach(r => { if (raw[r.sheet]) raw[r.sheet].rows.push(r.cells || []); });
    const live = await liveP, rets = await retP;
    S.highAge = await hsP;
    S.usedReturns = rets || []; S.retFail = (rets === null);
    const ld = live.error ? null : (Array.isArray(live.data) ? live.data[0] : live.data);
    S.live = (ld && ld.total_income_after_returns !== undefined) ? ld : null;
    S.liveErr = live.error ? ((live.error.message || String(live.error))) : (S.live ? '' : '자료 없음');
    S.liveAt = S.live ? Date.now() : 0;
    S.liveApplied = applyLiveUsed(raw, S.live, curM);
    S.raw = raw; S.usedItems = items; S.usedCash = cash; S.core = null;
    const heads = {}; (hd.data || []).forEach(r => { heads[r.sheet] = (r.headers || []).map(h => String(h || '').trim()); });
    const tables = {}; SHEETS.forEach(s => { tables[s] = []; });
    (rw.data || []).forEach(r => {
      if (!tables[r.sheet]) return;
      const h = heads[r.sheet] || []; const o = {};
      h.forEach((k, i) => { if (k) o[k] = r.cells[i]; });
      tables[r.sheet].push(o);
    });
    const run = (rn.data || [])[0] || null;
    return { tables, runAt: run ? (run.finished_at || run.snapshot_at) : null };
  }

  /* ---------- 이번 달 비교 (monthly-read v1.1 · 2026-12-06) ----------
     DB 함수 public.monthly_read_compare(text) 는 service_role 전용이다
     (ACL: postgres·service_role 만, anon/authenticated 없음 — monthly-read/v1.1-20261206/db-evidence.json).
     그래서 브라우저에 키를 넣지 않고, 로그인 멤버 권한으로 읽어 compare.sql 과 같은 기준으로 다시 센다:
       · 중고 마진 = 판매완료 sold_price − buy_price (판매일 기준) + 반품 원판매일(orig_sold_date) 마진
       · 현금성 수익 = used_t2_cash '정상' · 현금일(cash_date) 기준
       · 반품 환수 = return_date 기준 recovered 차감
       · 같은 일수 = min(어제까지 끝난 날 수, 전월 일수) — 이번 달도 전월과 같은 날 수까지만
       · 전년 = 일 단위 자료가 없어 월 전체 합계(used_live_month_summary)만. 진행 중인 이번 달과 증감은 만들지 않는다
     Flip6(YS-20261105-V253NUO4A)은 원장에서 이미 빠져 있어 숫자 조정 없음(v1.1과 같음).
     자료가 어긋나면(날짜·금액 빈칸) SQL 과 같이 '자료 없음'으로 두고 숫자를 만들지 않는다. */
  function dayShift_(ymd, add){
    const d = new Date(Date.UTC(Number(ymd.slice(0, 4)), Number(ymd.slice(5, 7)) - 1, Number(ymd.slice(8, 10)) + add));
    return d.toISOString().slice(0, 10);
  }
  function mdLabel_(ymd){ return Number(ymd.slice(5, 7)) + '/' + Number(ymd.slice(8, 10)); }
  function liveMonth_(m){
    return rpcOnce_('used_t2_month_live', { p_month: m }).then(r => {
      if (r.error) throw r.error;
      const d = r.data; return (Array.isArray(d) ? d[0] : d) || null;
    });
  }
  async function fetchCompare(month){
    const todayStr = kstYmd(new Date());
    if (todayStr.slice(0, 7) !== month) return null;   /* 지난 달 화면엔 비교를 그리지 않는다(계약과 같음) */
    const completed = Number(todayStr.slice(8, 10)) - 1;   /* 어제까지 끝난 날 수 */
    if (completed < 1) return null;
    const prevMonth = prevMonthOf(month);
    const prevDays = Number(dayShift_(month + '-01', -1).slice(8, 10));
    const cap = Math.min(completed, prevDays);
    const yearMonth = (Number(month.slice(0, 4)) - 1) + month.slice(4);
    const curFrom = month + '-01', curUntil = dayShift_(curFrom, cap);
    const prevFrom = prevMonth + '-01', prevUntil = dayShift_(prevFrom, cap);
    const from = prevFrom < curFrom ? prevFrom : curFrom;
    const [it, ca, rCur, rPrev, liveCur, liveRef] = await Promise.all([
      S.db.from('used_t2_items').select('sold_date,sold_price,buy_price,status').eq('status', '판매완료').gte('sold_date', from).lt('sold_date', todayStr).range(0, 9999),
      S.db.from('used_t2_cash').select('cash_date,amount,status,month').gte('cash_date', from).lt('cash_date', todayStr).range(0, 9999),
      rpcOnce_('used_t2_returns_month', { p_month: month }),
      rpcOnce_('used_t2_returns_month', { p_month: prevMonth }),
      liveMonth_(month),
      liveMonth_(yearMonth)
    ]);
    const err = it.error || ca.error || rCur.error || rPrev.error;
    if (err) throw err;
    const seen = {};
    const rets = [].concat(Array.isArray(rCur.data) ? rCur.data : [], Array.isArray(rPrev.data) ? rPrev.data : [])
      .filter(x => x && !seen[x.id] && (seen[x.id] = 1));
    /* 자료가 어긋난 줄(날짜·금액 빈칸, 적은 달과 현금일 불일치)이 있으면 숫자를 만들지 않는다 */
    const badIn = (f, u, key) => {
      let bad = 0;
      (S.usedItems || []).forEach(r => {
        if (String(r.status || '').trim() !== '판매완료') return;
        const d = String(r.sold_date || '').slice(0, 10);
        if (!d) { bad++; return; }
        if (d >= f && d < u && (r.sold_price === null || r.sold_price === undefined || r.buy_price === null || r.buy_price === undefined)) bad++;
      });
      (S.usedCash || []).forEach(r => {
        const st = String(r.status || '정상').trim() || '정상'; if (st !== '정상') return;
        const d = String(r.cash_date || '').slice(0, 10);
        if (!d) { bad++; return; }
        const mk = String(r.month || '').trim() || d.slice(0, 7);
        if ((mk === key || (d >= f && d < u)) && (mk !== d.slice(0, 7) || r.amount === null || r.amount === undefined)) bad++;
      });
      rets.forEach(r => {
        const o = String(r.orig_sold_date || '').slice(0, 10), rd = String(r.return_date || '').slice(0, 10);
        if (!o || !rd) { bad++; return; }
        if (o >= f && o < u && (r.sold_price === null || r.sold_price === undefined || r.buy_price === null || r.buy_price === undefined)) bad++;
        if (rd >= f && rd < u && (r.recovered === null || r.recovered === undefined)) bad++;
      });
      return bad;
    };
    const leg = (f, u, key) => {
      let sold = 0, margin = 0, cash = 0, recovered = 0;
      (it.data || []).forEach(r => { const d = String(r.sold_date || '').slice(0, 10); if (!(d >= f && d < u)) return; sold++; margin += n_(r.sold_price) - n_(r.buy_price); });
      (ca.data || []).forEach(r => { const st = String(r.status || '정상').trim() || '정상'; if (st !== '정상') return; const d = String(r.cash_date || '').slice(0, 10); if (!(d >= f && d < u)) return; cash += n_(r.amount); });
      rets.forEach(r => {
        const o = String(r.orig_sold_date || '').slice(0, 10), rd = String(r.return_date || '').slice(0, 10);
        if (o >= f && o < u) { sold++; margin += n_(r.sold_price) - n_(r.buy_price); }
        if (rd >= f && rd < u) recovered += n_(r.recovered);
      });
      return { sold, margin, cash, recovered, amount: margin + cash - recovered, availability: badIn(f, u, key) > 0 ? 'unavailable_source_date_or_value' : 'available' };
    };
    const sameDays = leg(curFrom, curUntil, month);
    const prevLeg = leg(prevFrom, prevUntil, prevMonth);
    const delta = (sameDays.availability === 'available' && prevLeg.availability === 'available') ? sameDays.amount - prevLeg.amount : null;
    const liveAmt = (L) => {
      if (!L) return null;
      const v = L.total_income_after_returns;
      return (v === null || v === undefined || v === '') ? null : n_(v);
    };
    let refAmt = liveAmt(liveRef);
    /* 작년 그 달에 기록이 하나도 없으면 '0원'이 아니라 자료 없음으로 둔다(SQL 과 같음) */
    if (refAmt !== null && !n_(liveRef.sold_count) && !n_(liveRef.cash_count) && !n_(liveRef.return_count)) refAmt = null;
    const curAmt = liveAmt(liveCur);
    return {
      month, contract: '1.1', completed, cap, prevMonth, yearMonth,
      sameDays: { from: curFrom, until: curUntil, amount: sameDays.amount, sold: sameDays.sold, availability: sameDays.availability },
      previousMonth: { month: prevMonth, from: prevFrom, until: prevUntil, amount: prevLeg.amount, sold: prevLeg.sold, delta, availability: prevLeg.availability },
      monthly: {
        current: { month, amount: curAmt, inProgress: true },
        reference: { month: yearMonth, amount: refAmt },
        availability: (curAmt !== null && refAmt !== null) ? 'available' : 'unavailable_month_source'
      },
      at: Date.now()
    };
  }
  /* 같은 화면을 다시 그릴 때 DB를 또 읽지 않게 60초만 기억한다(값이 없을 때는 기억하지 않고 다음에 다시 읽는다) */
  let cmpCache = null, cmpLoading = null;
  function loadCompare(month){
    if (cmpCache && cmpCache.month === month && Date.now() - cmpCache.at < 60 * 1000) return Promise.resolve(cmpCache.data);
    if (cmpLoading && cmpLoading.month === month) return cmpLoading.p;
    const p = fetchCompare(month).then(d => { if (d) cmpCache = { month, at: Date.now(), data: d }; cmpLoading = null; return d; },
      e => { cmpLoading = null; throw e; });
    cmpLoading = { month, p };
    return p;
  }

  /* ---------- 비교 카드 ----------
     종합 탭 히어로 → 핵심 지표(#summary) 다음: 이번 달 같은 일수 / 지난달 같은 일수 / 차이 + 월 전체(이번 달 진행 중 · 작년 전체).
     2026-12-06 종훈 님 요청: 핵심 지표가 먼저 보이게 카드를 `핵심 지표` 섹션 바로 아래로 내렸다(폰 세로 순서·넓은 화면 읽기 순서 모두 핵심 지표 → 비교). */
  function compareHtml(c){
    if (!c) return '';
    const sd = c.sameDays, pm = c.previousMonth, mo = c.monthly;
    const okSame = sd.availability === 'available' && pm.availability === 'available';
    const money = (v) => (v === null || v === undefined) ? '자료 없음' : formatWonClient_(v);
    const diff = okSame ? sd.amount - pm.amount : null;
    const diffCls = diff === null ? '' : (diff > 0 ? ' pos' : (diff < 0 ? ' neg' : ''));
    const range = mdLabel_(sd.from) + '~' + mdLabel_(dayShift_(sd.from, c.cap - 1)) + ' vs ' + mdLabel_(pm.from) + '~' + mdLabel_(dayShift_(pm.from, c.cap - 1));
    const shortNote = c.cap < c.completed ? '지난달이 ' + c.cap + '일까지라 이번 달 ' + c.completed + '일 중 ' + c.cap + '일까지만 맞춤' : '';
    const refOk = mo.reference.amount !== null && mo.reference.amount !== undefined;
    return '<section class="cmp-card" id="cmp-card">' +
      '<div class="cmp-head"><div class="cmp-title">지난달 같은 일수</div><div class="cmp-range">' + escapeHtml(range) + '</div></div>' +
      '<div class="cmp-grid">' +
        '<div class="cmp-cell"><span class="cmp-lab">이번 달</span><strong class="cmp-val">' + escapeHtml(okSame ? money(sd.amount) : '자료 없음') + '</strong></div>' +
        '<div class="cmp-cell"><span class="cmp-lab">지난달</span><strong class="cmp-val">' + escapeHtml(okSame ? money(pm.amount) : '자료 없음') + '</strong></div>' +
        '<div class="cmp-cell cmp-diff"><span class="cmp-lab">차이</span><strong class="cmp-val' + diffCls + '">' + escapeHtml(diff === null ? '자료 없음' : (diff === 0 ? '0원' : (diff > 0 ? '+' : '') + formatWonClient_(diff))) + '</strong></div>' +
      '</div>' +
      '<div class="cmp-foot">' +
        '<div><span class="cmp-lab">이번 달 전체 <em>진행 중</em></span><strong class="cmp-val">' + escapeHtml(mo.current.amount === null || mo.current.amount === undefined ? '자료 없음' : money(mo.current.amount)) + '</strong></div>' +
        '<div><span class="cmp-lab">작년 ' + escapeHtml(Number(c.yearMonth.slice(5)) + '월 전체') + '</span><strong class="cmp-val">' + escapeHtml(refOk ? money(mo.reference.amount) : '자료 없음') + '</strong></div>' +
      '</div>' +
      '<div class="cmp-note">중고·현금만 · 전체 월 합계는 진행 중인 이번 달과 견주지 않음 · 작년은 일 단위 자료가 없어 전체만' + (shortNote ? ' · ' + escapeHtml(shortNote) : '') + '</div>' +
    '</section>';
  }
  async function mountCompare(month){
    if (!S.root || !S.root.getElementById('content')) return;
    if (month !== curMonth()) return;   /* 이번 달 화면에만 비교 카드를 그린다 */
    let c = null;
    try { c = await loadCompare(month); } catch (e) { console.warn('월간 비교', e); }
    /* 첫 화면을 그릴 때 한 번 실패하면(네트워크·로그인 복구 중) 1.2초 뒤 한 번만 더 읽는다 */
    if (!c) {
      try {
        await new Promise(r => setTimeout(r, 1200));
        if (!S.root || S.month !== month || S.tab !== 'home') return;
        c = await loadCompare(month);
      } catch (e) { console.warn('월간 비교 재시도', e); }
    }
    if (!S.root || S.month !== month || S.tab !== 'home') return;
    /* 기다리는 사이에 화면이 다시 그려질 수 있다 — 그때는 #content 가 새 요소가 되므로 그릴 때마다 다시 찾아 넣는다 */
    const place = () => {
      if (!S.root || !c || S.month !== month || S.tab !== 'home') return;
      const host = S.root.getElementById('content');
      if (!host || host.querySelector('#cmp-card')) return;
      /* 2026-12-15 종훈 요청: 월 매장 현황(#board)을 한 칸 올려 비교 카드는 그 아래에 둔다 — 없으면 핵심 지표(#summary)·히어로 아래 */
      const anchor = host.querySelector('#board') || host.querySelector('#summary') || host.querySelector('.hero');
      if (!anchor) return;
      anchor.insertAdjacentHTML('afterend', compareHtml(c));
    };
    place();
    setTimeout(place, 500);
    setTimeout(place, 1500);
  }

  /* ---------- 이번 달 중고 숫자: 중고 DB에서 바로 (2026-12-05 종훈 승인 #124) ----------
     시트 복사본(10분마다)의 이번 달 줄에서 중고 칸만 used_live_month_summary 값으로 바꾸고,
     순이익은 바뀐 중고 차이만큼만 더한다(후불·고정·변동은 시트 그대로). DB를 못 읽으면 시트 값 그대로. */
  function applyLiveUsed(raw, L, month){
    if (!L) return false;
    const T = raw['월별요약_표준']; if (!T) return false;
    const h = T.headers, ix = (k) => h.indexOf(k);
    const row = T.rows.find(c => normMonth(c[ix('월')]) === month);
    if (!row) return false;
    const set = (k, v) => { const i = ix(k); if (i >= 0) row[i] = v; };
    const used = n_(L.total_income_after_returns), oldUsed = n_(row[ix('중고수익')]);
    set('중고수익', used);
    set('중고판매대수', n_(L.sold_count)); set('중고폰판매대수', n_(L.sold_count));
    set('총판매대수', n_(row[ix('후불판매대수')]) + n_(L.sold_count));
    set('이달판매', n_(L.sold_amount)); set('중고폰판매금액', n_(L.sold_amount)); set('이달매입', n_(L.buy_amount));
    set('매입비율', n_(L.sold_amount) ? n_(L.buy_amount) / n_(L.sold_amount) : 0);
    set('중고매입수량', n_(L.buy_count)); set('재고수량', n_(L.stock_count)); set('재고원가', n_(L.stock_cost)); set('장기재고수량', n_(L.long_stock));
    set('현금매출합계', n_(L.cash_amount)); set('현금성건수', n_(L.cash_count)); set('중고폰판매이익', n_(L.net_margin));
    ['이달순이익', '표준순이익'].forEach(k => { const i = ix(k); if (i >= 0 && row[i] !== '' && row[i] !== null) row[i] = n_(row[i]) + (used - oldUsed); });
    const U = raw['중고앱연동'];
    if (U) {
      const uh = U.headers, ui = (k) => uh.indexOf(k);
      const ur = U.rows.find(c => normMonth(c[ui('월')]) === month);
      if (ur) {
        const us = (k, v) => { const i = ui(k); if (i >= 0) ur[i] = v; };
        const at = L.synced_at ? new Date(L.synced_at) : new Date();
        us('판매대수', n_(L.sold_count)); us('매입수량', n_(L.buy_count)); us('판매금액', n_(L.sold_amount)); us('매입금액', -n_(L.buy_amount));
        us('순마진', n_(L.net_margin)); us('재고원가', n_(L.stock_cost)); us('장기재고', n_(L.long_stock)); us('재고수량', n_(L.stock_count));
        us('현금성수익', n_(L.cash_amount)); us('현금성건수', n_(L.cash_count)); us('중고통합수익', used);
        us('동기화시간', isNaN(at) ? '' : at.toISOString()); us('동기화출처', 'boardLiveDb');
      }
    }
    return true;
  }

  /* ---------- 종합·손익 DB 직결 (2026-12-06 3단계) ----------
     monthly_view_calc(로그인 멤버) = monthly_calc(DB 계산기) + 마감 상태 + 이번 달 DB 입력값.
     · 이번 달(source 'monthly_t1_copy+db_input')과 DB 마감월(source 'db_close')만 요약행을 DB 값으로 바꾼다.
     · 과거월·시트 마감월은 frozen_row 값을 이미 시트 복사본이 갖고 있어 손대지 않는다.
     이렇게 해서 [+ 입력]으로 저장하면 시트 10분 복사를 기다리지 않고 종합·손익이 1~2초 만에 맞는다. */
  async function fetchViewCalc(month){
    if (!month) return null;
    if (S.calc && S.calc.month === month && Date.now() - S.calc.at < 30 * 1000) return S.calc.data;
    if (S.calcFly && S.calcFly.month === month) return S.calcFly.p;
    const p = (async () => {
      const r = await S.db.rpc('monthly_view_calc', { p_month: month });
      if (r && r.error) throw r.error;
      const d = r ? (r.data || null) : null;
      S.calc = { month, at: Date.now(), data: d };
      return d;
    })();
    S.calcFly = { month, p };
    const done = () => { if (S.calcFly && S.calcFly.p === p) S.calcFly = null; };
    p.then(done, done);
    return p;
  }
  /* 이번 달 DB 입력값(고정비·지출·후불)을 원본 시트 행에 그대로 앉힌다 — 비용 목록·손익 카드까지 같은 숫자 */
  function applyCalcInputs_(inputs, month){
    const out = [];
    Object.keys(inputs || {}).forEach(sheet => {
      const T = S.raw && S.raw[sheet]; if (!T) return;
      const im = T.headers.indexOf('월'); if (im < 0) return;
      const row = T.rows.find(c => normMonth(c[im]) === month); if (!row) return;
      const fields = inputs[sheet] || {};
      Object.keys(fields).forEach(f => { const i = T.headers.indexOf(f); if (i >= 0) { row[i] = n_(fields[f]); out.push(f + ':' + n_(fields[f])); } });
    });
    return out.join(',');
  }
  function applyCalcRow_(C, month, live){
    if (!C || C.error) return '';
    const T = S.raw && S.raw['월별요약_표준']; if (!T) return '';
    const h = T.headers, ix = (k) => h.indexOf(k);
    const row = T.rows.find(c => normMonth(c[ix('월')]) === month);
    if (!row) return '';
    const usedLive = (live && live.total_income_after_returns !== undefined && live.total_income_after_returns !== null) ? n_(live.total_income_after_returns) : null;
    const used = usedLive !== null ? usedLive : n_(C.used_total);
    const postpaid = n_(C.postpaid), fixed = Math.abs(n_(C.fixed)), variable = Math.abs(n_(C.variable)), special = Math.abs(n_(C.special));
    const profit = postpaid + used - fixed - variable - special;
    const vals = {
      '후불수익': postpaid, '후불판매대수': n_(C.postpaid_count),
      '중고수익': used, '중고판매대수': n_(C.used_count), '중고폰판매대수': n_(C.used_count),
      '고정비용': fixed, '변동지출': variable, '특수비': special,
      '이달순이익': profit, '표준순이익': profit,
      '총판매대수': n_(C.postpaid_count) + n_(C.used_count),
      '이달판매': n_(C.sales), '이달매입': n_(C.purchase), '매입비율': n_(C.purchase_rate),
      '중고매입수량': n_(C.buy_count), '재고수량': n_(C.stock_count), '재고원가': n_(C.stock_cost), '장기재고수량': n_(C.long_stock),
      '현금매출합계': n_(C.cash_income), '현금성건수': n_(C.cash_count), '중고폰판매이익': n_(C.used_phone_profit), '중고폰판매금액': n_(C.sales),
      '기준일수': n_(C.days), '일일수익': n_(C.daily_sales), '일일비용': n_(C.daily_cost)
    };
    Object.keys(vals).forEach(k => { const i = ix(k); if (i >= 0) row[i] = vals[k]; });
    const trow = (S.data && S.data.tables) ? findRow(S.data.tables['월별요약_표준'] || [], month) : null;
    if (trow) Object.keys(vals).forEach(k => { if (k in trow) trow[k] = vals[k]; });
    return month + '|' + [postpaid, used, fixed, variable, special, profit, n_(C.days)].join(',') + '|' + applyCalcInputs_(C.inputs, month);
  }
  async function syncCalcMonth_(month){
    S.close = null;
    let vc = null;
    try { vc = await fetchViewCalc(month); } catch (e) { console.warn('월간 DB 계산기', e); S.calcApplied = false; return false; }
    if (!vc) { S.calcApplied = false; return false; }
    if (month !== S.month) return false;
    S.close = vc.close || null;
    if (vc.source !== 'monthly_t1_copy+db_input' && vc.source !== 'db_close') { S.calcApplied = false; return false; }
    const sig = applyCalcRow_(vc, month, (!vc.closed && !vc.frozen && !vc.close?.closed && vc.source !== 'db_close' && month === curMonth() && S.liveApplied && S.live) ? S.live : null);
    if (sig && sig !== S.calcSig) { S.calcSig = sig; S.core = null; }
    S.calcApplied = !!sig;
    return !!sig;
  }
  /* 마감된 달 표시 — 히어로 위에 한 줄 */
  function closeWhen_(v){ const s = String(v || '').replace('T', ' '); return s ? s.slice(5, 16) : ''; }
  function paintCloseBadge_(){
    const st = S.close; if (!st || !st.closed || !S.root) return;
    const hero = S.root.querySelector('.hero-left'); if (!hero || hero.querySelector('.mv-close-tag')) return;
    const d = document.createElement('div');
    d.className = 'hero-meta mv-close-tag';
    d.textContent = '마감 완료' + (closeWhen_(st.closedAt) ? ' · ' + closeWhen_(st.closedAt) : '') + (st.profitAtClose !== null && st.profitAtClose !== undefined ? ' · ' + formatWonClient_(st.profitAtClose) + ' 고정' : '');
    hero.appendChild(d);
  }

  /* 고가 장기 재고 '본 것' 기록 — 중고 탭에서 본 기기는 월간 체크에서 접는다 */
  const SEEN_HS_KEY = 'yes-monthly-seen-hs';
  function seenHs(){ try { return JSON.parse(localStorage.getItem(SEEN_HS_KEY) || '{}') || {}; } catch (_) { return {}; } }
  function markHsSeen(list){ try { const s = seenHs(); (list || []).forEach(x => { if (x && x.id) s[x.id] = 1; }); localStorage.setItem(SEEN_HS_KEY, JSON.stringify(s)); } catch (_) {} }

  /* 평균 = 최근 3개월 (공백·전환·특수월 빼고 중고수익이 있는 달) */
  function recent3Avg(month){
    const T = S.data.tables['월별요약_표준'] || [];
    const list = [];
    T.forEach(r => {
      const m = normMonth(r['월']); if (!m || m >= month) return;
      const inc = String(r['통계포함'] || '').trim().toUpperCase(); if (inc === 'N' || inc === 'FALSE' || inc === '제외') return;
      const st = [r['데이터구분'], r['메모'], r['검산상태'], r['표준화상태'], r['데이터출처']].join(' ');
      if (/공백|전환|테스트|철거|특수월|특수/.test(st)) return;
      const used = n_(r['중고수익']); if (!used) return;
      list.push({ m, used });
    });
    list.sort((a, b) => a.m < b.m ? -1 : 1);
    const last = list.slice(-3);
    if (last.length < 3) return null;
    return { avg: roundWon_(last.reduce((s, x) => s + x.used, 0) / 3), from: last[0].m, to: last[2].m };
  }
  function daysIn(m){ return new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0).getDate(); }

  /* 중고 탭: 이번 달은 '지난달 같은 일수' 비교, 평균은 최근 3개월 */
  function tweakUsedData(d, d0, a){
    const av = recent3Avg(d0.month);
    if (av) {
      d.usedPastAverage = av.avg; d.usedPastAverageText = formatWon_(av.avg);
      d.usedPastBasisText = av.from + '~' + av.to + ' · 최근 3개월';
      const cur = n_(d.usedTotal);
      const base = d0.isCur ? av.avg * (Number(kstYmd(new Date()).slice(8, 10)) / daysIn(d0.month)) : av.avg;
      const ratio = base ? cur / Math.abs(base) : 0;
      d.usedPastFlowText = !base ? '기준 부족' : (ratio >= 1.1 ? '평균보다 좋음' : (ratio <= 0.9 ? '평균보다 낮음' : '평균권'));
    }
    if (d0.isCur && a && a.compare && a.compare.prev) {
      const c = a.compare, diff = n_(c.cur.total) - n_(c.prev.total), prev = n_(c.prev.total);
      d.usedDiff = diff; d.usedDiffText = formatSignedWon_(diff);
      d.usedDiffRateText = prev ? ((diff >= 0 ? '+' : '') + (Math.round(diff / Math.abs(prev) * 1000) / 10).toFixed(1) + '%') : '';
      d.__sameDays = c.upto;
    }
    return d;
  }
  /* ---------- 오늘(KST) 판매·매입 (2026-12-06 종훈 님 요청 · 예스매장 전달) ----------
     중고 탭 맨 위에서 오늘 숫자만 바로 보이게 한다. 이번 달 화면에서만 그린다.
     기준은 원장 정본(used_live_month_summary)과 같다:
       · 오늘 판매 = status '판매완료' & sold_date=오늘 + 반품 기록 중 orig_sold_date=오늘(원판매)
         마진 = margin_sheet(시트 '마진' 칸) 있으면 그 값, 없으면 sold_price − buy_price
       · 오늘 매입 = in_date=오늘 & status가 매입취소·반품·숨김·폐기가 아닌 것, buy_price 합계
       · 오늘 반품 환수 = used_t2_returns return_date=오늘 recovered */
  const TODAY_BUY_SKIP = ['매입취소', '반품', '숨김', '폐기'];
  function usedTodayStats_(){
    const today = kstYmd(new Date());
    const t = { today, soldCount: 0, soldAmount: 0, margin: 0, buyCount: 0, buyAmount: 0, recovered: 0 };
    (S.usedItems || []).forEach(r => {
      const st = String(r.status || '').trim();
      if (st === '판매완료' && String(r.sold_date || '').slice(0, 10) === today) {
        t.soldCount++;
        t.soldAmount += n_(r.sold_price);
        t.margin += (r.margin_sheet !== null && r.margin_sheet !== undefined && r.margin_sheet !== '')
          ? n_(r.margin_sheet) : (n_(r.sold_price) - n_(r.buy_price));
      }
      if (String(r.in_date || '').slice(0, 10) === today && TODAY_BUY_SKIP.indexOf(st) < 0) {
        t.buyCount++; t.buyAmount += n_(r.buy_price);
      }
    });
    (S.usedReturns || []).forEach(x => {
      if (!x) return;
      if (String(x.orig_sold_date || '').slice(0, 10) === today) {
        t.soldCount++; t.soldAmount += n_(x.sold_price); t.margin += n_(x.sold_price) - n_(x.buy_price);
      }
      if (String(x.return_date || '').slice(0, 10) === today) t.recovered += n_(x.recovered);
    });
    return t;
  }
  function usedTodayHtml_(){
    if (!S.usedItems || !S.usedItems.length) return '';   /* 원장 자료가 없으면 숫자를 만들지 않는다 */
    const t = usedTodayStats_();
    const dayLab = Number(t.today.slice(5, 7)) + '/' + Number(t.today.slice(8, 10));
    const mCls = t.margin > 0 ? ' pos' : (t.margin < 0 ? ' neg' : '');
    const mTxt = (t.margin > 0 ? '+' : '') + formatWonClient_(t.margin);
    return '<section class="used-section used-today">' +
      '<div class="used-section-head"><div><div class="used-section-title">오늘</div>' +
      '<div class="used-section-sub">' + dayLab + ' · 한국시간 · 원장 실시간</div></div></div>' +
      '<div class="used-today-grid">' +
        '<div class="used-today-item"><div class="used-today-label">오늘 판매</div>' +
          '<div class="used-today-value">' + t.soldCount + '대</div>' +
          '<div class="used-today-note">판매 ' + formatWonClient_(t.soldAmount) + '</div>' +
          '<div class="used-today-note">마진 <b class="used-today-margin' + mCls + '">' + mTxt + '</b></div></div>' +
        '<div class="used-today-item"><div class="used-today-label">오늘 매입</div>' +
          '<div class="used-today-value">' + t.buyCount + '대</div>' +
          '<div class="used-today-note">매입 ' + formatWonClient_(t.buyAmount) + '</div></div>' +
      '</div>' +
      (t.recovered ? '<div class="used-today-foot">오늘 반품 환수 -' + formatWonClient_(t.recovered) + '</div>' : '') +
      '</section>';
  }
  function afterUsedRender(d, core){
    /* 이번 달 반품·교환 환수가 있으면 요약 줄에 한 칸 더(중고폰 + 현금 − 환수 = 합계가 맞게) */
    if (S.liveApplied && S.live && n_(S.live.return_recovered) && d.month === curMonth()) { const sb = S.root.querySelector('.used-profit-sub'); if (sb) sb.innerHTML = sb.innerHTML.replace(/(현금 [^·<]+)/, '$1 · 반품 환수 -' + formatWonClient_(n_(S.live.return_recovered)) + ' '); }
    if (d.__sameDays) S.root.querySelectorAll('.used-past-label').forEach(el => { if (el.textContent.trim() === '전월대비') el.textContent = '지난달 1~' + d.__sameDays + '일 대비'; });
    const sub = S.root.querySelector('.used-past-card .used-section-sub'); if (sub && d.__sameDays) sub.textContent = '지난달 같은 기간 · 최근 3개월 평균 · 매입차이';
    else if (sub) sub.textContent = '전월 · 최근 3개월 평균 · 매입차이';
    const tg = S.root.querySelector('[data-hs-toggle]');
    if (tg) { const total = S.root.querySelectorAll('.used-hs-item').length; tg.addEventListener('click', () => { const open = tg.dataset.open === '1'; S.root.querySelectorAll('.used-hs-item.more').forEach(el => { el.hidden = open; }); tg.dataset.open = open ? '' : '1'; tg.textContent = open ? '전체 ' + total + '대 보기' : '접기'; }); }
    try { const hs = core.client.highStock(); if (hs && hs.all && hs.all.length) markHsSeen(hs.all); } catch (_) {}
    /* 오늘 판매·매입 — 이번 달 화면에서만, 히어로 바로 아래(2026-12-06) */
    if (d && d.month === curMonth() && !S.root.querySelector('.used-today')) {
      const hero = S.root.querySelector('.used-page .used-hero');
      const h = usedTodayHtml_();
      if (hero && h) hero.insertAdjacentHTML('afterend', h);
    }
  }

  /* 손익 탭: 이달 고정비 입력 전이면 '예정(지난달 기준)'으로 따로 표시하고 회수율은 숨긴다 + 하루치 목표 */
  function afterProfitRender(d0){
    const T = S.data.tables['월별요약_표준'] || [];
    const pm = prevMonthOf(d0.month), prev = findRow(T, pm), curRow = findRow(T, d0.month);
    const fixedNow = curRow ? Math.abs(n_(curRow['고정비용'])) : 0, varNow = curRow ? Math.abs(n_(curRow['변동지출'])) : 0;
    const bep = S.root.querySelector('.pf-bep');
    if (bep && !d0.period && !fixedNow && bep.querySelector('.pf-bep-note')) {
      const hd = bep.querySelector('.pf-bep-head span'); if (hd) hd.textContent = '고정비 예정 (지난달 기준)';
      bep.querySelectorAll('.pf-bep-track, .pf-bep-foot').forEach(el => { el.hidden = true; el.style.display = 'none'; });
      const nt = bep.querySelector('.pf-bep-note'); if (nt) nt.textContent = '이달 고정비 입력 전 · 순이익에는 안 들어감';
    }
    if (!prev || !d0.isCur) return;
    const pDays = daysIn(pm), day = Number(kstYmd(new Date()).slice(8, 10));
    const fDay = roundWon_(Math.abs(n_(prev['고정비용'])) / pDays), vDay = roundWon_(Math.abs(n_(prev['변동지출'])) / pDays);
    if (!fDay && !vDay) return;
    const box = document.createElement('div');
    box.className = 'pf-daily';
    const row = (name, perDay, actual) => '<div class="pf-daily-row"><span class="pf-daily-name">' + name + '</span><span class="pf-daily-per">하루 ' + formatWonClient_(perDay) + '</span><span class="pf-daily-cmp">' + day + '일까지 목표 ' + formatWonClient_(perDay * day) + ' · 실제 ' + formatWonClient_(actual) + '</span></div>';
    box.innerHTML = '<div class="pf-daily-head">하루치 목표 <em>' + pm.slice(5).replace(/^0/, '') + '월 기준</em></div>' + row('고정비', fDay, d0.period ? d0.period.amount : fixedNow) + row('변동비', vDay, varNow);
    const anchor = S.root.querySelector('.pf-mix') || bep;
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(box, anchor);
  }

  /* ---------- 코어 (월간 앱 원본 발췌 · monthly-core.js) ---------- */
  let coreLoading = null;
  function loadCoreScript(){
    if (window.YesMonthlyCore) return Promise.resolve();
    if (coreLoading) return coreLoading;
    coreLoading = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'monthly-core.js?v=' + VER; s.onload = () => ok(); s.onerror = () => { coreLoading = null; no(new Error('monthly-core.js 불러오기 실패')); }; document.head.appendChild(s); });
    return coreLoading;
  }
  // 월액과 마감 원본은 유지하고, 미마감 당월 화면에서만 누적액을 한 번 반올림한다.
  // 당월 고정비가 아직 입력 전(0원)이면 전달(지난달) 확정 고정비로 일할 추정한다 — 복사본 시트 행에만 반영, 원본·DB는 건드리지 않는다.
  function fixedPeriod_(month, row, today, closed, prevRow){
    if (closed || month !== today.slice(0,7) || !row) return null;
    const own = n_(row['고정비용']);
    const source = own ? 'own' : 'prev';
    const full = own ? Math.abs(own) : (prevRow ? Math.abs(n_(prevRow['고정비용'])) : 0);
    if (!full) return null;
    const day = Number(today.slice(8,10)), days = daysIn(month);
    const amount = roundWon_(full * day / days);
    const base = n_(row['이달순이익'] || row['표준순이익']);
    // 입력값 기준: 이달순이익에 월 고정비 전액이 이미 빠져 있어 전액을 더하고 누적액만 다시 뺀다.
    // 전달 기준 추정: 이달순이익에 고정비가 아직 없으므로 누적액만 뺀다.
    const profit = source === 'own' ? base + full - amount : base - amount;
    const values = {
      '고정비용': amount, '이달순이익': profit, '표준순이익': profit, '기준일수': day,
      '일일비용': roundWon_((amount + Math.abs(n_(row['변동지출']))) / day)
    };
    return { month, day, days, full, amount, source, prevMonth: source === 'prev' ? prevMonthOf(month) : '', values };
  }
  function fixedPeriodLabel_(period){
    if (!period) return '';
    return period.source === 'prev'
      ? '고정비 전달 기준 일할 추정 (' + period.day + '/' + period.days + '일)'
      : '고정비 ' + period.day + '/' + period.days + '일 반영';
  }

  function displaySheets_(sheets, period){
    if (!period) return sheets;
    const key = '월별요약_표준', sheet = sheets[key], mi = sheet.headers.indexOf('월');
    const rows = sheet.rows.map(r => {
      if (normMonth(r[mi]) !== period.month) return r;
      const copy = r.slice();
      sheet.headers.forEach((k,i) => { if (Object.hasOwn(period.values,k)) copy[i] = period.values[k]; });
      return copy;
    });
    return { ...sheets, [key]: { ...sheet, rows } };
  }

  function fixedPeriodCard_(period){
    if (!period) return;
    const est = period.source === 'prev';
    const card = S.root.querySelector('#summary .stat-card:nth-child(3) .stat-meta');
    if (card) card.innerHTML = '월 ' + formatWon_(period.full) + '<div>' + (est ? '전달 기준 일할 추정 <span style="white-space:nowrap">(' + period.day + '/' + period.days + '일)</span>' : period.day + '일 / ' + period.days + '일 반영') + '</div>';
    const top = S.root.querySelector('#costTop .section-title');
    if (top) top.textContent += est ? ' · 이번 달 고정비 입력 전' : ' · 입력액 기준';
  }

  function fixedProfitNote_(d, period){
    if (!period) return;
    const est = period.source === 'prev';
    const label = S.root.querySelector('.pf-profit-label');
    if (label) label.textContent = monthName_(S.month) + '순이익 · ' + fixedPeriodLabel_(period);
    // 손익분기 기준선만 월 전액 기준으로 유지한다.
    const bep = S.root.querySelector('.pf-bep');
    if (!bep) return;
    const revenue = n_(d.postpaidTotal) + n_(d.usedTotal);
    const rate = Math.max(0, Math.min(1, revenue / period.full));
    const gap = period.full - revenue;
    const title = bep.querySelector('.pf-bep-head b'), bar = bep.querySelector('.pf-bep-track span'), foot = bep.querySelector('.pf-bep-foot');
    if (title && bar && foot) {
      title.textContent = formatWon_(period.full);
      bep.classList.toggle('over',gap <= 0);
      bar.style.width = (rate * 100) + '%';
      foot.innerHTML = gap <= 0 ? '<span class="pf-bep-rate">고정비 넘어 +' + formatWon_(-gap) + '</span>'
        : '<span class="pf-bep-rate">회수 ' + Math.round(rate*100) + '%</span><span class="pf-bep-left">남은 ' + formatWon_(gap) + '</span>';
    }
    if (est) {
      const hd = bep.querySelector('.pf-bep-head span'); if (hd) hd.textContent = '월 고정비 기준선 · ' + period.prevMonth + ' 전달값';
      let note = bep.querySelector('.pf-bep-note');
      if (!note) { note = document.createElement('div'); note.className = 'pf-bep-note'; bep.appendChild(note); }
      note.textContent = period.prevMonth + ' 확정 고정비 기준 일할 추정 (' + period.day + '/' + period.days + '일) · 이번 달 고정비 입력 전';
    }
  }

  function getCore(period){
    if (arguments.length) {
      const key = JSON.stringify(period);
      if (key !== S.periodKey) { S.core = null; S.periodKey = key; }
    }
    if (!S.core && window.YesMonthlyCore) S.core = window.YesMonthlyCore({ sheets: displaySheets_(S.raw, period), usedItems: S.usedItems, usedCash: S.usedCash, usedReturns: S.usedReturns, highAge: S.highAge, get seenHighStock(){ return seenHs(); }, root: S.root });
    return S.core;
  }
  /* 원본 화면의 onclick="openMore('x')" 를 그림자 DOM 안에서 동작하게 바꾼다 */
  function wireClicks(){
    const core = getCore(); if (!core) return;
    S.root.querySelectorAll('[onclick]').forEach(el => {
      const code = el.getAttribute('onclick') || ''; el.removeAttribute('onclick');
      const m = code.match(/openMore\('([A-Za-z]+)'\)/);
      if (m) el.addEventListener('click', (e) => { e.stopPropagation(); core.client.openMore(m[1]);
        if (m[1] === 'fixed' || m[1] === 'costAll') {
          const f = buildData(S.month)?.period;
          const body = S.root.getElementById('sheetBody');
          if (f && body) body.insertAdjacentHTML('afterbegin', f.source === 'prev'
            ? '<div class="fixed-note">' + f.prevMonth + ' 확정 고정비 ' + formatWon_(f.full) + ' 기준 ' + f.day + '/' + f.days + '일분 ' + formatWon_(f.amount) + ' 일할 추정 · 이번 달 고정비 입력 전</div>'
            : '<div class="fixed-note">월 고정비 ' + formatWon_(f.full) + ' 중 ' + f.day + '/' + f.days + '일분 ' + formatWon_(f.amount) + ' 반영 · 아래는 월 입력액</div>');
        } });
    });
  }

  /* ---------- 계산 (월간 앱 Code.gs 와 같은 순서) ---------- */
  function findRow(rows, month){ for (let i = 0; i < rows.length; i++) if (normMonth(rows[i]['월']) === month) return rows[i]; return null; }
  function lastRow(rows, month){ for (let i = rows.length - 1; i >= 0; i--) if (normMonth(rows[i]['월']) === month) return rows[i]; return null; }

  /* applyStandardManualOverrideToRow_ */
  function applyOverride(T, row, month){
    const base = Object.assign({}, row || {});
    const ov = lastRow(T['표준수정_수동입력'], month);
    if (!ov) return base;
    const en = String(ov['적용여부'] || '').trim().toUpperCase();
    if (en === 'N' || en === 'FALSE' || en === '미적용') return base;
    const fields = [];
    const ap = (ik, rk, abs) => { const raw = ov[ik]; if (raw === null || raw === undefined || String(raw).trim() === '') return; base[rk] = abs ? Math.abs(n_(raw)) : n_(raw); fields.push(rk); };
    ap('중고판매대수_수동', '중고판매대수', false); ap('중고판매금액_수동', '이달판매', true); ap('중고매입수량_수동', '중고매입수량', false);
    ap('중고매입금액_수동', '이달매입', true); ap('재고수량_수동', '재고수량', false); ap('재고원가_수동', '재고원가', true);
    if (fields.indexOf('중고판매대수') >= 0) base['총판매대수'] = n_(base['후불판매대수']) + n_(base['중고판매대수']);
    return base;
  }

  function buildData(month){
    const T = S.data.tables;
    let raw = findRow(T['월별요약_표준'], month);
    if (!raw && month === curMonth()) raw = { '월': month };
    if (!raw) return null;
    const baseRow = applyOverride(T, raw, month);
    const state = S.calc && S.calc.month === month ? S.calc.data : null;
    const snap = lastRow(T['월마감스냅샷'], month);
    const closed = state ? (state.closed || state.frozen || state.close?.closed || state.source === 'db_close' || state.source === 'frozen_row')
      : (S.close?.closed || /^(마감|마감완료|확정|closed)$/i.test(String(snap?.['마감상태'] || baseRow['마감상태'] || '').trim()));
    /* 당월 고정비가 아직 입력 전(0원)이면 지난달(전달) 확정 고정비로 일할 추정한다 */
    const prevForFixed = findRow(T['월별요약_표준'], prevMonthOf(month));
    const period = fixedPeriod_(month, baseRow, kstYmd(new Date()), closed, prevForFixed);
    const row = period ? { ...baseRow, ...period.values } : baseRow;
    const totalProfit = n_(row['이달순이익'] || row['표준순이익']);
    const postpaidTotal = n_(row['후불수익']);
    const usedTotal = n_(row['중고수익']);
    const fixedExpense = Math.abs(n_(row['고정비용']));
    const variableExpense = Math.abs(n_(row['변동지출']));
    const postpaidCount = n_(row['후불판매대수']);
    const usedCount = n_(row['중고판매대수']);
    const isCur = month === curMonth();
    const basis = isCur ? Math.max(1, Number(kstYmd(new Date()).slice(8, 10)) || 1) : 0;
    const dailySales = basis > 0 ? roundWon_((postpaidTotal + usedTotal) / basis) : n_(row['일일수익']);
    const dailyCost = basis > 0 ? roundWon_((fixedExpense + variableExpense) / basis) : n_(row['일일비용']);
    /* 전월 대비 (getStandardMonthlyActualProfitCompare_) */
    const pm = prevMonthOf(month);
    const prevRaw = findRow(T['월별요약_표준'], pm);
    let diff = 0;
    if (prevRaw) { const pr = applyOverride(T, prevRaw, pm); diff = totalProfit - n_(pr['이달순이익'] || pr['표준순이익']); }
    /* 월마감 상태 (getMonthCloseStatus_) */
    const cl = lastRow(T['월마감스냅샷'], month);
    const closeStatus = cl ? { status: String(cl['마감상태'] || '').trim() || '미마감', totalProfit: n_(cl['당월순익']) } : { status: '미마감', totalProfit: 0 };
    /* 중고 동기화 시각 (중고앱연동 · 동기화시간) */
    const ul = findRow(T['중고앱연동'], month);
    let syncTime = '';
    if (ul) { const d = toDate(ul['동기화시간']); if (d) { const k = kst(d); syncTime = k.m + '/' + k.d + ' ' + k.hh + ':' + k.mi + ':' + k.ss; } }
    /* 후불 최종 입력일 (저장로그 · 이번 달만) */
    let postpaidLastInput = '';
    if (isCur) {
      const L = T['저장로그'];
      for (let i = L.length - 1; i >= 0; i--) {
        const r = L[i];
        if (normMonth(r['월']) !== month || String(r['입력그룹'] || '').trim() !== '후불') continue;
        const res = String(r['결과'] || '').trim(); if (res && res !== '성공') continue;
        const d = toDate(r['저장시간']); if (d) { postpaidLastInput = kstYmd(d); break; }
      }
    }
    return {
      month, isCur, period, totalProfit, totalProfitText: formatWon_(totalProfit), profitDiff: diff, profitDiffText: formatSignedWon_(diff),
      postpaidTotal, postpaidTotalText: formatWon_(postpaidTotal), usedTotal, usedTotalText: formatWon_(usedTotal), usedLinkMissing: false,
      fixedExpenseText: formatWon_(fixedExpense), variableExpenseText: formatWon_(variableExpense),
      postpaidCount, usedCashIncome: row['현금매출합계'] === '' ? null : row['현금매출합계'],
      postpaidCountText: postpaidCount + '대', usedCountText: usedCount + '대',
      dailyProfitText: formatWon_(dailySales), dailyCostText: formatWon_(dailyCost),
      monthCloseStatus: closeStatus, syncTime, postpaidLastInput
    };
  }

  /* ---------- 화면 ---------- */
  function recordDiffLine(d){
    const st = d.monthCloseStatus || {};
    if (st.status !== '기록') return '';
    const diff = Math.round((Number(d.totalProfit) || 0) - (Number(st.totalProfit) || 0));
    if (!diff) return '';
    return '<div class="hero-meta">기록 대비 ' + (diff > 0 ? '+' : '-') + formatWonClient_(Math.abs(diff)) + '</div>';
  }
  /* 상단 바에 쓸 한 줄 상태 — 상단 줄 통합(2026-12-04) 뒤로는 `월간` 옆 작은 배지에 short 만,
     전체 설명은 text 로 두고 title 에 붙인다. */
  function topLine(d){
    if (d.isCur) {
      const at = S.data.runAt ? new Date(S.data.runAt) : null;
      const closed = !!(S.close && S.close.closed);
      /* 12/18: 시트 백업(월간 DB복사)은 밤 23시~아침 9시(KST)에 쉼 → 그 사이(9:40까지)는 '30분 넘게' 경고를 안 띄움 */
      const quietNow = (() => { const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).replace(':', '')); return h >= 2300 || h < 940; })();
      const bk = at ? (() => { const k = kst(at); return '시트 백업 ' + k.hh + ':' + k.mi + ((Date.now() - at.getTime()) > 30 * 60 * 1000 && !quietNow ? ' · 30분 넘게 백업 안 됨' : ''); })() : '시트 백업 기록 없음';
      if (closed) {
        const st = S.close;
        return { text: '마감 완료' + (closeWhen_(st.closedAt) ? ' · ' + closeWhen_(st.closedAt) : '') + (st.profitAtClose !== null && st.profitAtClose !== undefined ? ' · ' + formatWonClient_(st.profitAtClose) + ' 고정' : '') + ' · ' + bk, short: '마감', tone: 'mute' };
      }
      /* 3단계부터 이번 달은 DB 실시간(monthly_calc). 시트 복사본은 백업·과거자료라 늦어도 숫자는 맞다. */
      return {
        text: 'DB 실시간' + (S.calcApplied ? ' · 바로 반영' : '') + ' · ' + bk + (S.liveApplied ? ' · 중고 DB 바로' : (S.liveErr ? ' · 중고 DB 못 읽음(시트 값)' : '')) + (S.retFail ? ' · 반품 반영 못 함' : '') + (d.postpaidLastInput ? ' · 후불 입력 ' + nowMdV49_(d.postpaidLastInput) : ''),
        short: '실시간',
        tone: at && (Date.now() - at.getTime()) > 30 * 60 * 1000 ? 'warn' : 'ok'
      };
    }
    if (S.close && S.close.closed) {
      const st = S.close;
      const dv = (st.diff !== null && st.diff !== undefined && Number(st.diff)) ? ' · 지금 계산과 ' + nowSignedV49_(st.diff) : '';
      return { text: '마감 완료' + (closeWhen_(st.closedAt) ? ' · ' + closeWhen_(st.closedAt) : '') + (st.profitAtClose !== null && st.profitAtClose !== undefined ? ' · ' + formatWonClient_(st.profitAtClose) : '') + dv, short: '마감', tone: 'mute' };
    }
    const t = rangeType_(d.month);
    const nowText = formatTopSyncTime_(new Date().toString());
    if (t === 'real') return { text: nowText ? '화면 데이터: ' + nowText + ' · 확정완료' : '화면 데이터: 확정완료', short: '확정', tone: 'mute' };
    if (t === 'blank') return { text: '공백구간 · 통계 제외', short: '제외', tone: 'mute' };
    if (t === 'transition') return { text: nowText ? '화면 데이터: ' + nowText + ' · 확인완료' : '화면 데이터: 확인완료', short: '확인', tone: 'mute' };
    const timeText = formatTopSyncTime_(d.syncTime);
    if (!timeText) return { text: '중고 동기화 기록 없음', short: '기록 없음', tone: 'mute' };
    const stale = isTopSyncStale_(d.syncTime);
    return { text: '중고 동기화: ' + timeText + ' · ' + (stale ? '지연' : '성공'), short: stale ? '지연' : '성공', tone: stale ? 'warn' : 'mute' };
  }

  /* ---------- 상단 바 (게시판 상단 `월간` 줄에 한 줄로 붙는다) ---------- */
  const CHEV_L = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="m14.5 6-6 6 6 6"/></svg>';
  const CHEV_R = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="m9.5 6 6 6-6 6"/></svg>';

  function paintNav(d){
    paintTabs();
    const el = S.navEl;
    const months = S.months || [];
    const i = months.indexOf(S.month);
    const cur = curMonth();
    if (el) {
      const opts = months.map(m => '<option value="' + escapeAttr(m) + '"' + (m === S.month ? ' selected' : '') + '>' + escapeHtml(m) + '</option>').join('');
      el.innerHTML =
        '<div class="navm-pill">' +
          '<button type="button" class="navm-step" data-step="-1" aria-label="이전 달"' + (i <= 0 ? ' disabled' : '') + '>' + CHEV_L + '</button>' +
          '<span class="navm-pick"><span class="navm-txt">' + escapeHtml(S.month || '—') + '</span>' +
            '<select class="navm-sel" aria-label="월 선택">' + opts + '</select></span>' +
          '<button type="button" class="navm-step" data-step="1" aria-label="다음 달"' + (i >= months.length - 1 ? ' disabled' : '') + '>' + CHEV_R + '</button>' +
        '</div>' +
        (S.month && S.month !== cur ? '<button type="button" class="navm-today">이번 달로</button>' : '');
      el.querySelectorAll('.navm-step').forEach(b => b.addEventListener('click', () => step(Number(b.dataset.step))));
      const sel = el.querySelector('.navm-sel');
      if (sel) sel.addEventListener('change', () => go(sel.value));
      const td = el.querySelector('.navm-today');
      if (td) td.addEventListener('click', () => go(cur));
    }
    /* 2026-12-07: 폰에서는 `이번 달로`를 탭 줄 아래 아주 얇은 줄로 내려 탭·연월 한 줄을 건드리지 않는다.
       (넓은 화면은 위 알약 옆 버튼 그대로 — 아래 줄은 CSS 로 숨김) */
    const tl = S.todayEl;
    if (tl) {
      const need = !!(S.month && S.month !== cur);
      tl.innerHTML = need ? '<button type="button" class="navm-today">이번 달로</button>' : '';
      tl.hidden = !need;
      const tb = tl.querySelector('.navm-today');
      if (tb) tb.addEventListener('click', () => go(cur));
    }
    /* 2026-12-07 종훈 님 지시: 상단 `● 실시간` 배지는 없앴다 — 연월 선택기만 남긴다.
       바깥 줄 상태글은 관리 탭·종합 히어로의 마감 표시에 그대로 남아 있다. */
    /* monthly-core.js 가 `monthSelect` 값을 읽는다 — 화면에 안 보이게 두고 값만 맞춘다 */
    const hs = S.root && S.root.getElementById('monthSelect');
    if (hs && S.month) hs.value = S.month;
  }

  /* 2026-12-04: 상단 두 줄(`월간/메뉴` + `최신 확인/월 선택`)을 게시판 상단 바 한 줄로 합쳤다.
     그림자 DOM 안의 상단 바는 없어졌고, 월 선택은 S.navEl(paintNav)·소제목 탭은 S.tabsEl(paintTabs) 에 그린다. */
  function shell(inner){
    const months = S.data ? S.months : [];
    const opts = months.map(m => '<option value="' + escapeAttr(m) + '"' + (m === S.month ? ' selected' : '') + '>' + escapeHtml(m) + '</option>').join('');
    return '<div class="app">' +
      /* monthly-core.js 가 monthSelect 값을 읽는다 — 보이지 않게 두고 paintNav 가 값을 맞춘다 */
      '<div class="mv-months-hidden" hidden><select id="monthSelect">' + opts + '</select></div>' +
      menuHtml() + '<main class="safe" id="content">' + inner + '</main>' +
      '<div class="sheet-backdrop" id="moreSheet"><div class="sheet-panel"><div class="sheet-head"><div class="sheet-title" id="sheetTitle">상세</div><button class="sheet-close" type="button" id="mv-sheet-close">×</button></div><div class="sheet-body" id="sheetBody"></div><div class="sheet-help" id="sheetHelp" style="display:none"></div></div></div>' +
      '</div>';
  }

  /* 메뉴 칩 — 종합·중고·손익·입력·관리 (관리 = 월 마감, 2026-12-06 3단계에서 열었다) */
  const TABS = [
    { k: 'home', t: '종합', i: '<path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1v-9.5Z"/>' },
    { k: 'used', t: '중고', i: '<path d="M8 2.75h6.5A2.75 2.75 0 0 1 17.25 5.5v13A2.75 2.75 0 0 1 14.5 21.25H8A2.75 2.75 0 0 1 5.25 18.5v-13A2.75 2.75 0 0 1 8 2.75Zm3.25 15.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"/>' },
    { k: 'profit', t: '손익', i: '<path d="M5 20V10h3v10H5Zm5.5 0V4h3v16h-3ZM16 20v-7h3v7h-3Z"/>' },
    { k: 'input', t: '입력', i: '<path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6V5Z"/>' },
    { k: 'manage', t: '관리', i: '<path d="M6 10.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Zm6 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Zm6 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Z"/>' }
  ];
  /* 2026-12-04: 큰 사각 아이콘 타일 → 게시판 `빠른 메뉴` 칩과 같은 1줄 칩 바.
     아이콘은 작게 곁들이고, 활성은 S27 네이비 채움 + 흰 글씨, 준비 중(입력·관리)은 연한 비활성 칩. */
  function menuHtml(){
    /* 2026-12-07 통일: 게시판이 상단 기본틀의 소제목 탭을 대신 그리면(paintTabs) 그림자 안 메뉴는 그리지 않는다 */
    if (S.tabsEl) return '';
    return '<nav class="mv-menu" aria-label="월간 메뉴">' + TABS.map(x => '<button type="button" class="mv-card' + (x.k === S.tab ? ' on' : '') + '" data-tab="' + x.k + '"' + (x.off ? ' disabled title="준비 중" aria-disabled="true"' : '') + ' aria-pressed="' + (x.k === S.tab) + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + x.i + '</svg><span>' + x.t + '</span></button>').join('') + '</nav>';
  }

  /* 게시판 상단 기본틀(5×2 그리드 아래)의 월간 소제목 탭 — 종합·중고·손익·+ 입력·관리 (2026-12-07)
     · app.js 가 넘긴 #nav-month-tabs 에 그린다. 글자·활성 표시는 게시판 `.pp-tab` 그대로. */
  function tabText_(x){ return x.k === 'input' ? '+ 입력' : x.t; }
  function selectTab_(k){
    if (!k || S.tab === k) return;
    S.tab = k;
    /* 탭을 바꾸면 새 화면 맨 위부터 (앞 탭에서 내려 둔 위치에 그대로 서 있던 문제) */
    try { window.scrollTo({ top: 0, behavior: 'auto' }); } catch (_) { window.scrollTo(0, 0); }
    renderMonth();
  }
  function paintTabs(){
    const el = S.tabsEl;
    if (!el) return;
    if (!el.__mvBound) {
      el.__mvBound = true;
      el.addEventListener('click', (e) => {
        const b = e.target && e.target.closest ? e.target.closest('[data-mtab]') : null;
        if (!b || !el.contains(b)) return;
        selectTab_(b.getAttribute('data-mtab'));
      });
    }
    el.innerHTML = TABS.map(x => '<button type="button" class="pp-tab' + (x.k === S.tab ? ' on' : '') + '" role="tab" aria-selected="' + (x.k === S.tab) + '" data-mtab="' + x.k + '"' + (x.off ? ' disabled aria-disabled="true"' : '') + '>' + escapeHtml(tabText_(x)) + '</button>').join('');
  }

  function paint(inner){
    if (!S.root) return;
    S.root.innerHTML = '<style>' + (S.css || '') + '</style>' + shell(inner);
    /* 월 선택은 게시판 상단 바에 있다(paintNav) — 여기 숨은 select 는 monthly-core.js 용으로 값만 받는다 */
    bindSwipe(S.root.getElementById('content'));
    S.root.querySelectorAll('.mv-card[data-tab]').forEach(b => b.addEventListener('click', () => {
      if (b.disabled) return;
      selectTab_(b.dataset.tab);
    }));
    const ms = S.root.getElementById('moreSheet'), mc = S.root.getElementById('mv-sheet-close');
    if (ms) ms.addEventListener('click', (e) => { if (e.target === ms) ms.classList.remove('open'); });
    if (mc) mc.addEventListener('click', () => ms.classList.remove('open'));
  }

  /* ---------- 월 이동 ---------- */
  function go(m){
    if (!m || !S.data || S.months.indexOf(m) < 0 || m === S.month) return;
    S.month = m; S.manual = m !== curMonth();
    renderMonth();
  }
  function step(dir){ const i = S.months.indexOf(S.month); if (i >= 0) go(S.months[i + dir]); }
  /* 폰: 본문을 옆으로 밀면 달 이동 (왼쪽으로 밀면 다음 달) */
  function bindSwipe(el){
    if (!el) return;
    let x0 = null, y0 = 0;
    el.addEventListener('touchstart', (e) => { const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; }, { passive: true });
    el.addEventListener('touchend', (e) => {
      if (x0 === null) return;
      const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
    }, { passive: true });
  }
  function visible(){ return !!(S.host && !S.host.hidden && document.visibilityState === 'visible'); }
  /* PC: 키보드 ← → 로 달 이동 (입력칸에 있을 때는 무시) */
  document.addEventListener('keydown', (e) => {
    if (!visible() || e.altKey || e.ctrlKey || e.metaKey) return;
    const src = e.composedPath()[0], tg = src && src.tagName;   // 그림자 화면 안의 입력칸도 알아본다
    if (tg === 'INPUT' || tg === 'TEXTAREA' || tg === 'SELECT' || (src && src.isContentEditable)) return;
    if (e.key === 'ArrowLeft') { step(-1); e.preventDefault(); }
    if (e.key === 'ArrowRight') { step(1); e.preventDefault(); }
  });
  /* 날짜가 바뀌었거나(1일이면 새 달) 오래 켜 둔 화면이면 다시 읽는다 */
  function tick(){
    if (!visible() || !S.data || goalTyping_()) return;   // 목표를 적는 중이면 다시 읽기를 미룬다
    if (kstYmd(new Date()) !== S.lastDay || Date.now() - S.at > 10 * 60 * 1000) load(true);
  }
  // 열려 있는 화면은 한국 자정에 갱신하고, 절전 중에는 복귀 시 tick으로 보완한다.
  function scheduleKstDay_(){
    const now = Date.now();
    const remaining = 86400000 - ((now + 9 * 3600000) % 86400000);
    setTimeout(() => { tick(); scheduleKstDay_(); }, remaining + 100);
  }
  scheduleKstDay_();
  document.addEventListener('visibilitychange', () => { tick(); if (visible() && S.data && Date.now() - G.at > 30 * 1000) loadGoals_(); });
  setInterval(tick, 60 * 1000);

  function loadingHtml(t){ return '<div class="loading"><div class="spinner"></div><div>' + escapeHtml(t || '대시보드 불러오는 중') + '</div></div>'; }

  /* ---------- [입력] 10초 메모 (2026-12-05, 종훈 승인 #124) ----------
     이번 달 후불 개통·현금지출을 '더하기'만 한다. 후불 개통·지출·고정비는 Supabase에 먼저 저장하고 1분 거울이 시트에 옮긴다. */
  const INPUT_API = 'https://script.google.com/macros/s/AKfycbwOiL-xv6WhMAZVY0dTYFu7iel3BC6hkzr6xfxvxEu4rprUi-HW_2uKU0pcoRcSxC63/exec';
  const EXP_CATS = [
    { t: '식대', s: '중고판매_월간', f: '식대' },
    /* 케이스·부자재(케이스액세서리)는 예스물류가 매일 18:30 그 달 누계로 덮어써서 여기서 더하면 지워짐(#110 448) — 3단계 전까지 예스물류만 입력 */
    { t: '매장용품', s: '중고판매_월간', f: '매장용품' },
    { t: '가개통', s: '후불판매_월간', f: '가개통' },
    { t: '보증보험', s: '중고판매_월간', f: '보증보험' },
    { t: '기타', s: '중고판매_월간', f: '기타비용' }
  ];
  /* 2026-12-06 1단계: 고정비·변동지출은 Supabase에 먼저 저장(DB-first)하고 1분 거울이 시트에 옮긴다.
     - monthly_input_state(로그인 멤버) = 지금 값·프리필·대기 건수·즉시 재계산 손익
     - monthly_input_apply = 저장(요청번호 중복 방지·이번 달만), 실패하면 기존 중계 경로로 넘어간다
     - 후불 개통(판매댓수·순이익세후)도 2단계에서 같은 DB 경로(postpaid_add)로 더한다 */
  const IN = { cat: 0, busy: false, msg: '', err: '', dbi: null };
  async function inputRpc_(fn, args){
    const { data } = await S.db.auth.getSession();
    const tok = data && data.session && data.session.access_token;
    if (!tok) throw Error('로그인이 필요해');
    const r = await S.db.rpc(fn, args);
    if (r && r.error) throw Error(String((r.error && (r.error.message || r.error.details)) || r.error));
    return r ? r.data : null;
  }
  function inputStateFromRpc_(st){
    if (!st || !Array.isArray(st.fixed) || st.fixed.length !== FIXED_FIELDS_V58.length) throw Error('저장 함수 응답을 확인해 줘');
    const form = { month: st.month, revision: String(st.revision || ''),
      items: st.fixed.map(x => ({ sourceField: x.sourceField, label: x.label, currentValue: String(x.amount), value: String(x.amount), prefilled: !!x.prefilled, sourceMonth: x.sourceMonth || st.month, source: x.source })) };
    IN.dbi = { state: st, at: Date.now() };
    return form;
  }
  function dbiPendingText_(){
    const st = IN.dbi && IN.dbi.state; if (!st) return '';
    const p = Number(st.pending || 0);
    const lm = st.last_mirrored_at ? toDate(st.last_mirrored_at) : null;
    if (p > 0) return '· 시트 반영 대기 ' + p + '건';
    if (lm) { const k = kst(lm); return '· 시트 반영됨 ' + k.hh + ':' + k.mi; }
    return '';
  }
  function mirrorStatusText_(){
    const st = IN.dbi && IN.dbi.state; if (!st) return '';
    const p = Number(st.pending || 0);
    const lm = st.last_mirrored_at ? toDate(st.last_mirrored_at) : null;
    if (p > 0) return '시트 반영 대기 ' + p + '건' + (lm ? ' · 최근 ' + kst(lm).hh + ':' + kst(lm).mi : '');
    if (lm) return '시트 반영됨 · 최근 ' + kst(lm).hh + ':' + kst(lm).mi;
    return '시트 반영 대기 없음';
  }

  /* 고정비 8칸 — 순서는 시트 `후불판매_월간` 열 순서(월세·관리비·세무사·세콤·자동이체·이자·건강보험·국민연금) */
  const FIXED_FIELDS_V58 = ['월세','관리비','세무사','세콤','자동이체','이자','건강보험','국민연금'];
  const FI = { month:'',form:null,draft:null,attempted:false,loading:false,msg:'',err:'',conflict:false,pending:null };
  function resetFixedMonthV58_(){
    if(FI.month===curMonth())return;
    Object.assign(FI,{month:curMonth(),form:null,draft:null,attempted:false,loading:false,msg:'',err:'',conflict:false,pending:null});
  }
  function parseFixedAmountV58_(v){
    const s=String(v===null||v===undefined?'':v).trim().replace(/,/g,'');
    if(!/^\d+$/.test(s))return null;
    const n=Number(s);return Number.isSafeInteger(n)&&n<=50000000?n:null;
  }
  function fixedDraftV58_(form){
    const out={};
    FIXED_FIELDS_V58.forEach(f=>{const it=form.items.find(x=>x.sourceField===f);const v=it.value;
      out[f]=v===null||v===undefined||v===''?'':String(Math.abs(Number(v)));});
    return out;
  }
  function validateFixedFormV58_(form){
    if(!form||form.month!==FI.month||!/^[a-f0-9]{32,64}$/.test(form.revision||'')||!Array.isArray(form.items)||form.items.length!==FIXED_FIELDS_V58.length)throw Error('고정비 응답을 확인해 줘');
    if(new Set(form.items.map(x=>x.sourceField)).size!==FIXED_FIELDS_V58.length||FIXED_FIELDS_V58.some(f=>!form.items.some(x=>x.sourceField===f)))throw Error('고정비 '+FIXED_FIELDS_V58.length+'개를 불러오지 못했어');
    return form;
  }
  function fixedTotalV58_(){return FIXED_FIELDS_V58.reduce((sum,f)=>sum+(parseFixedAmountV58_(FI.draft&&FI.draft[f])||0),0);}
  function fixedHtmlV58_(){
    resetFixedMonthV58_();
    const disabled=IN.busy||FI.loading||!FI.form;
    /* 이번 달 저장값은 라벨을 붙이지 않는다(8줄 모두 같은 말이라 잡음) — 손볼 칸만 작은 배지로 표시 */
    const rows=FIXED_FIELDS_V58.map(f=>{
      const it=FI.form&&FI.form.items.find(x=>x.sourceField===f);
      const tag=!it?'':(it.prefilled?'<small class="prefill" title="지난달 '+escapeAttr(it.sourceMonth)+' 값으로 채움">지난달</small>':((it.currentValue===''||it.currentValue===null)?'<small>입력 전</small>':''));
      const value=FI.draft&&FI.draft[f]!==undefined?FI.draft[f]:'';
      const shown=value===''?'':Number(String(value).replace(/[^0-9]/g,'')||0).toLocaleString('ko-KR');
      return '<label class="fixed-row"><span class="fixed-label">'+escapeHtml(f)+tag+'</span><span class="fixed-value"><input class="in-money fixed-money" data-fixed-field="'+escapeAttr(f)+'" aria-label="고정비 '+escapeAttr(f)+'" inputmode="numeric" autocomplete="off" placeholder="금액" value="'+escapeAttr(shown)+'"'+(disabled?' disabled':'')+'><span>원</span></span></label>';
    }).join('');
    return '<section class="section in-card fixed-card"><div class="section-head"><div class="section-title">고정비용</div><div class="in-sum" id="fixed-total">합계 '+formatWonClient_(fixedTotalV58_())+'</div></div>'+rows+
      '<div class="fixed-note">월 전체 금액을 입력해 줘. 종합·손익에는 오늘까지 일할 반영해. 빈칸은 지난달 값으로 채웠어.</div>'+
      '<div class="fixed-actions"><button type="button" class="in-go" id="fixed-save"'+(disabled||FI.conflict?' disabled':'')+'>저장</button><button type="button" class="fixed-reload" id="fixed-reload"'+(IN.busy||FI.loading?' disabled':'')+'>최신 값 불러오기</button></div>'+
      '<div class="fixed-status'+(FI.err?' err':'')+'" role="status" id="fixed-status">'+escapeHtml(FI.err||FI.msg||(FI.loading?'고정비를 불러오는 중…':''))+'</div></section>';
  }
  function setInputBusyV58_(busy){
    IN.busy=busy;
    const R=S.root;if(!R)return;
    R.querySelectorAll('.in-go,.fixed-reload,.fixed-money').forEach(el=>{el.disabled=busy;});
    const save=R.getElementById('fixed-save');if(save)save.disabled=busy||!FI.form||FI.conflict;
    R.querySelectorAll('.fixed-money').forEach(el=>{el.disabled=busy||!FI.form;});
    /* 2026-12-13: 후불·지출 카드는 상태(monthly_input_state)를 불러온 뒤에만 저장할 수 있다 */
    const has=!!(IN.dbi&&IN.dbi.state);
    const ppSave=R.getElementById('pp-save');if(ppSave)ppSave.disabled=busy||!has;
    const exSave=R.getElementById('ex-save');if(exSave)exSave.disabled=busy||!has;
    R.querySelectorAll('.set-money').forEach(el=>{el.disabled=busy||!has;});
  }
  function fixedMessageV58_(msg,err){
    FI.msg=msg||'';FI.err=err||'';
    const el=S.root&&S.root.getElementById('fixed-status');if(el){el.textContent=FI.err||FI.msg;el.className='fixed-status'+(FI.err?' err':'');}
  }
  async function postFixedV58_(body){
    const {data}=await S.db.auth.getSession();
    const token=data&&data.session&&data.session.access_token;
    if(!token)throw Error('로그인이 필요해');
    const r=await fetch(INPUT_API,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(Object.assign({},body,{token}))});
    if(!r.ok)throw Error('연결을 확인해 줘. 같은 요청으로 다시 시도할 수 있어');
    return r.json();
  }
  async function getFixedV58_(explicit){
    if(IN.busy||FI.loading)return;
    resetFixedMonthV58_();
    const month=FI.month;FI.attempted=true;FI.loading=true;setInputBusyV58_(true);fixedMessageV58_('고정비를 불러오는 중…','');
    try{
      let form=null, dbErr=null;
      try{ form=inputStateFromRpc_(await inputRpc_('monthly_input_state',{p_month:month})); FI.src='db'; }
      catch(e){ dbErr=e; }
      if(!form){
        const j=await postFixedV58_({mode:'fixed_get',month});
        if(!j||j.status!=='success')throw Error((j&&j.message)||(dbErr&&dbErr.message)||'고정비를 불러오지 못했어');
        form=j.form; FI.src='sheet';
      }
      if(month!==curMonth())throw Error('달이 바뀌었어. 다시 불러줘');
      FI.form=validateFixedFormV58_(form);
      if(explicit||!FI.draft)FI.draft=fixedDraftV58_(FI.form);
      FI.pending=null;FI.conflict=false;FI.msg='';FI.err='';
    }catch(e){fixedMessageV58_('',e.message||String(e));}
    finally{FI.loading=false;setInputBusyV58_(false);if(S.tab==='input')renderInput();}
  }
  async function saveFixedV58_(){
    if(IN.busy||FI.loading)return;
    if(!FI.form||FI.month!==curMonth()){fixedMessageV58_('','최신 고정비를 먼저 불러줘');return;}
    if(FI.conflict){fixedMessageV58_('','다른 곳에서 값이 바뀌었어. 최신 값 불러오기를 눌러줘');return;}
    const values={};
    for(const f of FIXED_FIELDS_V58){const n=parseFixedAmountV58_(FI.draft&&FI.draft[f]);if(n===null){fixedMessageV58_('',f+' 금액을 0원 이상 원 단위로 넣어줘. 빈칸은 저장할 수 없어');return;}values[f]=n;}
    /* DB-first: Supabase에 먼저 넣고 1분 거울이 시트로 옮긴다 */
    if(FI.src!=='sheet'){
      setInputBusyV58_(true);fixedMessageV58_('저장 중…','');
      try{
        const reqId='f'+Date.now().toString(36)+Math.random().toString(36).slice(2,10);
        const j=await inputRpc_('monthly_input_apply',{p:{month:FI.month,kind:'fixed_set',req_id:reqId,expectedRevision:FI.form.revision,values}});
        FI.form=validateFixedFormV58_(inputStateFromRpc_((j&&j.state)||null));FI.draft=fixedDraftV58_(FI.form);FI.pending=null;FI.conflict=false;
        FI.msg='고정비 저장됐어 '+dbiPendingText_();FI.err='';
      }catch(e){
        const ms=String((e&&e.message)||e);
        if(/바뀌었어|최신 값/.test(ms))FI.conflict=true;
        fixedMessageV58_('',ms);
      }finally{setInputBusyV58_(false);if(S.tab==='input')renderInput();await load(true);}
      return;
    }
    const fingerprint=JSON.stringify([FI.month,FI.form.revision,values]);
    if(!FI.pending||FI.pending.fingerprint!==fingerprint)FI.pending={fingerprint,body:{mode:'fixed_set',month:FI.month,reqId:'f'+Date.now().toString(36)+Math.random().toString(36).slice(2,10),values,expectedRevision:FI.form.revision}};
    const pending=FI.pending;setInputBusyV58_(true);fixedMessageV58_('저장 중…','');let reload=false;
    try{
      const j=await postFixedV58_(pending.body);
      if(!j||j.status!=='success'){
        if(j&&['CONFLICT','REQUEST_CONFLICT','CONFIG_CHANGED'].includes(j.errorCode))FI.conflict=true;
        throw Error(j&&j.message||'저장 결과를 확인하지 못했어. 같은 요청으로 다시 시도할 수 있어');
      }
      if(j.needsReload||!j.form){FI.pending=null;FI.form=null;FI.conflict=true;FI.msg='시트 저장됨·최신 값 불러오기로 저장값을 확인해 줘';FI.err='';return;}
      FI.form=validateFixedFormV58_(j.form);FI.draft=fixedDraftV58_(FI.form);FI.pending=null;FI.conflict=false;
      const summaryWarn=j.standardMonthlyRefresh&&j.standardMonthlyRefresh.status==='error';
      FI.msg=j.verificationWarning|| (j.copied===true?(summaryWarn?'시트 저장됨·표준요약 확인 필요':'고정비 저장됐어'):'시트 저장됨·화면 복사 지연');FI.err='';
      reload=j.copied===true;
    }catch(e){fixedMessageV58_('',e.message||String(e));}
    finally{setInputBusyV58_(false);if(S.tab==='input')renderInput();}
    if(reload)await load(true);
  }
  function bindFixedV58_(){
    const R=S.root;
    R.querySelectorAll('[data-fixed-field]').forEach(el=>el.addEventListener('input',()=>{
      if(IN.busy)return;
      const digits=el.value.replace(/[^0-9]/g,''), shown=digits?Number(digits).toLocaleString('ko-KR'):'';
      if(el.value!==shown)el.value=shown;
      if(!FI.draft)FI.draft={};FI.draft[el.dataset.fixedField]=shown;
      const total=R.getElementById('fixed-total');if(total)total.textContent='합계 '+formatWonClient_(fixedTotalV58_());
    }));
    R.getElementById('fixed-save').addEventListener('click',saveFixedV58_);
    R.getElementById('fixed-reload').addEventListener('click',()=>getFixedV58_(true));
    if(!FI.attempted&&!FI.loading&&!IN.busy)getFixedV58_(false);
  }

  function renderInput(){
    const m = curMonth(), mm = Number(m.slice(5, 7));
    fillSetDrafts_(false);
    const mirror = IN.dbi && IN.dbi.state ? mirrorStatusText_() : '';
    const mirrorPending = !!(IN.dbi && IN.dbi.state && Number(IN.dbi.state.pending || 0) > 0);
    const pastHint = (S.month && S.month !== m) ? '<div class="in-hint">' + escapeHtml(S.month) + ' 화면이야 · 입력은 항상 이번 달(' + mm + '월)에 들어가</div>' : '';
    const closedHint = (S.close && S.close.closed && S.close.month === m) ? '<div class="in-hint">' + escapeHtml(m) + '은 마감됐어 · 입력하려면 <b>관리</b> 탭에서 마감을 먼저 풀어 줘</div>' : '';
    paint(
      closedHint + pastHint +
      postpaidSetHtml_(mm) +
      expenseSetHtml_() +
      fixedHtmlV58_() +
      (mirror ? '<div class="in-mirror page' + (mirrorPending ? ' pending' : '') + '"><span>' + escapeHtml(mirror) + '</span></div>' : '') +
      '<div class="in-msg' + (IN.err ? ' err' : '') + '" id="in-msg"' + (IN.msg || IN.err ? '' : ' hidden') + '>' + escapeHtml(IN.err || IN.msg) + '</div>');
    bindSetCards_();
    bindFixedV58_();
    setInputBusyV58_(IN.busy);
  }
  function showInMsg(msg, err){ IN.msg = msg || ''; IN.err = err || ''; const el = S.root && S.root.getElementById('in-msg'); if (el) { el.textContent = IN.err || IN.msg; el.className = 'in-msg' + (IN.err ? ' err' : ''); el.hidden = !(IN.err || IN.msg); } }

  /* ---------- 2026-12-13: 후불 개통·지출도 '총합 직접 입력' (종훈 요청) ----------
     - 후불 개통: [− 1대 +]·더하기 대신 판매댓수·순이익세후 두 칸에 이번 달 지금 값을 채우고, 고쳐서 저장하면 덮어쓴다.
     - 지출: 칩 선택·더하기 대신 5칸(식대·매장용품·가개통·보증보험·기타)을 한눈에 보여주고, 고쳐서 저장하면 덮어쓴다.
       (케이스·부자재는 예스물류가 넣는 칸이라 여기 없다.)
     - 저장은 DB 함수 monthly_input_apply kind='postpaid_set' / 'expense_set'. 두 종류 모두 expectedRevision 이 필수이고,
       상태 응답의 postpaid_revision·expense_revision 을 그대로 돌려준다(고정비 revision 은 고정비 8칸만 봐서 서로 막히지 않는다). */
  const EXP_SET = EXP_CATS.map(c => ({ sheet: c.s, field: c.f, label: c.t }));
  const PPS = { draft: null, dirty: false, loading: false, msg: '', err: '', month: '' };
  const EXS = { draft: null, dirty: false, loading: false, msg: '', err: '', month: '' };
  function setNum_(v){ return Number(String(v === null || v === undefined ? '' : v).replace(/[^0-9]/g, '')) || 0; }
  /* 빈칸은 0원. 정수가 아니거나 상한을 넘으면 null */
  function setParse_(v, max){
    const s = String(v === null || v === undefined ? '' : v).trim().replace(/,/g, '');
    if (s === '') return 0;
    if (!/^\d+$/.test(s)) return null;
    const n = Number(s);
    return Number.isSafeInteger(n) && n <= max ? n : null;
  }
  function resetSetMonth_(){
    const m = curMonth();
    if (PPS.month !== m) Object.assign(PPS, { draft: null, dirty: false, loading: false, msg: '', err: '', month: m });
    if (EXS.month !== m) Object.assign(EXS, { draft: null, dirty: false, loading: false, msg: '', err: '', month: m });
  }
  function postpaidSetValues_(){
    const st = IN.dbi && IN.dbi.state, rows = (st && Array.isArray(st.postpaid)) ? st.postpaid : [];
    const pick = f => Math.abs(Number((rows.find(x => x.sourceField === f) || {}).amount) || 0);
    return { n: pick('판매댓수'), w: pick('순이익세후'), rev: String((st && st.postpaid_revision) || '') };
  }
  function expenseSetValues_(){
    const st = IN.dbi && IN.dbi.state, rows = (st && Array.isArray(st.expenses)) ? st.expenses : [], vals = {};
    EXP_SET.forEach(f => { const it = rows.find(x => x.sourceSheet === f.sheet && x.sourceField === f.field); vals[f.field] = Math.abs(Number((it && it.amount) || 0)); });
    return { vals, rev: String((st && st.expense_revision) || '') };
  }
  /* 손대지 않은 카드는 상태가 새로 오면 지금 값으로 다시 채운다(저장 직후 반영). 입력 중인 카드는 그대로 둔다. */
  function fillSetDrafts_(explicit){
    resetSetMonth_();
    if (explicit || !PPS.dirty) { const p = postpaidSetValues_(); PPS.draft = { n: String(p.n), w: String(p.w) }; PPS.dirty = false; }
    if (explicit || !EXS.dirty) { const e = expenseSetValues_(); EXS.draft = {}; EXP_SET.forEach(f => { EXS.draft[f.field] = String(e.vals[f.field] || 0); }); EXS.dirty = false; }
  }
  function setRowHtml_(which, key, label, unit, value, disabled){
    /* 지금 값도 화면에선 3,078,972 처럼 쉼표로 보여 준다(입력 중과 같은 모양) */
    const shown = (value === '' || value === null || value === undefined) ? '' : (Number(String(value).replace(/[^0-9]/g, '')) || 0).toLocaleString('ko-KR');
    return '<label class="fixed-row"><span class="fixed-label">' + escapeHtml(label) + '</span><span class="fixed-value">' +
      '<input class="in-money fixed-money set-money" data-set="' + which + '" data-set-field="' + escapeAttr(key) + '" aria-label="' + escapeAttr(label) + '" inputmode="numeric" autocomplete="off" placeholder="' + (unit === '대' ? '대수' : '금액') + '" value="' + escapeAttr(shown) + '"' + (disabled ? ' disabled' : '') + '>' +
      '<span>' + unit + '</span></span></label>';
  }
  function postpaidSetHtml_(mm){
    resetSetMonth_();
    const ready = !!(IN.dbi && IN.dbi.state), disabled = IN.busy || !ready, d = PPS.draft || { n: '', w: '' };
    const nv = ready ? d.n : '', wv = ready ? d.w : '';
    return '<section class="section in-card fixed-card set-card"><div class="section-head"><div class="section-title">후불 개통</div><div class="in-sum" id="pp-sum">' + (ready ? mm + '월 ' + setNum_(nv) + '대 · ' + formatWonClient_(setNum_(wv)) : '불러오는 중…') + '</div></div>' +
      setRowHtml_('pp', 'n', '판매댓수', '대', nv, disabled) +
      setRowHtml_('pp', 'w', '순이익세후', '원', wv, disabled) +
      '<div class="fixed-note">이번 달 합계를 그대로 고쳐 저장해 · 더하지 않고 이 값으로 덮어써</div>' +
      '<div class="fixed-actions"><button type="button" class="in-go" id="pp-save"' + (disabled ? ' disabled' : '') + '>저장</button><button type="button" class="fixed-reload" id="pp-reload"' + (IN.busy || PPS.loading ? ' disabled' : '') + '>최신 값 불러오기</button></div>' +
      '<div class="fixed-status' + (PPS.err ? ' err' : '') + '" role="status" id="pp-status">' + escapeHtml(PPS.err || PPS.msg) + '</div></section>';
  }
  function expenseSetHtml_(){
    resetSetMonth_();
    const ready = !!(IN.dbi && IN.dbi.state), disabled = IN.busy || !ready, d = EXS.draft || {};
    const total = EXP_SET.reduce((s, f) => s + setNum_(d[f.field]), 0);
    return '<section class="section in-card fixed-card set-card"><div class="section-head"><div class="section-title">지출</div><div class="in-sum" id="ex-total">' + (ready ? '합계 ' + formatWonClient_(total) : '불러오는 중…') + '</div></div>' +
      EXP_SET.map(f => setRowHtml_('ex', f.field, f.label, '원', ready && d[f.field] !== undefined ? d[f.field] : '', disabled)).join('') +
      '<div class="fixed-note">이번 달 합계를 그대로 고쳐 저장해 · 빈칸은 0원, 케이스·부자재는 예스물류가 넣어</div>' +
      '<div class="fixed-actions"><button type="button" class="in-go" id="ex-save"' + (disabled ? ' disabled' : '') + '>저장</button><button type="button" class="fixed-reload" id="ex-reload"' + (IN.busy || EXS.loading ? ' disabled' : '') + '>최신 값 불러오기</button></div>' +
      '<div class="fixed-status' + (EXS.err ? ' err' : '') + '" role="status" id="ex-status">' + escapeHtml(EXS.err || EXS.msg) + '</div></section>';
  }
  function setCardMsg_(which, msg, err){
    const C = which === 'pp' ? PPS : EXS;
    C.msg = msg || ''; C.err = err || '';
    const el = S.root && S.root.getElementById(which + '-status');
    if (el) { el.textContent = C.err || C.msg; el.className = 'fixed-status' + (C.err ? ' err' : ''); }
  }
  function updatePPSum_(){
    const el = S.root && S.root.getElementById('pp-sum'); if (!el) return;
    const d = PPS.draft || {};
    el.textContent = Number(curMonth().slice(5, 7)) + '월 ' + setNum_(d.n) + '대 · ' + formatWonClient_(setNum_(d.w));
  }
  function updateEXTotal_(){
    const el = S.root && S.root.getElementById('ex-total'); if (!el) return;
    const d = EXS.draft || {};
    el.textContent = '합계 ' + formatWonClient_(EXP_SET.reduce((s, f) => s + setNum_(d[f.field]), 0));
  }
  async function reloadSet_(which){
    if (IN.busy) return;
    const C = which === 'pp' ? PPS : EXS;
    if (C.loading) return;
    C.loading = true; setInputBusyV58_(true); setCardMsg_(which, '불러오는 중…', '');
    try {
      const st = await inputRpc_('monthly_input_state', { p_month: curMonth() });
      if (!st || !Array.isArray(st.expenses)) throw Error('값을 불러오지 못했어');
      IN.dbi = { state: st, at: Date.now() };
      if (which === 'pp') { const p = postpaidSetValues_(); PPS.draft = { n: String(p.n), w: String(p.w) }; PPS.dirty = false; }
      else { const e = expenseSetValues_(); EXS.draft = {}; EXP_SET.forEach(f => { EXS.draft[f.field] = String(e.vals[f.field] || 0); }); EXS.dirty = false; }
      C.msg = '최신 값으로 채웠어'; C.err = '';
    } catch (err) { setCardMsg_(which, '', String((err && err.message) || err)); }
    finally { C.loading = false; setInputBusyV58_(false); if (S.tab === 'input') renderInput(); }
  }
  async function savePPSet_(){
    if (IN.busy || PPS.loading) return;
    const st = IN.dbi && IN.dbi.state, rev = String((st && st.postpaid_revision) || '');
    if (!st || !rev) { setCardMsg_('pp', '', '최신 값을 먼저 불러줘'); return; }
    const d = PPS.draft || {}, n = setParse_(d.n, 50000), w = setParse_(d.w, 50000000);
    if (n === null) { setCardMsg_('pp', '', '판매댓수를 0대 이상 정수로 넣어줘'); return; }
    if (w === null) { setCardMsg_('pp', '', '순이익세후를 0원 이상 원 단위로 넣어줘'); return; }
    PPS.loading = true; setInputBusyV58_(true); setCardMsg_('pp', '저장 중…', '');
    try {
      const reqId = 'pp' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
      const j = await inputRpc_('monthly_input_apply', { p: { month: curMonth(), kind: 'postpaid_set', req_id: reqId, expectedRevision: rev, values: { '판매댓수': n, '순이익세후': w } } });
      if (!j || j.status !== 'success') throw Error((j && j.message) || '저장 결과를 확인하지 못했어');
      if (j.state) IN.dbi = { state: j.state, at: Date.now() };
      const p = postpaidSetValues_(); PPS.draft = { n: String(p.n), w: String(p.w) }; PPS.dirty = false;
      PPS.msg = '후불 개통 저장됐어 ' + dbiPendingText_(); PPS.err = '';
      IN.msg = ''; IN.err = '';
    } catch (e) { setCardMsg_('pp', '', String((e && e.message) || e)); }
    finally { PPS.loading = false; setInputBusyV58_(false); if (S.tab === 'input') renderInput(); await load(true); }
  }
  async function saveEXSet_(){
    if (IN.busy || EXS.loading) return;
    const st = IN.dbi && IN.dbi.state, rev = String((st && st.expense_revision) || '');
    if (!st || !rev) { setCardMsg_('ex', '', '최신 값을 먼저 불러줘'); return; }
    const d = EXS.draft || {}, values = {};
    for (const f of EXP_SET) {
      const v = setParse_(d[f.field], 50000000);
      if (v === null) { setCardMsg_('ex', '', f.label + ' 금액을 0원 이상 원 단위로 넣어줘'); return; }
      values[f.field] = v;
    }
    EXS.loading = true; setInputBusyV58_(true); setCardMsg_('ex', '저장 중…', '');
    try {
      const reqId = 'ex' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
      const j = await inputRpc_('monthly_input_apply', { p: { month: curMonth(), kind: 'expense_set', req_id: reqId, expectedRevision: rev, values } });
      if (!j || j.status !== 'success') throw Error((j && j.message) || '저장 결과를 확인하지 못했어');
      if (j.state) IN.dbi = { state: j.state, at: Date.now() };
      const e = expenseSetValues_(); EXS.draft = {}; EXP_SET.forEach(f => { EXS.draft[f.field] = String(e.vals[f.field] || 0); }); EXS.dirty = false;
      EXS.msg = '지출 저장됐어 ' + dbiPendingText_(); EXS.err = '';
      IN.msg = ''; IN.err = '';
    } catch (e) { setCardMsg_('ex', '', String((e && e.message) || e)); }
    finally { EXS.loading = false; setInputBusyV58_(false); if (S.tab === 'input') renderInput(); await load(true); }
  }
  function bindSetCards_(){
    const R = S.root; if (!R) return;
    R.querySelectorAll('[data-set]').forEach(el => el.addEventListener('input', () => {
      if (IN.busy) return;
      const digits = el.value.replace(/[^0-9]/g, ''), shown = digits ? Number(digits).toLocaleString('ko-KR') : '';
      if (el.value !== shown) el.value = shown;
      const which = el.dataset.set, key = el.dataset.setField;
      if (which === 'pp') { if (!PPS.draft) PPS.draft = { n: '', w: '' }; PPS.draft[key] = shown; PPS.dirty = true; updatePPSum_(); }
      else { if (!EXS.draft) EXS.draft = {}; EXS.draft[key] = shown; EXS.dirty = true; updateEXTotal_(); }
    }));
    const on = (id, fn) => { const el = R.getElementById(id); if (el) el.addEventListener('click', fn); };
    on('pp-save', savePPSet_);
    on('pp-reload', () => reloadSet_('pp'));
    on('ex-save', saveEXSet_);
    on('ex-reload', () => reloadSet_('ex'));
  }

  /* ---------- 관리: 월 마감(경고형 잠금) · 2026-12-06 3단계 ----------
     · 마감 = 이 달 monthly_calc 값을 스냅샷으로 저장해 화면·계산을 그 값으로 고정하고 입력 저장을 막는다.
     · 해제 = 사유(4자 이상)를 남겨야 풀린다. 풀면 다시 계산한다.
     · 기존 시트 마감(월초 1일 자동 기록)은 세무자료로 그대로 두고, 여기서는 상태만 읽는다. */
  const CL = { month: '', state: null, list: null, loaded: false, loading: false, busy: false, msg: '', err: '', mode: '', reason: '' };
  function monthLabel_(m){ return m ? (m.slice(0, 4) + '년 ' + Number(m.slice(5, 7)) + '월') : ''; }
  async function loadClose(force){
    if (CL.loading) return;
    if (!force && CL.loaded && CL.month === S.month) return;
    CL.loading = true; CL.err = '';
    try {
      const [st, list] = await Promise.all([
        inputRpc_('monthly_close_state', { p_month: S.month }),
        inputRpc_('monthly_close_list', { p_limit: 24 })
      ]);
      CL.state = st || null; CL.list = Array.isArray(list) ? list : [];
      CL.month = S.month; CL.loaded = !!st;
      if (st) S.close = st;
    } catch (e) { CL.err = (e && e.message) || String(e); CL.loaded = false; }
    CL.loading = false;
    if (S.tab === 'manage') renderManage();
    else if (S.tab === 'home' || S.tab === 'profit') paintNav(buildData(S.month));
  }
  function manageHtml_(){
    const st = CL.state, m = S.month;
    const isCur = m === curMonth(), dim = daysIn(m), today = Number(kstYmd(new Date()).slice(8, 10));
    let body;
    if (!st) {
      body = '<div class="fixed-status' + (CL.err ? ' err' : '') + '">' + escapeHtml(CL.err || (CL.loading ? '마감 상태를 불러오는 중…' : '마감 상태를 불러오지 못했어')) + '</div>' +
        (CL.err ? '<div class="mg-actions"><button type="button" class="mg-btn ghost" id="mg-retry">다시 불러오기</button></div>' : '');
    } else if (st.closed) {
      const diff = (st.diff === null || st.diff === undefined) ? 0 : Number(st.diff);
      body =
        '<div class="mg-profit">' + formatWonClient_(st.profitAtClose) + ' <em>마감한 값</em></div>' +
        '<div class="mg-note">' + (st.source === 'db' ? 'DB 마감' : '시트 마감 기록') + (closeWhen_(st.closedAt) ? ' · ' + escapeHtml(closeWhen_(st.closedAt)) : '') + (st.closedBy ? ' · ' + escapeHtml(st.closedBy) : '') + '</div>' +
        (diff ? '<div class="mg-note warn">지금 계산과 ' + nowSignedV49_(diff) + ' 차이 · 시트가 바뀐 뒤야</div>' : '') +
        '<div class="mg-note">이 달은 고정돼 있어. 입력 저장도 막혀.' + (st.reopenReason ? ' · 마감 풀었던 적: ' + escapeHtml(st.reopenReason) : '') + '</div>' +
        (st.canReopen
          ? (CL.mode === 'reopen'
              ? '<div class="mg-warn"><strong>마감을 풀면 이 달을 다시 고칠 수 있어.</strong><div>풀었다가 다시 마감하면 그때 값으로 고정돼. 사유는 기록에 남아.</div>' +
                '<input class="mg-input" id="mg-reason" placeholder="마감을 푸는 사유 (4자 이상)" value="' + escapeAttr(CL.reason) + '" autocomplete="off">' +
                '<div class="mg-actions"><button type="button" class="mg-btn danger" id="mg-reopen-go"' + (CL.busy ? ' disabled' : '') + '>마감 풀기</button><button type="button" class="mg-btn ghost" id="mg-cancel"' + (CL.busy ? ' disabled' : '') + '>취소</button></div></div>'
              : '<div class="mg-actions"><button type="button" class="mg-btn ghost" id="mg-reopen">마감 풀기</button></div>')
          : '<div class="mg-note">시트 마감 기록으로 잠긴 달이라 여기서는 못 풀어. 시트에서 풀어야 해.</div>');
    } else {
      const early = (isCur && today < dim) ? '이번 달이 아직 안 끝났어. 지금 마감하면 월 고정비 전액을 반영한 금액으로 확정돼.' : '';
      body =
        '<div class="mg-profit">' + formatWonClient_(st.profitNow) + ' <em>월 고정비 전액 반영</em></div>' +
        '<div class="mg-note">마감하면 이 달 숫자를 고정하고 저장을 막아. 시트가 나중에 바뀌어도 화면·계산은 마감 값으로 보여.</div>' +
        (early ? '<div class="mg-note warn">' + escapeHtml(early) + '</div>' : '') +
        (CL.mode === 'close'
          ? '<div class="mg-warn"><strong>' + escapeHtml(monthLabel_(m)) + '을 마감할까?</strong><div>지금 값 ' + formatWonClient_(st.profitNow) + '으로 고정되고, 입력이 막혀.</div>' +
            '<input class="mg-input" id="mg-memo" placeholder="메모 (안 써도 돼)" value="' + escapeAttr(CL.reason) + '" autocomplete="off">' +
            '<div class="mg-actions"><button type="button" class="mg-btn" id="mg-close-go"' + (CL.busy ? ' disabled' : '') + '>마감 확정</button><button type="button" class="mg-btn ghost" id="mg-cancel"' + (CL.busy ? ' disabled' : '') + '>취소</button></div></div>'
          : '<div class="mg-actions"><button type="button" class="mg-btn" id="mg-close"' + (st.canClose && !CL.busy ? '' : ' disabled') + '>마감하기</button></div>');
    }
    const list = CL.list || [];
    const rows = list.map(x => '<div class="mg-row"><div class="mg-row-main"><b>' + escapeHtml(x.month) + '</b><span class="mg-row-st' + (x.status === '마감' ? ' on' : '') + '">' + escapeHtml(x.status || '') + '</span></div>' +
      '<div class="mg-row-sub">' + (x.profit !== null && x.profit !== undefined ? formatWonClient_(x.profit) : '—') +
      ' · ' + (x.source === 'db' ? 'DB' : '시트') + (closeWhen_(x.closedAt) ? ' ' + escapeHtml(closeWhen_(x.closedAt)) : '') + '</div></div>').join('');
    return '<section class="section in-card mg-card"><div class="section-head"><div class="section-title">' + escapeHtml(monthLabel_(m)) + ' 마감</div><div class="in-sum">' + escapeHtml(st && st.closed ? '마감됨' : '미마감') + '</div></div>' + body +
      (CL.msg ? '<div class="mg-msg">' + escapeHtml(CL.msg) + '</div>' : '') +
      (CL.err && st ? '<div class="mg-msg err">' + escapeHtml(CL.err) + '</div>' : '') + '</section>' +
      '<section class="section in-card mg-card"><div class="section-head"><div class="section-title">마감 기록</div><div class="in-sum">' + (rows ? list.length + '개월' : '없음') + '</div></div>' +
      (rows ? '<div class="mg-list">' + rows + '</div>' : '<div class="mg-note">아직 마감 기록이 없어.</div>') + '</section>' +
      livingExpensesHtml_() +
      '<div class="mg-help">마감한 달은 고정돼. 값을 고치려면 마감을 풀고 고친 뒤 다시 마감해. 시트 쪽 마감(월초 자동 기록)은 세무자료로 그대로 남아. 종합·손익은 이제 DB 계산으로 바로 반영돼.</div>';
  }
  function renderManage(){
    if (S.month !== CL.month) { CL.loaded = false; CL.state = null; CL.list = null; CL.msg = ''; CL.err = ''; CL.mode = ''; CL.reason = ''; CL.month = S.month; }
    if (LE.uid !== (S.uid || '')) leReset_();
    if (!leOwner_() && (LE.rows || LE.loaded || LE.err)) { LE.rows = null; LE.loaded = false; LE.err = ''; LE.msg = ''; LE.editId = null; LE.delId = null; }
    if (!CL.loaded && !CL.loading && !CL.err) loadClose(true);
    paint(manageHtml_());
    bindManage();
    if (leOwner_() && !LE.loading && !LE.loaded && !LE.err) leLoad(false);
  }
  function bindManage(){
    const R = S.root; if (!R) return;
    const on = (id, fn) => { const el = R.getElementById(id); if (el) el.addEventListener('click', fn); };
    on('mg-close', () => { CL.mode = 'close'; CL.reason = ''; CL.msg = ''; CL.err = ''; renderManage(); });
    on('mg-reopen', () => { CL.mode = 'reopen'; CL.reason = ''; CL.msg = ''; CL.err = ''; renderManage(); });
    on('mg-cancel', () => { CL.mode = ''; CL.reason = ''; renderManage(); });
    on('mg-close-go', () => closeApply_('close'));
    on('mg-reopen-go', () => closeApply_('reopen'));
    on('mg-retry', () => loadClose(true));
    const rs = R.getElementById('mg-reason') || R.getElementById('mg-memo');
    if (rs) rs.addEventListener('input', () => { CL.reason = rs.value; });
    /* 생활비 (비공개) — 본인 계정일 때만 그려진다 */
    if (leOwner_()) {
      const form = R.getElementById('le-form');
      if (form) form.addEventListener('submit', leSave);
      const mo = R.getElementById('le-month'); if (mo) mo.addEventListener('input', () => { leForm_().month = mo.value; });
      const it = R.getElementById('le-item'); if (it) it.addEventListener('change', () => { leForm_().item_type = it.value; });
      const am = R.getElementById('le-amount');
      if (am) am.addEventListener('input', () => {
        const d = am.value.replace(/[^0-9]/g, ''), s = d ? Number(d).toLocaleString('ko-KR') : '';
        if (am.value !== s) am.value = s;
        leForm_().amount = d;
      });
      const me = R.getElementById('le-memo'); if (me) me.addEventListener('input', () => { leForm_().memo = me.value; });
      on('le-retry', () => { LE.err = ''; LE.loaded = false; leLoad(true); });
      on('le-cancel', () => { LE.editId = null; LE.form = null; LE.msg = ''; LE.err = ''; LE.delId = null; renderManage(); });
      R.querySelectorAll('[data-le-edit]').forEach(b => b.addEventListener('click', () => {
        if (LE.busy) return;
        const id = b.getAttribute('data-le-edit'), x = (LE.rows || []).find(r => r.id === id); if (!x) return;
        LE.editId = id; LE.delId = null; LE.msg = ''; LE.err = '';
        LE.form = { month: String(x.month || ''), item_type: String(x.item_type || LE_TYPES[0]), amount: String(x.amount === null || x.amount === undefined ? '' : x.amount), memo: String(x.memo || '') };
        renderManage();
        const target = S.root && S.root.getElementById('le-amount');
        if (target) { try { target.focus({ preventScroll: false }); target.select(); } catch (_) {} }
      }));
      R.querySelectorAll('[data-le-del]').forEach(b => b.addEventListener('click', () => { if (LE.busy) return; LE.delId = b.getAttribute('data-le-del'); LE.msg = ''; LE.err = ''; renderManage(); }));
      R.querySelectorAll('[data-le-del-cancel]').forEach(b => b.addEventListener('click', () => { LE.delId = null; renderManage(); }));
      R.querySelectorAll('[data-le-del-go]').forEach(b => b.addEventListener('click', () => { leDelete(b.getAttribute('data-le-del-go')); }));
    }
  }
  async function closeApply_(action){
    if (CL.busy) return;
    CL.busy = true; CL.err = ''; CL.msg = '';
    renderManage();
    try {
      const r = await inputRpc_('monthly_close_apply', { p: { month: S.month, action: action, reason: CL.reason || '' } });
      if (!r || r.status !== 'success') throw Error((r && r.message) || '마감 처리 결과를 확인하지 못했어');
      CL.state = r.state || null; CL.loaded = !!r.state; CL.mode = ''; CL.reason = '';
      CL.msg = action === 'close' ? monthLabel_(S.month) + ' 마감했어 · 이 달 숫자가 고정됐어' : monthLabel_(S.month) + ' 마감을 풀었어 · 다시 고칠 수 있어';
      S.calc = null; S.calcSig = '';
      CL.busy = false;
      await load(true);
      if (S.tab === 'manage') { CL.loaded = false; CL.month = S.month; loadClose(true); }
    } catch (e) {
      CL.busy = false;
      CL.err = (e && e.message) || String(e);
      renderManage();
    }
  }

  /* ---------- 관리: 생활비 (비공개) · 2027-01-01 ----------
     종훈 계정 전용(private_living_expenses, RLS owner-only). 다른 계정·체험 모드·비로그인에서는 부르지도 그리지도 않는다.
     월간 계산·마감·기존 표는 건드리지 않고 이 카드만 따로 읽고 쓴다. */
  const LE_OWNER = '0f482f90-64ad-4091-9a04-4c8978f974c3';
  const LE_TYPES = ['생활비', '추가생활비', '출금'];
  const LE = { uid: '', rows: null, loaded: false, loading: false, busy: false, err: '', msg: '', editId: null, delId: null, form: null };
  function leOwner_(){ return !!S.db && !!S.uid && S.uid === LE_OWNER; }
  function leForm_(){
    if (!LE.form) LE.form = { month: curMonth(), item_type: LE_TYPES[0], amount: '', memo: '' };
    return LE.form;
  }
  function leReset_(){
    LE.uid = S.uid || ''; LE.rows = null; LE.loaded = false; LE.loading = false; LE.busy = false;
    LE.err = ''; LE.msg = ''; LE.editId = null; LE.delId = null; LE.form = null;
  }
  function leRows_(rows){
    const order = { '생활비': 0, '추가생활비': 1, '출금': 2 };
    return (rows || []).slice().sort((a, b) =>
      String(b.month).localeCompare(String(a.month)) ||
      ((order[a.item_type] === undefined ? 9 : order[a.item_type]) - (order[b.item_type] === undefined ? 9 : order[b.item_type])) ||
      String(b.created_at || '').localeCompare(String(a.created_at || '')));
  }
  async function leLoad(force){
    if (!leOwner_()) return;
    if (LE.loading) return LE.loading;
    if (!force && LE.loaded && LE.uid === S.uid) return;
    const uid = S.uid;
    LE.loading = true; LE.err = '';
    if (S.tab === 'manage') renderManage();
    LE.loading = (async () => {
      try {
        const r = await S.db.from('private_living_expenses')
          .select('id,month,item_type,amount,memo,source_sheet,created_at,updated_at')
          .order('month', { ascending: false }).order('created_at', { ascending: false });
        if (r && r.error) throw r.error;
        if (uid !== S.uid) return;
        LE.rows = Array.isArray(r && r.data) ? r.data : [];
        LE.loaded = true; LE.uid = uid;
      } catch (e) {
        console.warn('생활비 불러오기', e);
        if (uid !== S.uid) return;
        LE.err = '생활비를 불러오지 못했어. 본인 계정으로 로그인했는지 확인해 줘.';
        LE.rows = null; LE.loaded = false;
      } finally {
        LE.loading = false;
        if (uid === S.uid && S.tab === 'manage') renderManage();
      }
    })();
    return LE.loading;
  }
  async function leSave(ev){
    if (ev) ev.preventDefault();
    if (LE.busy || !leOwner_()) return;
    const f = leForm_();
    const month = String(f.month || '').trim();
    const item = String(f.item_type || '').trim();
    const rawAmt = String(f.amount || '').replace(/[^0-9]/g, '');
    const amount = rawAmt === '' ? NaN : Number(rawAmt);
    const memo = String(f.memo || '').trim().slice(0, 80);
    if (!/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(month)) { LE.err = '월을 2026-12 모양(YYYY-MM)으로 넣어 줘.'; LE.msg = ''; renderManage(); return; }
    if (LE_TYPES.indexOf(item) < 0) { LE.err = '항목을 생활비·추가생활비·출금 중에서 골라 줘.'; LE.msg = ''; renderManage(); return; }
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > 999999999999) { LE.err = '금액을 1원 이상 원 단위 숫자로 넣어 줘.'; LE.msg = ''; renderManage(); return; }
    LE.busy = true; LE.err = ''; LE.msg = '';
    try {
      const payload = { month: month, item_type: item, amount: amount, memo: memo, updated_at: new Date().toISOString() };
      const t = S.db.from('private_living_expenses');
      const r = LE.editId
        ? await t.update(payload).eq('id', LE.editId).select('id').single()
        : await t.insert(payload).select('id').single();
      if (r && r.error) throw r.error;
      LE.editId = null; LE.delId = null; LE.form = null; LE.msg = '저장했어';
      LE.busy = false;
      await leLoad(true);
    } catch (e) {
      console.warn('생활비 저장', e);
      LE.busy = false; LE.err = '저장하지 못했어. 잠시 뒤 다시 시도해 줘.';
      renderManage();
    }
  }
  async function leDelete(id){
    if (LE.busy || !leOwner_() || !id) return;
    LE.busy = true; LE.err = ''; LE.msg = '';
    try {
      const r = await S.db.from('private_living_expenses').delete().eq('id', id).select('id');
      if (r && r.error) throw r.error;
      if (!Array.isArray(r && r.data) || !r.data.length) throw Error('삭제 결과를 확인하지 못했어');
      if (LE.editId === id) { LE.editId = null; LE.form = null; }
      LE.delId = null; LE.msg = '삭제했어'; LE.busy = false;
      await leLoad(true);
    } catch (e) {
      console.warn('생활비 삭제', e);
      LE.busy = false; LE.err = '삭제하지 못했어. 다시 시도해 줘.';
      renderManage();
    }
  }
  function leBadge_(t){
    const i = LE_TYPES.indexOf(t);
    return '<span class="le-badge t' + (i < 0 ? 9 : i) + '">' + escapeHtml(t) + '</span>';
  }
  function livingExpensesHtml_(){
    if (!leOwner_()) return '';
    const rows = LE.rows ? leRows_(LE.rows) : null;
    let body;
    if (!rows) {
      body = LE.err
        ? '<div class="mg-msg err">' + escapeHtml(LE.err) + '</div><div class="mg-actions"><button type="button" class="mg-btn ghost" id="le-retry">다시 불러오기</button></div>'
        : '<div class="mg-note">생활비를 불러오는 중…</div>';
    } else {
      const tot = { all: 0, by: { '생활비': 0, '추가생활비': 0, '출금': 0 } };
      rows.forEach(x => { const a = Number(x.amount) || 0; tot.all += a; if (tot.by[x.item_type] !== undefined) tot.by[x.item_type] += a; });
      const sums = '<div class="le-sums"><span>전체 <b>' + formatWonClient_(tot.all) + '</b></span>' +
        LE_TYPES.map(t => '<span>' + escapeHtml(t) + ' <b>' + formatWonClient_(tot.by[t]) + '</b></span>').join('') + '</div>';
      const list = rows.length ? '<div class="le-list" role="table" aria-label="생활비 목록">' +
        '<div class="le-head" aria-hidden="true"><span>월</span><span>항목</span><span>금액</span><span>메모</span><span></span></div>' +
        rows.map(x => {
          const id = escapeAttr(x.id), isDel = LE.delId === x.id, editing = LE.editId === x.id;
          const acts = isDel
            ? '<button type="button" class="le-act danger" data-le-del-go="' + id + '"' + (LE.busy ? ' disabled' : '') + '>삭제 확정</button><button type="button" class="le-act" data-le-del-cancel="' + id + '"' + (LE.busy ? ' disabled' : '') + '>취소</button>'
            : '<button type="button" class="le-act" data-le-edit="' + id + '"' + (LE.busy ? ' disabled' : '') + '>' + (editing ? '고치는 중' : '수정') + '</button><button type="button" class="le-act del" data-le-del="' + id + '"' + (LE.busy ? ' disabled' : '') + '>삭제</button>';
          const memo = String(x.memo || '').trim();
          return '<div class="le-row' + (isDel ? ' is-del' : '') + (editing ? ' is-edit' : '') + '" role="row">' +
            '<span class="le-month" role="cell">' + escapeHtml(x.month) + '</span>' +
            '<span class="le-type" role="cell">' + leBadge_(x.item_type) + '</span>' +
            '<span class="le-amt" role="cell">' + formatWonClient_(x.amount) + '</span>' +
            '<span class="le-memo" role="cell">' + (memo ? escapeHtml(memo) : '—') + '</span>' +
            '<span class="le-acts" role="cell">' + acts + '</span></div>';
        }).join('') + '</div>'
        : '<div class="mg-note">아직 생활비 기록이 없어. 아래에서 새로 넣어 줘.</div>';
      const f = leForm_(), editing = !!LE.editId, dis = LE.busy ? ' disabled' : '';
      const amountShown = f.amount === '' ? '' : Number(String(f.amount).replace(/[^0-9]/g, '') || 0).toLocaleString('ko-KR');
      const form = '<form class="le-form" id="le-form" autocomplete="off">' +
        '<div class="le-form-title">' + (editing ? '고치기 <small>목록에서 고른 기록을 바꿔</small>' : '새로 넣기') + '</div>' +
        '<div class="le-form-grid">' +
          '<label class="le-field"><span>월</span><input type="month" id="le-month" value="' + escapeAttr(f.month) + '" placeholder="2026-12" pattern="[0-9]{4}-[0-9]{2}"' + dis + '></label>' +
          '<label class="le-field"><span>항목</span><select id="le-item"' + dis + '>' + LE_TYPES.map(t => '<option value="' + escapeAttr(t) + '"' + (f.item_type === t ? ' selected' : '') + '>' + escapeHtml(t) + '</option>').join('') + '</select></label>' +
          '<label class="le-field wide"><span>금액 (원)</span><input type="text" id="le-amount" inputmode="numeric" autocomplete="off" placeholder="0" value="' + escapeAttr(amountShown) + '"' + dis + '></label>' +
          '<label class="le-field wide"><span>메모</span><input type="text" id="le-memo" maxlength="80" autocomplete="off" placeholder="메모 (안 써도 돼)" value="' + escapeAttr(f.memo) + '"' + dis + '></label>' +
        '</div>' +
        '<div class="le-form-actions">' +
          '<button type="submit" class="mg-btn" id="le-save"' + (LE.busy ? ' disabled' : '') + '>' + (editing ? '수정 저장' : '추가') + '</button>' +
          (editing ? '<button type="button" class="mg-btn ghost" id="le-cancel"' + (LE.busy ? ' disabled' : '') + '>취소</button>' : '') +
        '</div></form>';
      body = sums + list + form +
        (LE.msg ? '<div class="mg-msg">' + escapeHtml(LE.msg) + '</div>' : '') +
        (LE.err ? '<div class="mg-msg err">' + escapeHtml(LE.err) + '</div>' : '');
    }
    const count = LE.rows ? LE.rows.length + '건' : (LE.loading ? '불러오는 중' : '');
    return '<section class="section in-card mg-card le-card" id="le-card">' +
      '<div class="section-head"><div class="section-title">생활비 <em>(비공개)</em></div><div class="in-sum">' + escapeHtml(count) + '</div></div>' +
      body + '</section>';
  }

  /* 반원 게이지 — 왼쪽(0)=후불 끝, 오른쪽(1)=중고 끝, 바늘은 후불 비율 지점 */
  function gaugeSvg_(f, prev){
    const NAVY = '#01113C', ORANGE = '#FF761D', GHOST = '#B9C0CA', cx = 63, cy = 60, r = 50, sw = 9, gap = .012;
    const pt = (v, rad) => { const a = Math.PI * (1 - v); return [(cx + rad * Math.cos(a)).toFixed(2), (cy - rad * Math.sin(a)).toFixed(2)]; };
    const arc = (a, b) => { const p0 = pt(a, r), p1 = pt(b, r); return 'M' + p0[0] + ' ' + p0[1] + 'A' + r + ' ' + r + ' 0 0 1 ' + p1[0] + ' ' + p1[1]; };
    const line = (a, b, c, w) => '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round"/>';
    const dot = (a, rr, fill, stroke) => '<circle cx="' + a[0] + '" cy="' + a[1] + '" r="' + rr + '" fill="' + fill + '"' + (stroke ? ' stroke="' + stroke + '" stroke-width="1.3"' : '') + '/>';
    let s = '<svg viewBox="0 0 126 76" aria-hidden="true">';
    if (f - gap > 0) s += '<path d="' + arc(0, f - gap) + '" fill="none" stroke="' + NAVY + '" stroke-width="' + sw + '"/>';
    if (f + gap < 1) s += '<path d="' + arc(f + gap, 1) + '" fill="none" stroke="' + ORANGE + '" stroke-width="' + sw + '"/>';
    for (let i = 0; i <= 10; i++) { const big = i % 5 === 0; s += line(pt(i / 10, r - sw / 2 - 3), pt(i / 10, r - sw / 2 - (big ? 10 : 6)), big ? '#8A94A6' : '#C9CED6', big ? 1.4 : 1); }
    const c = [String(cx), String(cy)];
    if (prev !== null && prev !== undefined) { const g = pt(prev, r - 12); s += line(c, g, GHOST, 1.3) + dot(g, 2.2, '#fff', GHOST); }
    const tip = pt(f, r - 8), tail = pt(f, -11);
    s += line(tail, tip, NAVY, 1.7) + dot(tail, 2.7, NAVY) + dot(tip, 2.6, ORANGE) + '<circle cx="' + cx + '" cy="' + cy + '" r="3.6" fill="#fff" stroke="' + NAVY + '" stroke-width="1.6"/>';
    return s + '</svg>';
  }

  // 숫자 애니메이션은 같은 사용자의 같은 달 실적이 실제 바뀐 경우에만 실행한다.
  let lastProfit = null;
  function profitMotion(value, hero) {
    if (!value || !S.uid) return;
    const month = S.month;
    const text = value.textContent.trim();
    if (!/^-?[\d,]+원$/.test(text)) return;
    const amount = n_(text);
    const prev = lastProfit?.month === month ? lastProfit : null;
    lastProfit = {month, text, amount};
    if (prev && prev.amount !== amount) {
      window.YesMotion?.roll(value, prev.text, amount < prev.amount, true);
    }
    if (hero) mountGoal_(hero, amount, prev);
  }

  /* 월 순이익 목표 (2026-12-29 종훈: PC·폰 같이, '12월 순이익' 제목을 누르면 나오게)
     목표는 monthly_goals(월별 1개)에만 저장하고 월간 자료·계산에는 쓰지 않는다. 못 읽어도 월간 화면은 그대로 나온다. */
  const GOAL_KEY = 'yes.profit.goal.v1.';   // 브라우저에만 저장하던 예전 목표
  const goalState = () => ({ map: null, err: false, at: 0, loading: null, open: false, edit: false, draft: '', typed: 0, busy: false });
  let G = goalState(), goalView = null;
  const goalTyping_ = () => G.edit && (G.busy || Date.now() - G.typed < 5 * 60 * 1000);
  function closeGoal_(){ G.open = G.edit = false; G.draft = ''; }
  function readGoals_(){
    return S.db.from('monthly_goals').select('month,amount').then(r => { if (r.error) throw r.error; return new Map(r.data.map(x => [x.month, Number(x.amount)])); });
  }
  function loadGoals_(){
    if (!S.uid || !S.db) return Promise.resolve();
    if (G.loading) return G.loading;
    const g = G, prefix = GOAL_KEY + S.uid + '.';
    g.loading = (async () => {
      try {
        let map = await readGoals_();
        // 브라우저에 남은 예전 목표는 서버에 그 달 목표가 없을 때만 한 번 옮긴다
        const old = [];
        try { for (let i = 0; i < localStorage.length; i += 1) { const k = localStorage.key(i); if (k.startsWith(prefix)) old.push(k); } } catch (_) {}
        for (const k of old) {
          const month = k.slice(prefix.length), amount = Number(localStorage.getItem(k));
          if (/^\d{4}-(0[1-9]|1[0-2])$/.test(month) && Number.isSafeInteger(amount) && amount > 0 && !map.has(month)) {
            const r = await S.db.from('monthly_goals').upsert({ month, amount }, { onConflict: 'month', ignoreDuplicates: true });
            if (r.error) continue;
            map = await readGoals_();
          }
          localStorage.removeItem(k);
        }
        if (!g.busy) g.map = map;
        g.err = false; g.at = Date.now();
      } catch (e) { console.warn('월간 목표', e); g.err = true; }
      finally { g.loading = null; }
      if (g === G && goalView && !g.edit) goalView();
    })();
    return g.loading;
  }
  function mountGoal_(hero, amount, prev) {
    const month = S.month, label = hero.querySelector('.hero-label');
    if (!label) return;
    if (G.month !== month) { closeGoal_(); G.month = month; }
    const g = G;
    const toggle = document.createElement('button'), box = document.createElement('div');
    toggle.type = 'button'; toggle.className = 'ym-toggle'; toggle.setAttribute('aria-controls', 'ym-goal');
    box.className = 'ym-goal'; box.id = 'ym-goal';
    // 2026-12-29 종훈 '+는 없애는 게 좋겠어': 제목 글자 자체를 누르면 목표가 나온다
    const name = document.createElement('span'), rate = document.createElement('span');
    name.className = 'ym-name'; name.textContent = label.textContent; rate.className = 'ym-pct';
    toggle.append(name, rate); label.replaceChildren(toggle);
    const goal = () => (g.map && g.map.get(month)) || 0;
    const fill = (num, t) => Math.max(0, Math.min(100, num / t * 100));
    const focus = q => box.querySelector(q)?.focus({ preventScroll: true });
    let from = prev && goal() ? fill(prev.amount, goal()) : null;
    function draw() {
      if (!label.isConnected) return;
      const target = goal();
      // 아직 못 채웠으면 반올림해도 100%로 보이지 않게 한다
      const pct = target ? (amount >= target ? Math.floor(amount / target * 100) : Math.min(99, Math.round(fill(amount, target)))) : 0;
      rate.textContent = target ? pct + '%' : '';
      rate.classList.toggle('is-done', !!target && amount >= target);
      toggle.setAttribute('aria-expanded', String(g.open));
      toggle.setAttribute('aria-label', monthName_(month) + '순이익 목표 ' + (target ? pct + '% 달성, 자세히' : '입력'));
      if (!g.open) { box.remove(); return; }
      if (!box.isConnected) hero.appendChild(box);
      if (!g.map && !g.err) { box.innerHTML = '<span role="status">목표를 불러오는 중…</span>'; return; }
      if (!g.map) {
        box.innerHTML = '<div class="ym-actions"><span role="status">목표를 불러오지 못했어.</span><button type="button">다시 불러오기</button></div>';
        box.querySelector('button').onclick = e => { e.target.disabled = true; loadGoals_(); };
        return;
      }
      if (!target || g.edit) { editor(target); return; }
      const left = target - amount, color = left > 0 ? '#0075ba' : '#08765f', now = fill(amount, target);
      box.innerHTML = `<div class="ym-info"><svg viewBox="0 0 48 48" width="46" height="46" aria-hidden="true">
          <circle cx="24" cy="24" r="20" fill="none" stroke="#e3eaf3" stroke-width="4"/>
          <circle class="ym-ring" cx="24" cy="24" r="20" pathLength="100" fill="none" stroke="${color}"
            stroke-width="4" transform="rotate(-90 24 24)" stroke-dasharray="100 100" stroke-dashoffset="${100 - now}"/></svg>
        <span class="ym-rate" style="color:${color}">${(Math.floor(Math.max(0, amount) * 1000 / target) / 10).toLocaleString('ko-KR')}%</span>
        <span class="ym-lines"><span>목표 ${formatWon_(target)}</span><b>${left > 0 ? formatWon_(left) + ' 남음' : left < 0 ? formatWon_(-left) + ' 초과 달성' : '목표 달성'}</b></span>
        <span class="ym-actions"><button type="button" class="ym-edit">수정</button><button type="button" class="ym-delete">해제</button></span></div>
        <small role="status"></small>`;
      if (from !== null && from !== now) window.YesMotion?.play(box.querySelector('.ym-ring'), [{ strokeDashoffset: String(100 - from) }, { strokeDashoffset: String(100 - now) }], 410);
      from = null;
      box.querySelector('.ym-edit').onclick = () => { g.edit = true; g.draft = target.toLocaleString('ko-KR'); g.typed = Date.now(); draw(); focus('input'); box.querySelector('input').select(); };
      box.querySelector('.ym-delete').onclick = () => save(0);
    }
    function editor(target) {
      box.innerHTML = `<form><label>${monthName_(month)}순이익 목표 <input inputmode="numeric" type="text" maxlength="15" autocomplete="off" placeholder="목표 금액">원</label>
        <span class="ym-actions"><button type="submit">저장</button><button type="button" class="ym-cancel">취소</button></span><small role="status"></small></form>`;
      const field = box.querySelector('input'), message = box.querySelector('small');
      field.value = g.draft; g.edit = true;
      field.oninput = () => { g.draft = field.value; g.typed = Date.now(); message.textContent = ''; };
      const cancel = () => { g.edit = false; g.draft = ''; if (!target) g.open = false; draw(); if (target) focus('.ym-edit'); else toggle.focus({ preventScroll: true }); };
      box.querySelector('.ym-cancel').onclick = cancel;
      box.firstElementChild.onkeydown = e => { if (e.key === 'Escape' && !g.busy) cancel(); };
      box.firstElementChild.onsubmit = e => {
        e.preventDefault();
        const raw = field.value.trim(), num = Number(raw.replace(/,/g, ''));
        if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(raw) || num < 1 || num > 999999999999) { message.textContent = '목표는 1원 이상 숫자로 적어 줘.'; field.focus(); return; }
        save(num);
      };
    }
    async function save(next) {
      if (g.busy) return;
      g.busy = true;
      const before = goal() ? fill(amount, goal()) : 0, items = box.querySelectorAll('button,input'), message = box.querySelector('small');
      items.forEach(el => { el.disabled = true; });
      message.textContent = '저장 중…';
      let ok = false;
      try {
        const t = S.db.from('monthly_goals');
        const r = await (next ? t.upsert({ month, amount: next, updated_at: new Date().toISOString() }, { onConflict: 'month' }).select('month,amount').single()
          : t.delete().eq('month', month).select('month'));
        if (r.error) throw r.error;
        if (next && Number(r.data.amount) !== next) throw Error('저장 확인 실패');
        ok = true;
      } catch (e) { console.warn('월간 목표 저장', e); }
      g.busy = false;
      if (!ok) {
        items.forEach(el => { el.disabled = false; });
        message.textContent = next ? '저장하지 못했어. 적은 금액은 그대로 있어. 다시 저장해 줘.' : '해제하지 못했어. 다시 눌러 줘.';
        if (next && box.isConnected) focus('input');
        return;
      }
      if (next) g.map.set(month, next); else g.map.delete(month);
      if (g.month === month) { g.edit = false; g.draft = ''; if (!next) g.open = false; }
      from = before;
      if (goalView !== draw) { goalView?.(); return; }
      draw();
      if (next) focus('.ym-edit'); else toggle.focus({ preventScroll: true });
    }
    toggle.onclick = () => {
      if (g.busy) return;
      if (g.open) closeGoal_(); else g.open = true;
      g.typed = Date.now(); draw();
      if (g.edit) focus('input');
    };
    goalView = draw;
    draw();
  }

  // 종합의 두 카드만 정돈한다. 원본 코어와 대체 화면에서 같은 표시 규칙을 쓴다.
  function refineHome(d) {
    const hero = S.root.querySelector('#content .hero');
    const summary = S.root.getElementById('summary');
    if (!hero || !summary) return;
    const p = n_(d.postpaidTotal), u = n_(d.usedTotal);
    hero.classList.add('mv-balance');
    /* 2026-12-15 종훈 확정: 순이익 옆 반원 게이지(초침형). 후불 네이비 · 중고 주황, 지난달은 흐린 바늘만, 설명 문구 없음 */
    const label = hero.querySelector('.hero-label');
    /* 2026-12-23 뮤즈 #478-2: 캡처·스크롤해도 어느 달인지 보이게 '12월 순이익' */
    if (label) label.textContent = monthName_(S.month) + '순이익';
    hero.querySelectorAll('.hero-meta:not(.mv-close-tag)').forEach(el => el.remove());
    const split = hero.querySelector('.hero-donut, .split-note');
    if (split && !d.usedLinkMissing && p >= 0 && u >= 0 && p + u > 0) {
      const T = (S.data && S.data.tables && S.data.tables['월별요약_표준']) || [];
      const pr = findRow(T, prevMonthOf(S.month));
      const pp = pr ? n_(pr['후불수익']) : 0, pu = pr ? n_(pr['중고수익']) : 0;
      const prev = (pr && pp >= 0 && pu >= 0 && pp + pu > 0) ? pp / (pp + pu) : null;
      const ratio = p / (p + u), pi = Math.round(ratio * 100);
      const g = document.createElement('div');
      g.className = 'mv-gauge';
      g.setAttribute('role', 'img');
      g.setAttribute('aria-label', '후불 ' + pi + ' 중고 ' + (100 - pi));
      g.innerHTML = gaugeSvg_(ratio, prev) +
        '<div class="mv-gauge-ends"><div class="pp"><span>후불</span><b>' + pi + '</b></div>' +
        '<div class="us"><span>중고</span><b>' + (100 - pi) + '</b></div></div>';
      split.replaceWith(g);
    }
    profitMotion(hero.querySelector('.hero-value'),hero);
    summary.classList.add('mv-kpis');
    const count = n_(d.postpaidCount);
    const extras = [count > 0 ? '대당 ' + formatWon_(p / count) : '',
      !d.usedLinkMissing && d.usedCashIncome != null ? '현금 ' + formatWon_(d.usedCashIncome) : ''];
    summary.querySelectorAll('.stat-card').forEach((card, i) => {
      const btn = card.querySelector('.more-mini');
      const title = card.querySelector('.stat-title');
      if (btn && btn.hasAttribute('onclick')) {
        btn.setAttribute('aria-label', title.textContent + ' 상세보기');
        btn.textContent = '›';
        card.querySelector('.stat-top').appendChild(btn);
      } else if (btn) btn.remove();
      if (extras[i]) {
        const line = document.createElement('div');
        line.textContent = extras[i];
        card.querySelector('.stat-meta').appendChild(line);
      }
    });
    const more = summary.querySelector('.more-btn');
    if (more && !more.hasAttribute('onclick')) more.remove();
  }

  async function renderMonth(){
    /* 3단계: 이번 달·DB 마감월은 DB 계산기 값을 요약행에 앉힌 뒤 그린다 */
    const selectedMonth = S.month;
    try { await syncCalcMonth_(selectedMonth); } catch (e) { console.warn('월간 DB 계산기', e); }
    if (S.month !== selectedMonth) return;
    if (S.tab === 'input') { renderInput(); paintNav(buildData(S.month)); return; }
    if (S.tab === 'manage') { renderManage(); paintNav(buildData(S.month)); return; }
    const d0 = buildData(S.month);
    if (!d0) { paint('<div class="mv-err">이 달 자료가 없습니다</div>'); paintNav(null); return; }
    const month = S.month;
    let done = false;
    try {
      await loadCoreScript();
      if (S.month !== month) return;
      const core = getCore(d0.period);
      if (core && findRow(S.data.tables['월별요약_표준'], month)) {
        const d = core.server.dashboard(month);
        // 상세 항목과 순위는 월 입력액, 손익 합계는 오늘까지의 누적액이다.
        if (d0.period && d0.period.source !== 'prev' && d.costDetails) d.costDetails.fixedTotalText = formatWon_(d0.period.full);
        paint('');
        if (S.tab === 'used') {
          let a = null; if (d0.isCur) { try { a = core.server.analysis(month); } catch (e) { console.warn('월간 분석', e); } }
          core.client.renderUsed(tweakUsedData(d, d0, a && a.status === 'success' ? a : null)); afterUsedRender(d, core);
          wireClicks(); paintNav(d0); saveSnap(); return;
        }
        if (S.tab === 'profit') { core.client.renderProfit(d); try { afterProfitRender(d0); profitMotion(S.root.querySelector('.pf-profit-value')); const pl = S.root.querySelector('.pf-profit-label'); if (pl) pl.textContent = monthName_(month) + '순이익'; fixedProfitNote_(d, d0.period); } catch (e) { console.warn('월간 손익 보조', e); } wireClicks(); paintCloseBadge_(); paintNav(d0); saveSnap(); return; }
        core.client.render(d);
        if (d0.isCur) {
          let a = null; try { a = core.server.analysis(month); } catch (e) { console.warn('월간 분석', e); }
          if (a && a.status === 'success') core.client.patchNow({ ...d, fullFixed: d0.period ? d0.period.full : null, fixedExpense: d0.period ? d0.period.full : d.fixedExpense }, a);
        }
        refineHome(d);
        fixedPeriodCard_(d0.period);
        wireClicks();
        paintCloseBadge_();
        try { await mountCompare(month); } catch (e) { console.warn('월간 비교', e); }
        done = true;
      }
    } catch (e) { console.warn('월간 코어', e); S.coreErr = e; }
    if (done) { paintNav(d0); saveSnap(); return; }
    return renderSimple(d0);
  }

  /* 코어를 못 쓸 때(불러오기 실패·새 달 첫날 자료 없음) 첫 화면만 그린다 */
  async function renderSimple(d){
    if (d.isCur) {
      try { d.compare = await loadCompare(d.month); } catch (e) { d.compare = null; d.compareFailed = true; }
    }
    if (S.month !== d.month) return;
    const profitClass = d.profitDiff >= 0 ? 'pos' : 'neg';
    const label = d.isCur && !d.compareFailed ? '현재 입력 기준 순이익' : '이달 순이익';
    let meta = '전월 대비 <span class="' + profitClass + '">' + escapeHtml(d.profitDiffText) + '</span>';
    if (d.isCur && !d.compareFailed) {
      const c = d.compare;
      meta = (c && c.previousMonth.delta !== null) ? ('중고·현금 지난달 1~' + c.cap + '일보다 <span class="' + (c.previousMonth.delta >= 0 ? 'pos' : 'neg') + '">' + escapeHtml(nowSignedV49_(c.previousMonth.delta)) + '</span>') : '';
    }
    paint(`
    <section class="hero">
      <div class="hero-left"><div class="hero-label">${label}</div><div class="hero-value">${escapeHtml(d.totalProfitText)}</div><div class="hero-meta">${meta}</div>${recordDiffLine(d)}</div>
      ${heroSplit(d)}
    </section>
    <section class="section" id="summary">
      <div class="section-head"><div><div class="section-title">핵심 지표</div></div><button class="more-btn" type="button">더보기</button></div>
      <div class="grid2">
        ${stat('income','money','후불수익',d.postpaidTotalText,'판매 '+escapeHtml(d.postpaidCountText),'postpaid')}
        ${stat('income','money-phone','중고+현금수익',d.usedTotalText,d.usedLinkMissing ? '연동 전' : '판매 '+escapeHtml(d.usedCountText),'used')}
        ${stat('expense','receipt','고정비용',d.fixedExpenseText,'자동이체·이자 등','fixed')}
        ${stat('expense','card','변동지출',d.variableExpenseText,'가개통·식대 등','variable')}
      </div>
    </section>
    <section class="section" id="board">
      <div class="section-head"><div><div class="section-title">월 매장 현황</div></div></div>
      <div class="ops-grid">${op('↗','일일수익',d.dailyProfitText)}${op('↘','일일비용',d.dailyCostText)}</div>
    </section>`);
    refineHome(d);
    fixedPeriodCard_(d.period);
    if (d.period) { const lab = S.root.querySelector('#content .hero .hero-label'); if (lab) lab.textContent = monthName_(d.month) + '순이익 · ' + fixedPeriodLabel_(d.period); }
    if (d.isCur) { try { await mountCompare(d.month); } catch (e) { console.warn('월간 비교', e); } }
    paintCloseBadge_();
    paintNav(d);
  }

  /* ---------- 첫 표시 (깜빡임 방지 · 2026-12-04) ----------
     원인: 스타일(monthly-view.css)을 받기 전에 '불러오는 중' 화면을 그려 글자만 잠깐 보였고, 코어가 오면 다시 그렸다.
     고침: 스타일이 오기 전엔 아무것도 안 그린다(스타일은 기기에 저장해 두고 바로 씀).
           처음 열 때는 마지막으로 그린 화면을 바로 띄우고(없으면 카드 모양 빈 틀), 새 숫자가 오면 조용히 바꾼다.
           대체 첫 화면(renderSimple)은 코어 실패·새 달 첫날 자료 없음 때만. */
  const CSS_KEY = 'yes-monthly-css', SNAP_KEY = 'yes-monthly-snap';
  let cssLoading = null;
  function ensureCss(){
    if (S.css) return Promise.resolve(S.css);
    if (cssLoading) return cssLoading;
    try { const c = JSON.parse(localStorage.getItem(CSS_KEY) || 'null'); if (c && c.v === VER && c.css) { S.css = c.css; return Promise.resolve(S.css); } } catch (_) {}
    cssLoading = fetch('monthly-view.css?v=' + VER).then(r => { if (!r.ok) throw new Error('monthly-view.css ' + r.status); return r.text(); }).then(t => {
      S.css = t; try { localStorage.setItem(CSS_KEY, JSON.stringify({ v: VER, css: t })); } catch (_) {} return t;
    }).finally(() => { cssLoading = null; });
    return cssLoading;
  }
  function saveSnap(){
    try { const main = S.root.querySelector('.app'); if (!main) return;
      // 저장하는 첫 화면에는 이전 금액이나 목표를 남기지 않는다.
      const snapshot=main.cloneNode(true);
      snapshot.querySelectorAll('.ym-goal').forEach(el=>el.remove());
      snapshot.querySelectorAll('.ym-toggle').forEach(el=>el.replaceWith(el.querySelector('.ym-name').textContent));
      snapshot.querySelectorAll('.yn-clip').forEach(el=>el.replaceWith(el.textContent));
      snapshot.querySelectorAll('.le-card').forEach(el=>el.remove());   /* 생활비 비공개 카드는 저장 화면에 남기지 않는다 */
      localStorage.setItem(SNAP_KEY, JSON.stringify({ v: VER, uid: S.uid || '', day: kstYmd(new Date()), month: S.month, tab: S.tab, html: snapshot.outerHTML })); } catch (_) {}
  }
  function showSnapOrSkeleton(){
    let snap = null;
    try { snap = JSON.parse(localStorage.getItem(SNAP_KEY) || 'null'); } catch (_) {}
    if (snap && snap.v === VER && snap.uid === (S.uid || '') && snap.day === kstYmd(new Date()) && snap.html && snap.month === curMonth() && snap.tab === (S.tab || 'home')) {
      S.root.innerHTML = '<style>' + S.css + '</style>' + snap.html;
      S.root.querySelectorAll('.sheet-backdrop.open').forEach(el => el.classList.remove('open'));
      return;
    }
    paint(skeletonHtml());
  }
  function skeletonHtml(){
    const bar = (w, h) => '<div class="mv-sk" style="width:' + w + ';height:' + (h || 14) + 'px"></div>';
    const card = (inner) => '<div class="mv-sk-card">' + inner + '</div>';
    /* 2026-12-16: 빈 틀도 지금 화면과 같은 흰 카드(mv-balance·mv-kpis)로 — 예전 주황 순이익 카드가 잠깐 보였다가 바뀌던 것 */
    return '<section class="hero mv-balance mv-sk-hero"><div class="hero-left">' + bar('46%') + bar('64%', 34) + bar('52%') + '</div><div class="mv-sk-gauge">' + bar('100%', 64) + '</div></section>' +
      '<section class="section mv-kpis" id="summary"><div class="section-head">' + bar('30%', 20) + '</div><div class="grid2">' + [1, 2, 3, 4].map(() => card(bar('55%') + bar('70%', 22) + bar('40%'))).join('') + '</div></section>' +
      '<section class="section" id="board"><div class="section-head">' + bar('34%', 20) + '</div><div class="ops-grid">' + card(bar('50%') + bar('66%', 22)) + card(bar('50%') + bar('66%', 22)) + '</div></section>';
  }

  async function load(force){
    if (S.loading) return S.loading;
    if (!force && S.data && S.lastDay === kstYmd(new Date()) && Date.now() - S.at < 60 * 1000) return renderMonth();
    S.loading = (async () => {
      try {
        loadCoreScript().catch(() => {});
        loadGoals_();
        const dataP = fetchAll();
        dataP.catch(() => {});
        await ensureCss();
        if (!S.data) showSnapOrSkeleton();
        S.data = await dataP;
        S.at = Date.now();
        const seen = {}; S.months = [];
        S.data.tables['월별요약_표준'].forEach(r => { const m = normMonth(r['월']); if (m && !seen[m]) { seen[m] = 1; S.months.push(m); } });
        const cur = curMonth();
        if (!seen[cur]) S.months.push(cur);
        S.months.sort();
        /* 직접 고른 달이 없으면 늘 이번 달(한국시간) — 1일이 되면 자동으로 새 달 */
        let want = S.manual ? S.month : cur;
        if (!want || S.months.indexOf(want) < 0) { want = cur; S.manual = false; }
        S.lastDay = kstYmd(new Date());
        S.month = want || '';
        await renderMonth();
      } catch (e) {
        const msg = (e && (e.message || e.code)) || String(e);
        try { await ensureCss(); } catch (_) {}
        paint('<div class="mv-err">월간 자료를 불러오지 못했습니다: ' + escapeHtml(msg) + '<button type="button" id="mv-retry">다시 시도</button></div>');
        const b = S.root && S.root.getElementById('mv-retry'); if (b) b.addEventListener('click', () => load(true));
      } finally { S.loading = null; }
    })();
    return S.loading;
  }

  function show(db, host, force, nav){
    if (S.uid !== nav?.uid) { lastProfit = null; G = goalState(); goalView = null; }
    S.uid = nav?.uid;
    S.db = db;
    if (!goalTyping_()) closeGoal_();
    if (S.data && Date.now() - G.at > 30 * 1000) loadGoals_();
    if (!S.root || S.host !== host) { S.host = host; S.root = host.shadowRoot || host.attachShadow({ mode: 'open' }); }
    if (nav) {
      S.navEl = nav.monthEl || S.navEl;
      S.statusEl = nav.statusEl || null;   /* 2026-12-07: `● 실시간` 배지는 없앴다 */
      if (nav.tabsEl !== undefined) S.tabsEl = nav.tabsEl || null;
      if (nav.todayEl !== undefined) S.todayEl = nav.todayEl || null;
    }
    ensureCss().catch(() => {}); loadCoreScript().catch(() => {});
    paintTabs();
    if (S.months && S.month) paintNav(buildData(S.month));
    return load(!!force);
  }

  window.YesMonthly = { show, version: VER };
})();
