/* 예스AI 게시판 — 월간 탭 (#/monthly) · 2026-12-04 추가 · 읽기 전용
   v4: 첫 화면 아래(재고·매입판매, 비용 TOP5, 판매 흐름, 지금 할 일, 더보기 상세)까지 — 계산·화면은 monthly-core.js(월간 앱 원본 발췌)
   월간 예스통신 앱(웹앱 185) 첫 화면(이달 순이익 ~ 일일수익·일일비용)을 같은 모양·같은 계산으로 보여 준다.
   자료: monthly_t1_* (월간 시트 복사본 · 'Apps Script 월간 DB복사'가 10분마다 갱신)
         used_t2_items · used_t2_cash (중고 DB · 이번 달 '지난달 같은 기간' 비교만)
   쓰기 없음. 게시판 app.js 와는 window.YesMonthly.show(db, host, force, nav) 하나로만 연결한다.
   스타일은 그림자 DOM 안에서만 적용되 게시판 화면에 영향이 없다.
   v5(2026-12-04): 상단 두 줄(`월간`/`메뉴` + `최신 확인`/`< 2026-12 >`)을 게시판 상단 바 한 줄로 통합 —
     월 선택·상태 배지는 app.js 가 넘긴 #nav-month·#nav-status 에 그린다(paintNav). */
(() => {
  'use strict';
  const VER = '20261204-16';
  const SHEETS = ['월별요약_표준', '표준수정_수동입력', '월마감스냅샷', '중고앱연동', '저장로그'];
  const S = { db: null, host: null, root: null, css: null, data: null, at: 0, loading: null, month: '', tab: 'home', manual: false, lastDay: '', timer: null, navEl: null, statusEl: null };

  /* ---------- 공통 (월간 앱과 같은 규칙) ---------- */
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function escapeHtml(v){ return String(v ?? '').replace(/[&<>"']/g, s => ESC[s]); }
  function escapeAttr(v){ return escapeHtml(v).replace(/`/g,'&#96;'); }
  function n_(v){ if (v === null || v === undefined || v === '') return 0; return Number(String(v).replace(/,/g, '').replace(/원/g, '').replace(/대/g, '').replace(/건/g, '').replace(/개/g, '').trim()) || 0; }
  function roundWon_(v){ const n = n_(v); return n < 0 ? -Math.round(Math.abs(n)) : Math.round(n); }
  function formatWon_(v){ return roundWon_(v).toLocaleString('ko-KR') + '원'; }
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
    for (let from = 0; from < 50000; from += 1000) {
      const { data, error } = await make().range(from, from + 999);
      if (error) throw error;
      out.push.apply(out, data || []);
      if (!data || data.length < 1000) break;
    }
    return out;
  }
  async function fetchAll(){
    const db = S.db;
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

  /* 이번 달만: 중고·현금 '지난달 같은 기간(1일~어제)' 비교 — 월간 앱 appGetNowAnalysisCoreV52_ 와 같은 기준 */
  async function fetchCompare(month){
    const todayStr = kstYmd(new Date());
    if (todayStr.slice(0, 7) !== month) return null;
    const y = Number(month.slice(0, 4)), m = Number(month.slice(5, 7));
    const completed = Number(todayStr.slice(8, 10)) - 1;
    const prevMonth = prevMonthOf(month);
    const prevDays = new Date(m === 1 ? y - 1 : y, m === 1 ? 12 : m - 1, 0).getDate();
    const upto = Math.min(completed, prevDays);
    if (upto < 1) return null;
    const from = prevMonth + '-01', to = month + '-' + String(new Date(y, m, 0).getDate()).padStart(2, '0');
    const [it, ca] = await Promise.all([
      S.db.from('used_t2_items').select('sold_date,sold_price,buy_price,margin_sheet').eq('status', '판매완료').gte('sold_date', from).lte('sold_date', to).range(0, 9999),
      S.db.from('used_t2_cash').select('cash_date,amount,status').gte('cash_date', from).lte('cash_date', to).range(0, 9999)
    ]);
    if (it.error || ca.error) throw (it.error || ca.error);
    const sum = (ym) => {
      let t = 0;
      (it.data || []).forEach(r => { const d = String(r.sold_date || ''); if (d.slice(0, 7) !== ym || Number(d.slice(8, 10)) > upto) return; t += (r.margin_sheet !== null && r.margin_sheet !== undefined && r.margin_sheet !== '') ? n_(r.margin_sheet) : (n_(r.sold_price) - n_(r.buy_price)); });
      (ca.data || []).forEach(r => { const st = String(r.status || '정상').trim() || '정상'; if (st !== '정상') return; const d = String(r.cash_date || ''); if (d.slice(0, 7) !== ym || Number(d.slice(8, 10)) > upto) return; t += n_(r.amount); });
      return t;
    };
    return { upto, diff: sum(month) - sum(prevMonth) };
  }

  /* ---------- 코어 (월간 앱 원본 발췌 · monthly-core.js) ---------- */
  let coreLoading = null;
  function loadCoreScript(){
    if (window.YesMonthlyCore) return Promise.resolve();
    if (coreLoading) return coreLoading;
    coreLoading = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'monthly-core.js?v=' + VER; s.onload = () => ok(); s.onerror = () => { coreLoading = null; no(new Error('monthly-core.js 불러오기 실패')); }; document.head.appendChild(s); });
    return coreLoading;
  }
  function getCore(){
    if (!S.core && window.YesMonthlyCore) S.core = window.YesMonthlyCore({ sheets: S.raw, usedItems: S.usedItems, usedCash: S.usedCash, root: S.root });
    return S.core;
  }
  /* 원본 화면의 onclick="openMore('x')" 를 그림자 DOM 안에서 동작하게 바꾼다 */
  function wireClicks(){
    const core = getCore(); if (!core) return;
    S.root.querySelectorAll('[onclick]').forEach(el => {
      const code = el.getAttribute('onclick') || ''; el.removeAttribute('onclick');
      const m = code.match(/openMore\('([A-Za-z]+)'\)/);
      if (m) el.addEventListener('click', (e) => { e.stopPropagation(); core.client.openMore(m[1]); });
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
    const row = applyOverride(T, raw, month);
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
      month, isCur, totalProfit, totalProfitText: formatWon_(totalProfit), profitDiff: diff, profitDiffText: formatSignedWon_(diff),
      postpaidTotal, postpaidTotalText: formatWon_(postpaidTotal), usedTotal, usedTotalText: formatWon_(usedTotal), usedLinkMissing: false,
      fixedExpenseText: formatWon_(fixedExpense), variableExpenseText: formatWon_(variableExpense),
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
      if (!at) return { text: '최신 확인 기록 없음 · 중고 동기화 기록 없음', short: '기록 없음', tone: 'mute' };
      const k = kst(at);
      return {
        text: '최신 확인 ' + k.hh + ':' + k.mi + (d.postpaidLastInput ? ' · 후불 입력 ' + nowMdV49_(d.postpaidLastInput) : ''),
        short: k.hh + ':' + k.mi,
        tone: (Date.now() - at.getTime()) > 48 * 60 * 60 * 1000 ? 'warn' : 'ok'
      };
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
    const el = S.navEl, st = S.statusEl;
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
    if (st) {
      const tl = d ? topLine(d) : null;
      const time = !!(tl && /^\d{2}:\d{2}$/.test(tl.short || ''));
      st.className = 'nav-status' + (tl && tl.tone ? ' ' + tl.tone : '');
      /* 폰은 꾹은 `• 13:05`, 넓은 화면은 `최신 확인 13:05` — 같은 줄에 정보를 다 넣는다 */
      st.innerHTML = tl && tl.short
        ? '<i></i>' + (time ? '<span class="nav-status-k">최신 확인 </span>' : '') + '<span>' + escapeHtml(tl.short) + '</span>'
        : '';
      st.hidden = !(tl && tl.short);
      if (tl && tl.text) st.title = tl.text; else st.removeAttribute('title');
    }
    /* monthly-core.js 가 `monthSelect` 값을 읽는다 — 화면에 안 보이게 두고 값만 맞춘다 */
    const hs = S.root && S.root.getElementById('monthSelect');
    if (hs && S.month) hs.value = S.month;
  }

  /* 2026-12-04: 상단 두 줄(`월간/메뉴` + `최신 확인/월 선택`)을 게시판 상단 바 한 줄로 합쳤다.
     그림자 DOM 안의 상단 바는 없어졌고, 월 선택·상태는 S.navEl·S.statusEl 에 그린다(paintNav). */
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

  /* 메뉴 칩 — 종합·중고·손익 (입력·관리는 저장 전환 승인 전이라 잠금) */
  const TABS = [
    { k: 'home', t: '종합', i: '<path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1v-9.5Z"/>' },
    { k: 'used', t: '중고', i: '<path d="M8 2.75h6.5A2.75 2.75 0 0 1 17.25 5.5v13A2.75 2.75 0 0 1 14.5 21.25H8A2.75 2.75 0 0 1 5.25 18.5v-13A2.75 2.75 0 0 1 8 2.75Zm3.25 15.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"/>' },
    { k: 'profit', t: '손익', i: '<path d="M5 20V10h3v10H5Zm5.5 0V4h3v16h-3ZM16 20v-7h3v7h-3Z"/>' },
    { k: 'input', t: '입력', i: '<path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6V5Z"/>', off: true },
    { k: 'manage', t: '관리', i: '<path d="M6 10.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Zm6 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Zm6 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Z"/>', off: true }
  ];
  /* 2026-12-04: 큰 사각 아이콘 타일 → 게시판 `빠른 메뉴` 칩과 같은 1줄 칩 바.
     아이콘은 작게 곁들이고, 활성은 S27 네이비 채움 + 흰 글씨, 준비 중(입력·관리)은 연한 비활성 칩. */
  function menuHtml(){
    return '<nav class="mv-menu" aria-label="월간 메뉴">' + TABS.map(x => '<button type="button" class="mv-card' + (x.k === S.tab ? ' on' : '') + '" data-tab="' + x.k + '"' + (x.off ? ' disabled title="준비 중" aria-disabled="true"' : '') + ' aria-pressed="' + (x.k === S.tab) + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + x.i + '</svg><span>' + x.t + '</span></button>').join('') + '</nav>';
  }

  function paint(inner){
    if (!S.root) return;
    S.root.innerHTML = '<style>' + (S.css || '') + '</style>' + shell(inner);
    /* 월 선택은 게시판 상단 바에 있다(paintNav) — 여기 숨은 select 는 monthly-core.js 용으로 값만 받는다 */
    bindSwipe(S.root.getElementById('content'));
    S.root.querySelectorAll('.mv-card[data-tab]').forEach(b => b.addEventListener('click', () => { if (b.disabled || S.tab === b.dataset.tab) return; S.tab = b.dataset.tab; renderMonth(); }));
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
    const tg = e.target && e.target.tagName;
    if (tg === 'INPUT' || tg === 'TEXTAREA' || tg === 'SELECT' || (e.target && e.target.isContentEditable)) return;
    if (e.key === 'ArrowLeft') { step(-1); e.preventDefault(); }
    if (e.key === 'ArrowRight') { step(1); e.preventDefault(); }
  });
  /* 날짜가 바뀌었거나(1일이면 새 달) 오래 켜 둔 화면이면 다시 읽는다 */
  function tick(){
    if (!visible() || !S.data) return;
    if (kstYmd(new Date()) !== S.lastDay || Date.now() - S.at > 10 * 60 * 1000) load(true);
  }
  document.addEventListener('visibilitychange', tick);
  setInterval(tick, 60 * 1000);

  function loadingHtml(t){ return '<div class="loading"><div class="spinner"></div><div>' + escapeHtml(t || '대시보드 불러오는 중') + '</div></div>'; }

  async function renderMonth(){
    const d0 = buildData(S.month);
    if (!d0) { paint('<div class="mv-err">이 달 자료가 없습니다</div>'); paintNav(null); return; }
    const month = S.month;
    let done = false;
    try {
      await loadCoreScript();
      if (S.month !== month) return;
      const core = getCore();
      if (core && findRow(S.data.tables['월별요약_표준'], month)) {
        const d = core.server.dashboard(month);
        paint('');
        if (S.tab === 'used') { core.client.renderUsed(d); wireClicks(); paintNav(d0); saveSnap(); return; }
        if (S.tab === 'profit') { core.client.renderProfit(d); wireClicks(); paintNav(d0); saveSnap(); return; }
        core.client.render(d);
        if (d0.isCur) {
          let a = null; try { a = core.server.analysis(month); } catch (e) { console.warn('월간 분석', e); }
          if (a && a.status === 'success') core.client.patchNow(d, a);
        }
        wireClicks();
        done = true;
      }
    } catch (e) { console.warn('월간 코어', e); S.coreErr = e; }
    if (done) { paintNav(d0); saveSnap(); return; }
    return renderSimple(d0);
  }

  /* 코어를 못 쓸 때(불러오기 실패·새 달 첫날 자료 없음) 첫 화면만 그린다 */
  async function renderSimple(d){
    if (d.isCur) {
      try { d.compare = await fetchCompare(d.month); } catch (e) { d.compare = null; d.compareFailed = true; }
    }
    if (S.month !== d.month) return;
    const profitClass = d.profitDiff >= 0 ? 'pos' : 'neg';
    const label = d.isCur && !d.compareFailed ? '현재 입력 기준 순이익' : '이달 순이익';
    let meta = '전월 대비 <span class="' + profitClass + '">' + escapeHtml(d.profitDiffText) + '</span>';
    if (d.isCur && !d.compareFailed) {
      const c = d.compare;
      meta = c ? ('중고·현금 지난달 1~' + c.upto + '일보다 <span class="' + (c.diff >= 0 ? 'pos' : 'neg') + '">' + escapeHtml(nowSignedV49_(c.diff)) + '</span>') : '';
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
    try { const main = S.root.querySelector('.app'); if (main) localStorage.setItem(SNAP_KEY, JSON.stringify({ v: VER, month: S.month, tab: S.tab, html: main.outerHTML })); } catch (_) {}
  }
  function showSnapOrSkeleton(){
    let snap = null;
    try { snap = JSON.parse(localStorage.getItem(SNAP_KEY) || 'null'); } catch (_) {}
    if (snap && snap.v === VER && snap.html && snap.month === curMonth() && snap.tab === (S.tab || 'home')) {
      S.root.innerHTML = '<style>' + S.css + '</style>' + snap.html;
      S.root.querySelectorAll('.sheet-backdrop.open').forEach(el => el.classList.remove('open'));
      return;
    }
    paint(skeletonHtml());
  }
  function skeletonHtml(){
    const bar = (w, h) => '<div class="mv-sk" style="width:' + w + ';height:' + (h || 14) + 'px"></div>';
    const card = (inner) => '<div class="mv-sk-card">' + inner + '</div>';
    return '<section class="hero"><div class="hero-left">' + bar('46%') + bar('64%', 34) + bar('52%') + '</div></section>' +
      '<section class="section" id="summary"><div class="section-head">' + bar('30%', 20) + '</div><div class="grid2">' + [1, 2, 3, 4].map(() => card(bar('55%') + bar('70%', 22) + bar('40%'))).join('') + '</div></section>' +
      '<section class="section" id="board"><div class="section-head">' + bar('34%', 20) + '</div><div class="ops-grid">' + card(bar('50%') + bar('66%', 22)) + card(bar('50%') + bar('66%', 22)) + '</div></section>';
  }

  async function load(force){
    if (S.loading) return S.loading;
    if (!force && S.data && Date.now() - S.at < 60 * 1000) return renderMonth();
    S.loading = (async () => {
      try {
        loadCoreScript().catch(() => {});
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
    S.db = db;
    if (!S.root || S.host !== host) { S.host = host; S.root = host.shadowRoot || host.attachShadow({ mode: 'open' }); }
    if (nav) { S.navEl = nav.monthEl || S.navEl; S.statusEl = nav.statusEl || S.statusEl; }
    ensureCss().catch(() => {}); loadCoreScript().catch(() => {});
    if (S.months && S.month) paintNav(buildData(S.month));
    return load(!!force);
  }

  window.YesMonthly = { show, version: VER };
})();
