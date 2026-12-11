/* 예스AI 게시판 — 월간 탭 계산·화면 코어 (자동 생성 · 2026-12-04)
   월간 예스통신 웹앱 185(V56) Code.gs·index.html 의 해당 함수들을 그대로 옮겼다. 손으로 고치지 말 것.
   시트 대신 Supabase monthly_t1_*(월간 시트 복사본)와 used_t2_*(중고 DB)를 읽는 가짜 Apps Script 환경에서 돈다. 쓰기 없음.
   서버 함수 104개 · 화면 함수 189개 */
window.YesMonthlyCore = function (env) {
  const server = (function () {

  /* ---- Apps Script 흉내 (읽기 전용) ---- */
  const TZ = 'Asia/Seoul';
  const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z?$/;
  function cellIn(v){ if (v === null || v === undefined) return ''; if (typeof v === 'string' && ISO_RE.test(v)) { const d = new Date(v); return isNaN(d) ? v : d; } return v; }
  function ymdLocal(s){ if (!s) return ''; const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : cellIn(s); }
  function FakeRange(sheet, r, c, nr, nc){ this.s = sheet; this.r = r; this.c = c; this.nr = nr; this.nc = nc; }
  FakeRange.prototype.getValues = function(){ const out = []; for (let i = 0; i < this.nr; i++) { const row = this.s.v[this.r - 1 + i] || []; const o = []; for (let j = 0; j < this.nc; j++) { const x = row[this.c - 1 + j]; o.push(x === undefined ? '' : x); } out.push(o); } return out; };
  FakeRange.prototype.getDisplayValues = function(){ return this.getValues().map(r => r.map(x => x instanceof Date ? Utilities.formatDate(x, TZ, 'yyyy-MM-dd') : String(x))); };
  FakeRange.prototype.getValue = function(){ return this.getValues()[0][0]; };
  FakeRange.prototype.getNumRows = function(){ return this.nr; };
  ['setValues','setValue','setFontWeight','setBackground','setNumberFormat','setNumberFormats','clearContent','clear','setFontColor','setHorizontalAlignment','setWrap'].forEach(k => { FakeRange.prototype[k] = function(){ return this; }; });
  function FakeSheet(name, values){ this.n = name; this.v = values; this.w = values.reduce((a, r) => Math.max(a, r.length), 0); }
  FakeSheet.prototype.getName = function(){ return this.n; };
  let SHEET_SEQ = 1; FakeSheet.prototype.getSheetId = function(){ if (!this.id) this.id = SHEET_SEQ++; return this.id; };
  FakeSheet.prototype.getFrozenRows = function(){ return 1; };
  FakeSheet.prototype.isSheetHidden = function(){ return false; };
  FakeSheet.prototype.getParent = function(){ return ACTIVE_SS; };
  FakeSheet.prototype.getLastRow = function(){ return this.v.length; };
  FakeSheet.prototype.getLastColumn = function(){ return this.w; };
  FakeSheet.prototype.getMaxRows = function(){ return Math.max(this.v.length, 1000); };
  FakeSheet.prototype.getMaxColumns = function(){ return Math.max(this.w, 26); };
  FakeSheet.prototype.getDataRange = function(){ return new FakeRange(this, 1, 1, this.v.length, this.w); };
  FakeSheet.prototype.getRange = function(r, c, nr, nc){ if (typeof r === 'string') return new FakeRange(this, 1, 1, this.v.length, this.w); return new FakeRange(this, r, c, nr || 1, nc || 1); };
  ['setFrozenRows','autoResizeColumns','appendRow','insertRowsAfter','deleteRows','hideSheet','setColumnWidth'].forEach(k => { FakeSheet.prototype[k] = function(){ return this; }; });
  function FakeSS(map){ this.m = map; }
  FakeSS.prototype.getSheetByName = function(n){ return this.m[n] || null; };
  FakeSS.prototype.getSheets = function(){ return Object.keys(this.m).map(k => this.m[k]); };
  FakeSS.prototype.insertSheet = function(n){ const s = new FakeSheet(n, []); this.m[n] = s; return s; };
  FakeSS.prototype.getId = function(){ return 'board-copy'; };
  FakeSS.prototype.getSpreadsheetTimeZone = function(){ return TZ; };
  const ACTIVE = {}; Object.keys(env.sheets).forEach(n => { const t = env.sheets[n]; ACTIVE[n] = new FakeSheet(n, [t.headers.slice()].concat(t.rows.map(r => r.map(cellIn)))); });
  const USED_H = ['관리번호','입고일','브랜드','모델명','용량','색상','등급','IMEI_일련번호','매입처','매입가','판매희망가','판매상태','판매일','판매가','판매처','결제방식','메모','사진','','IMEI','마진','보유일수'];
  const USED_K = ['manage_id','in_date','brand','model','capacity','color','grade','imei_serial','supplier','buy_price','wish_price','status','sold_date','sold_price','sold_to','pay_method','memo','photo','col_s_note','imei','margin_sheet','hold_days_sheet'];
  const CASH_H = ['ID','날짜','월','분류','내용','금액','결제방식','메모','상태','등록일시','수정일시'];
  const CASH_K = ['cash_id','cash_date','month','category','content','amount','pay_method','memo','status','created_text','updated_text'];
  const nz = (v) => (v === null || v === undefined) ? '' : v;
  const USED_SS = new FakeSS({
    /* 2026-12-05 반품 기준(중고 DB used_live_month_summary 와 같게): 반품·교환된 판매는 원래 판매일에 판매로 세고, 환수는 반품일에 한 번 뺀다 */
    '중고폰관리': new FakeSheet('중고폰관리', [USED_H].concat((env.usedItems || []).map(r => USED_K.map(k => (k === 'in_date' || k === 'sold_date') ? ymdLocal(r[k]) : nz(r[k]))))
      .concat((env.usedReturns || []).filter(x => x && x.orig_sold_date).map(x => USED_K.map(k => k === 'manage_id' ? nz(x.manage_id) + '(반품전)' : k === 'status' ? '판매완료' : k === 'sold_date' ? ymdLocal(x.orig_sold_date) : k === 'sold_price' ? nz(x.sold_price) : k === 'buy_price' ? nz(x.buy_price) : k === 'memo' ? '반품 전 판매(게시판 계산용)' : k === 'model' ? nz(x.model) : '')))),
    '현금성수익': new FakeSheet('현금성수익', [CASH_H].concat((env.usedCash || []).map(r => CASH_K.map(k => k === 'cash_date' ? ymdLocal(r[k]) : nz(r[k])))))
  });
  const ACTIVE_SS = new FakeSS(ACTIVE);
  const SpreadsheetApp = { getActiveSpreadsheet: () => ACTIVE_SS, openById: () => USED_SS, flush(){} };
  const PAD = (n, w) => String(n).padStart(w, '0');
  const Utilities = {
    formatDate(d, tz, fmt){
      d = d instanceof Date ? d : new Date(d);
      const p = new Intl.DateTimeFormat('en-CA', { timeZone: tz || TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(d);
      const g = (t) => Number((p.find(x => x.type === t) || {}).value || 0);
      const v = { y: g('year'), M: g('month'), d: g('day'), H: g('hour'), m: g('minute'), s: g('second'), S: d.getMilliseconds() };
      return String(fmt).replace(/'([^']*)'|yyyy|yy|MM|M|dd|d|HH|H|mm|ss|SSS/g, (t, lit) => {
        if (lit !== undefined) return lit;
        switch (t) { case 'yyyy': return PAD(v.y, 4); case 'yy': return PAD(v.y % 100, 2); case 'MM': return PAD(v.M, 2); case 'M': return String(v.M); case 'dd': return PAD(v.d, 2); case 'd': return String(v.d); case 'HH': return PAD(v.H, 2); case 'H': return String(v.H); case 'mm': return PAD(v.m, 2); case 'ss': return PAD(v.s, 2); case 'SSS': return PAD(v.S, 3); }
        return t;
      });
    },
    sleep(){}
  };
  const CacheService = { getScriptCache: () => ({ get: () => null, put(){}, remove(){}, getAll: () => ({}), putAll(){}, removeAll(){} }), getUserCache(){ return this.getScriptCache(); } };
  const PropertiesService = { getScriptProperties: () => ({ getProperty: (k) => k === 'USED_APP_SPREADSHEET_ID' ? 'used-db' : null, setProperty(){}, getProperties: () => ({}) }) };
  const Session = { getScriptTimeZone: () => TZ, getActiveUser: () => ({ getEmail: () => '' }), getEffectiveUser: () => ({ getEmail: () => '' }) };
  const Logger = { log(){} };
  const LockService = { getScriptLock: () => ({ tryLock: () => true, waitLock(){}, releaseLock(){} }) };
  function measStageV40_(){} function measReadBeginV40_(){ return 0; } function measReadEndV40_(){} function measCountV40_(){} function measCallV40_(n, fn){ return typeof fn === 'function' ? fn() : undefined; } function measBeginV40_(){} function measEndV40_(){}
  function requireAuth_(){} function logDashboardDiagV37_(){} function makeDashboardDiagV37_(){ return null; }
  function errorResponse_(e){ const raw = e && e.message ? e.message : String(e || '알 수 없는 오류'); return { status: 'error', message: raw, rawMessage: raw }; }

    /* ===== 월간 Code.gs (V56) 발췌 ===== */
const SHEETS = {
  DASHBOARD: '월별대시보드',
  POSTPAID: '후불판매_월간',
  USED: '중고판매_월간',
  SUMMARY_INPUT: '종합_월간입력',
  USED_LINK: '중고앱연동',
  SETTINGS: '종합항목설정'
};
const INPUT_SETTINGS_SHEET = '입력항목설정';
const COST_SETTINGS_SHEET = '비용항목설정';
const SAVE_LOG_SHEET = '저장로그';
const MONTH_CLOSE_SNAPSHOT_SHEET = '월마감스냅샷';
const INPUT_CONFIG_CACHE_KEY = 'input_config_rows_v0922';
const COST_ITEMS_CACHE_KEY = COST_SETTINGS_SHEET + '__items_v0922';
const APP_VERSION = 'v09.4.21.38_sync_bundle_dashboard';
const APP_DISPLAY_TIMEZONE_V34 = 'Asia/Seoul';
const DATA_RANGE_CONFIG = {
  realData:   { start: '2024-07', end: '2025-12', label: '실데이터' },
  blankRange: { start: '2026-01', end: '2026-04', label: '공백구간' },
  transition: { start: '2026-05', end: '2026-05', label: '전환월' },
  liveFrom:   '2026-05'
};
const APP_CONFIG = {
  AUTH_ENABLED: false,
  ALLOWED_USERS: [],
  // v08.6.2: 외부 POST 토큰은 코드에 직접 노출하지 않고 Script Properties의 USED_LINK_SYNC_TOKEN을 우선 사용한다.
  USED_LINK_SYNC_TOKEN: '',
  // v08.6.2: 월간앱이 중고관리앱 시트를 직접 읽어올 때 사용. 중고관리앱 스프레드시트 ID를 넣어야 한다.
  USED_APP_SPREADSHEET_ID: '',
  USED_APP_SHEET_NAME: '중고폰관리',
  USED_APP_CASH_SHEET_NAME: '현금성수익',
  USED_APP_MONTHLY_CACHE_SHEET_NAME: 'CACHE_당월요약',
  USED_AUTO_SYNC_HOURS: [13, 23],
  PROFIT_GOOD_THRESHOLD: 6000000,
  PROFIT_OK_THRESHOLD: 3000000
};
const USED_APP_FIELD_ALIAS = {
  id: ['관리번호', 'ID', '원본ID', '기기ID'],
  inDate: ['입고일', '매입일', '등록일', '입고날짜'],
  brand: ['브랜드', '제조사'],
  model: ['모델명', '모델', '기종'],
  status: ['판매상태', '상태', '재고상태'],
  saleDate: ['판매일', '판매날짜', '출고일'],
  salePrice: ['판매가', '판매금액', '판매희망가', '중고판매금액', '당월판매금액', '판매합계', '판매총액', '판매액', '실판매가', '최종판매가'],
  buyPrice: ['매입가', '매입금액', '매입원가', '입고가'],
  profit: ['순마진', '순이익', '실순익', '중고순마진'],
  memo: ['메모', '비고']
};
let _SAVE_TABLE_CONTEXT_V36 = null;
let _TABLE_CACHE = {};
let _SS_HANDLE_CACHE_V0942020 = null;
let _SHEET_HANDLE_CACHE_V0942020 = {};
const COST_ITEMS_FAST_PATH_V43 = true;
let _USED_APP_SPREADSHEET_CACHE = null;
const STANDARDIZATION_SHEETS = {
  USED_TX: '중고거래_표준',
  MODEL_DICT: '모델표준_사전',
  COST_MAP: '과거비용_매핑',
  USED_AUDIT: '중고거래_검산',
  MONTHLY: '월별요약_표준',
  REVIEW: '표준화_확인필요'
};
const STANDARD_MANUAL_OVERRIDE_SHEET = '표준수정_수동입력';
let _MEAS_V40 = null;
const NOW_ANALYSIS_ENABLED_V49 = true;
const NOW_TARGET_EXAMPLE_V49 = 4000000;
const NOW_LONG_STOCK_DAYS_V49 = 60;
const NOW_VERY_LONG_STOCK_DAYS_V49 = 90;
const NOW_POSTPAID_STALE_DAYS_V49 = 7;
var NOW_YMD_CALLS_V51 = 0;
var NOW_FMT_CALLS_V52 = 0;
var NOW_YMD_MEMO_V52 = null;

function buildDashboardDataFromStandardMonthlyV09416_(monthValue) {
  const month = normalizeMonth_(monthValue);
  if (!month) throw new Error('조회월을 확인할 수 없습니다. 예: 2026-05');
  measStageV40_('std_row', 'start');
  const row = getStandardMonthlySummaryRowForInspect_(month);
  measStageV40_('std_row', 'end');
  if (!row) throw new Error('월별요약_표준에 해당 월이 없습니다: ' + month + ' / 표준화 전체 재생성(v09.4) 또는 선택월 표준요약 재생성(v09.4)을 실행하세요.');
  measStageV40_('manual_override', 'start');
  const overrideInfo = applyStandardManualOverrideToRow_(row, month);
  measStageV40_('manual_override', 'end');
  measStageV40_('dash_probe', 'start');
  const data = buildStandardMonthlyDashboardProbe_(overrideInfo.row, month);
  measStageV40_('dash_probe', 'end');
  data.dashboardSource = overrideInfo.applied ? '월별요약_표준+수동수정' : '월별요약_표준';
  data.dashboardFastMode = true;
  data.version = APP_VERSION;
  data.standardManualOverride = overrideInfo;
  data.standardMonthlyRowNumber = row._rowNumber || '';
  data.standardMonthlyStatus = data.standardMonthlyStatus || {};
  data.standardMonthlyStatus.rowNumber = row._rowNumber || '';
  data.standardMonthlyStatus.source = data.dashboardSource;
  if (overrideInfo.applied) {
    data.standardMonthlyStatus.manualOverride = 'Y';
    data.standardMonthlyStatus.manualOverrideFields = overrideInfo.fields.join(', ');
  }
  // v34: 화면 데이터를 불러온 시각은 실제 중고 동기화시각과 별도 보관한다.
  data.dataRefreshTime = formatDateTimeForApp_(new Date());
  return data;
}

function getMonthCloseStatusSafeV094165_(month) {
  try {
    return sanitizeWebAppReturnV094165_(getMonthCloseStatus_(month));
  } catch (e) {
    return {
      month: normalizeMonth_(month),
      monthLabel: makeMonthLabel_(month),
      closed: false,
      status: '확인불가',
      statusText: '월마감 확인불가',
      error: e && e.message ? e.message : String(e || '')
    };
  }
}

function sanitizeWebAppReturnV094165_(value) {
  if (value === undefined || value === null) return value === undefined ? '' : null;
  if (Object.prototype.toString.call(value) === '[object Date]') {
    if (isNaN(value.getTime())) return '';
    return formatDateTimeForApp_(value);
  }
  const t = typeof value;
  if (t === 'number' || t === 'string' || t === 'boolean') return value;
  if (Array.isArray(value)) return value.map(function(v) { return sanitizeWebAppReturnV094165_(v); });
  if (t === 'object') {
    const out = {};
    Object.keys(value).forEach(function(k) {
      const v = value[k];
      if (typeof v === 'function') return;
      out[k] = sanitizeWebAppReturnV094165_(v);
    });
    return out;
  }
  return String(value || '');
}

function appGetNowAnalysisCoreV52_(monthValue) {
  try {
    requireAuth_();
    if (!NOW_ANALYSIS_ENABLED_V49) return { status: 'disabled' };
    const month = normalizeMonth_(monthValue);
    const nowD = new Date();
    const todayStr = nowYmdV49_(nowD);
    const currentMonth = todayStr.slice(0, 7);
    if (!month || month !== currentMonth) return { status: 'not_current', month: month, currentMonth: currentMonth };
    const t0 = Date.now();
    const pf = { seg: {}, last: t0 }; const mark = function(n) { const t = Date.now(); pf.seg[n] = t - pf.last; pf.last = t; }; // v51 계측
    NOW_YMD_CALLS_V51 = 0;
    const cache = CacheService.getScriptCache();
    const cacheKey = 'ym_now_v50_' + month + '_' + todayStr;
    try {
      const hit = cache.get(cacheKey);
      if (hit) { const o = JSON.parse(hit); o.cacheHit = true; try { Logger.log('YM_NOW51 ' + JSON.stringify({ code: 'memo52', hit: true, today: todayStr, key: cacheKey, ms: Date.now() - t0 })); } catch (_) {} return o; }
    } catch (_) {}

    const y = Number(month.slice(0, 4)), m = Number(month.slice(5, 7));
    const today = Number(todayStr.slice(8, 10));
    const monthDays = new Date(y, m, 0).getDate();
    const completed = today - 1;                       // 어제까지 끝난 날 수
    const prevY = m === 1 ? y - 1 : y, prevM = m === 1 ? 12 : m - 1;
    const prevMonth = prevY + '-' + String(prevM).padStart(2, '0');
    const prevDays = new Date(prevY, prevM, 0).getDate();
    const cmpUpto = Math.min(completed, prevDays);

    mark('cacheGet');
    const rows = readUsedAppRows_();
    mark('readRows');
    let cashRows = [];
    try { cashRows = readUsedAppCashIncomeRows_(); } catch (_) { cashRows = []; }
    mark('readCash');
    let ymdAt = NOW_YMD_CALLS_V51; const ymdSeg = {}; const markY = function(n) { mark(n); ymdSeg[n] = NOW_YMD_CALLS_V51 - ymdAt; ymdAt = NOW_YMD_CALLS_V51; };

    const dayOf = function(v) { const d = usedAppDate_(v); return d ? nowYmdV49_(d) : ''; };
    const inRange = function(ymd, ym, upto) { return ymd && ymd.slice(0, 7) === ym && Number(ymd.slice(8, 10)) <= upto; };
    const rowProfit = function(r) {
      return hasUsedAppValue_(r['순마진']) ? nowNumV49_(r['순마진']) : (nowNumV49_(r['판매가']) - nowNumV49_(r['매입가']));
    };
    const usedSum = function(ym, fromDay, upto) {
      let n = 0, p = 0, sales = 0;
      rows.forEach(function(r) {
        if (usedAppStatus_(r) !== '판매완료') return;
        const d = dayOf(r['판매일']);
        if (!d || d.slice(0, 7) !== ym) return;
        const dd = Number(d.slice(8, 10));
        if (dd < fromDay || dd > upto) return;
        n++; p += rowProfit(r); sales += nowNumV49_(r['판매가']);
      });
      /* 2026-12-05: 반품·교환 환수는 반품일에 한 번 뺀다(대수는 그대로) — 월 합계(중고 DB)와 같은 기준 */
      (env.usedReturns || []).forEach(function(x) {
        const d = String(x && x.return_date || '').slice(0, 10);
        if (!d || d.slice(0, 7) !== ym) return;
        const dd = Number(d.slice(8, 10));
        if (dd < fromDay || dd > upto) return;
        p -= nowNumV49_(x.recovered);
      });
      return { count: n, profit: p, sales: sales };
    };
    const cashSum = function(ym, upto) {
      let n = 0, v = 0;
      cashRows.forEach(function(r) {
        const st = String(r['상태'] || '정상').trim() || '정상';
        if (st !== '정상') return;
        const d = dayOf(r['날짜']);
        if (!inRange(d, ym, upto)) return;
        n++; v += nowNumV49_(r['금액']);
      });
      return { count: n, total: v };
    };

    // 1) 같은 기간 비교(어제까지 끝난 날 기준)
    let compare = null;
    if (cmpUpto >= 1) {
      const cu = usedSum(month, 1, cmpUpto), pu = usedSum(prevMonth, 1, cmpUpto);
      const cc = cashSum(month, cmpUpto), pcsh = cashSum(prevMonth, cmpUpto);
      compare = {
        upto: cmpUpto, prevMonth: prevMonth,
        cur: { usedProfit: cu.profit, usedCount: cu.count, cash: cc.total, cashCount: cc.count, total: cu.profit + cc.total },
        prev: { usedProfit: pu.profit, usedCount: pu.count, cash: pcsh.total, cashCount: pcsh.count, total: pu.profit + pcsh.total }
      };
      compare.diff = compare.cur.total - compare.prev.total;
    }

    markY('compare');
    // 2) 월말 예상(중고폰 이익 + 현금성수익, 비용 차감 전). 어제까지 하루 평균 × 남은 달력 일수(오늘 포함)
    let projection = null;
    if (completed >= 3) {
      const cu = usedSum(month, 1, completed), cc = cashSum(month, completed);
      const mtd = cu.profit + cc.total;
      const perDay = mtd / completed;
      const remain = monthDays - completed;
      projection = { basisDays: completed, remainDays: remain, perDay: Math.round(perDay), mtd: mtd, estimate: Math.round(mtd + perDay * remain) };
    }

    markY('projection');
    // 3) 지금 할 일(확인된 항목만, 최대 3개)
    const todayMs = new Date(y, m - 1, today).getTime();
    let longN = 0, longCost = 0, veryLongN = 0, stockN = 0;
    rows.forEach(function(r) {
      if (usedAppStatus_(r) !== '재고중') return;
      stockN++;
      const d = usedAppDate_(r['입고일']);
      if (!d) return;
      const age = Math.floor((todayMs - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86400000);
      if (age >= NOW_LONG_STOCK_DAYS_V49) { longN++; longCost += nowNumV49_(r['매입가']); }
      if (age >= NOW_VERY_LONG_STOCK_DAYS_V49) veryLongN++;
    });
    // v50: 오래된 재고 상위 3대(모델명·보유일·매입가)
    const oldList = [];
    rows.forEach(function(r) {
      if (usedAppStatus_(r) !== '재고중') return;
      const d = usedAppDate_(r['입고일']);
      if (!d) return;
      const age = Math.floor((todayMs - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86400000);
      if (age < NOW_LONG_STOCK_DAYS_V49) return;
      oldList.push({ model: String(r['모델명'] || r['모델'] || '').trim().slice(0, 20) || '모델 미기재', days: age, cost: nowNumV49_(r['매입가']) });
    });
    oldList.sort(function(a, b) { return b.days - a.days; });
    markY('stock');
    // v50: 어제·이번 주(월요일~어제)·지난주 같은 요일까지
    let recent = null;
    if (completed >= 1) {
      const yd = usedSum(month, completed, completed), yc = cashSum(month, completed) ; const yc0 = completed > 1 ? cashSum(month, completed - 1) : { count: 0, total: 0 };
      const ydDate = new Date(y, m - 1, completed);
      const dow = 6; // v50: 최근 7일(어제 포함)
      const wkFrom = new Date(y, m - 1, completed - dow);
      const sumRange = function(a, b) { // 날짜 범위(월 경계 허용)
        let n = 0, p = 0;
        rows.forEach(function(r) {
          if (usedAppStatus_(r) !== '판매완료') return;
          const d = usedAppDate_(r['판매일']); if (!d) return;
          const t = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
          if (t < a.getTime() || t > b.getTime()) return;
          n++; p += rowProfit(r);
        });
        return { count: n, profit: p };
      };
      const thisWk = sumRange(wkFrom, ydDate);
      const lastWk = sumRange(new Date(wkFrom.getTime() - 7 * 86400000), new Date(ydDate.getTime() - 7 * 86400000));
      recent = { yesterday: nowYmdV49_(ydDate), ydCount: yd.count, ydProfit: yd.profit, ydCash: yc.total - yc0.total, weekFrom: nowYmdV49_(wkFrom), weekDays: dow + 1, week: thisWk, lastWeek: lastWk };
    }
    markY('recent');
    // v50: 이번 달 많이 팔린 모델 3개(괄호 표기·공백 무시하고 묶음)
    const modelMap = {};
    rows.forEach(function(r) {
      if (usedAppStatus_(r) !== '판매완료') return;
      const d = dayOf(r['판매일']);
      if (!d || d.slice(0, 7) !== month) return;
      const raw = String(r['모델명'] || r['모델'] || '').trim();
      if (!raw) return;
      const name = raw.replace(/\(.*?\)/g, '').trim() || raw;
      const key = name.replace(/\s/g, '').toUpperCase();
      const o = modelMap[key] || (modelMap[key] = { model: name.slice(0, 20), count: 0, profit: 0 });
      o.count++; o.profit += rowProfit(r);
    });
    const topModels = Object.keys(modelMap).map(function(k) { const o = modelMap[k]; return { model: o.model, count: o.count, profit: o.profit, avg: Math.round(o.profit / o.count) }; })
      .sort(function(a, b) { return b.count - a.count || b.profit - a.profit; }).slice(0, 3);
    markY('models');
    const todos = [];
    if (longN > 0) todos.push({ kind: 'long_stock', count: longN, cost: longCost, veryLong: veryLongN, text: NOW_LONG_STOCK_DAYS_V49 + '일 넘은 재고 ' + longN + '대(원가 ' + formatWon_(longCost) + ')' + (veryLongN ? ', 그중 ' + NOW_VERY_LONG_STOCK_DAYS_V49 + '일 넘은 ' + veryLongN + '대 가격 확인' : ' 가격 확인') });
    if (completed >= 14) {
      const a = usedSum(month, completed - 6, completed), b = usedSum(month, completed - 13, completed - 7);
      const avgA = a.count ? a.profit / a.count : 0, avgB = b.count ? b.profit / b.count : 0;
      if (a.count >= 5 && b.count >= 5 && avgB > 0 && avgA < avgB * 0.9) {
        todos.push({ kind: 'margin_drop', recentAvg: Math.round(avgA), prevAvg: Math.round(avgB), text: '최근 7일 중고 평균 마진 ' + formatWon_(Math.round(avgA)) + ' (그 전 7일 ' + formatWon_(Math.round(avgB)) + ')' });
      }
    }
    markY('marginDrop');
    // 후불 최종 입력일(저장로그)
    let postpaidLastInput = '';
    try {
      const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SAVE_LOG_SHEET);
      if (sh && sh.getLastRow() > 1) {
        const last = sh.getLastRow(), from = Math.max(2, last - 400);
        const vals = sh.getRange(from, 1, last - from + 1, Math.min(sh.getLastColumn(), 16)).getValues();
        const head = sh.getRange(1, 1, 1, Math.min(sh.getLastColumn(), 16)).getValues()[0].map(function(h) { return String(h || '').trim(); });
        const iT = head.indexOf('저장시간'), iM = head.indexOf('월'), iG = head.indexOf('입력그룹'), iN = head.indexOf('항목명'), iC = head.indexOf('변경여부'), iR = head.indexOf('결과');
        for (let k = vals.length - 1; k >= 0; k--) {
          const r = vals[k];
          if (normalizeMonth_(r[iM]) !== month || String(r[iG]).trim() !== '후불') continue;
          if (iR >= 0 && String(r[iR]).trim() && String(r[iR]).trim() !== '성공') continue;
          const t = r[iT];
          const d = t instanceof Date ? t : usedAppDate_(t);
          if (d) { postpaidLastInput = nowYmdV49_(d); break; }
        }
      }
    } catch (_) {}
    markY('saveLog');
    if (postpaidLastInput) {
      const pd = Number(postpaidLastInput.slice(8, 10)), pm = postpaidLastInput.slice(0, 7);
      const age = pm === month ? (today - pd) : today;
      if (age > NOW_POSTPAID_STALE_DAYS_V49) todos.push({ kind: 'postpaid_stale', days: age, text: '후불 마지막 입력 ' + postpaidLastInput.slice(5).replace('-', '/') + ' (' + age + '일 전)' });
    }

    const out = {
      status: 'success', version: APP_VERSION + '+now50', month: month, today: todayStr, monthDays: monthDays,
      compare: compare, projection: projection,
      target: { example: NOW_TARGET_EXAMPLE_V49, confirmed: false },
      todos: todos.slice(0, 3), stock: { count: stockN, long: longN, veryLong: veryLongN, oldest: oldList.slice(0, 3) }, recent: recent, topModels: topModels,
      postpaidLastInput: postpaidLastInput, serverMs: Date.now() - t0, cacheHit: false
    };
    let cachePut = 'ok';
    try { cache.put(cacheKey, JSON.stringify(out), 600); } catch (e) { cachePut = 'fail'; }
    mark('cachePut');
    try { Logger.log('YM_NOW49 ' + JSON.stringify({ month: month, ms: out.serverMs, cmp: compare ? compare.diff : null, todos: out.todos.length }));
      Logger.log('YM_NOW51 ' + JSON.stringify({ code: 'memo52', fmt: NOW_FMT_CALLS_V52, hit: false, today: todayStr, basis: recent ? recent.yesterday : null, key: cacheKey, rows: rows.length, cashRows: cashRows.length, ymd: NOW_YMD_CALLS_V51, ymdSeg: ymdSeg, seg: pf.seg, cachePut: cachePut })); } catch (_) {}
    return out;
  } catch (e) {
    return { status: 'error', message: String(e && e.message ? e.message : e).slice(0, 200) };
  }
}

function normalizeMonth_(value) {
  if (!value) return '';

  if (value instanceof Date) {
    return Utilities.formatDate(value, Session.getScriptTimeZone(), 'yyyy-MM');
  }

  const s = String(value).trim();

  const match = s.match(/^(\d{4})[-./년\s]?(\d{1,2})/);
  if (!match) return '';

  return match[1] + '-' + String(match[2]).padStart(2, '0');
}

function getStandardMonthlySummaryRowForInspect_(month) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(STANDARDIZATION_SHEETS.MONTHLY);
  if (!sheet) return null;
  const target = normalizeMonth_(month);
  const rows = getStandardSheetObjects_(sheet);
  for (let i = 0; i < rows.length; i++) {
    if (normalizeMonth_(rows[i]['월']) === target) {
      const found = Object.assign({}, rows[i]);
      found._rowNumber = i + 2; // getStandardSheetObjects_는 1행 헤더 제외 객체 배열
      return found;
    }
  }
  return null;
}

function applyStandardManualOverrideToRow_(standardRow, monthValue) {
  const month = normalizeMonth_(monthValue || (standardRow && standardRow['월']));
  const base = Object.assign({}, standardRow || {});
  const override = getStandardManualOverrideForMonth_(month);
  if (!override || !override.applied) return { row: base, applied: false, fields: [], memo: '' };

  const fields = [];
  function applyNumber_(inputKey, rowKey, absValue) {
    const raw = override.row[inputKey];
    if (raw === null || raw === undefined || String(raw).trim() === '') return;
    const v = absValue ? Math.abs(n_(raw)) : n_(raw);
    base[rowKey] = v;
    fields.push(rowKey);
  }

  applyNumber_('중고판매대수_수동', '중고판매대수', false);
  applyNumber_('중고판매금액_수동', '이달판매', true);
  applyNumber_('중고매입수량_수동', '중고매입수량', false);
  applyNumber_('중고매입금액_수동', '이달매입', true);
  applyNumber_('재고수량_수동', '재고수량', false);
  applyNumber_('재고원가_수동', '재고원가', true);

  const postpaidCount = n_(base['후불판매대수']);
  const usedCount = n_(base['중고판매대수']);
  if (fields.indexOf('중고판매대수') >= 0) {
    base['총판매대수'] = postpaidCount + usedCount;
  }
  const sales = Math.abs(n_(base['이달판매']));
  const purchase = Math.abs(n_(base['이달매입']));
  if (sales || purchase) {
    base['매입비율'] = sales ? purchase / sales : 0;
  }

  if (fields.length) {
    base['수동수정여부'] = 'Y';
    base['수동수정항목'] = fields.join(', ');
    base['수동수정메모'] = override.memo || '';
    base['수동수정일'] = override.updatedAt || '';
  }

  return { row: base, applied: fields.length > 0, fields: fields, memo: override.memo || '', updatedAt: override.updatedAt || '' };
}

function buildStandardMonthlyDashboardProbe_(row, month) {
  row = row || {};
  const totalProfit = n_(row['이달순이익'] || row['표준순이익']);
  const postpaidTotal = n_(row['후불수익']);
  const usedTotal = n_(row['중고수익']);
  const usedCashIncome = n_(row['현금매출합계']);
  const usedPhoneProfit = n_(row['중고폰판매이익']) || (usedTotal - usedCashIncome);
  const usedCashIncomeCount = n_(row['현금성건수']);
  const fixedExpense = Math.abs(n_(row['고정비용']));
  const variableExpense = Math.abs(n_(row['변동지출']));
  const specialExpense = Math.abs(n_(row['특수비']));
  const totalSales = Math.abs(n_(row['이달판매']));
  const totalPurchase = Math.abs(n_(row['이달매입']));
  const postpaidCount = n_(row['후불판매대수']);
  const usedCount = n_(row['중고판매대수']);
  const totalCount = n_(row['총판매대수']) || postpaidCount + usedCount;
  const buyCount = n_(row['중고매입수량']);
  const stockCount = n_(row['재고수량']);
  const stockCost = Math.abs(n_(row['재고원가']));
  const longStockCount = n_(row['장기재고수량']);
  const displayStockCount = stockCount || longStockCount;
  const displayStockCountText = displayStockCount ? displayStockCount + '대' : '미입력';
  const displayStockCountSource = stockCount ? '표준 재고수량' : (longStockCount ? '장기재고수량' : '미입력');
  // v37: 현재월 일평균은 시트 행에 저장된 값이 아니라 오늘(한국시간) 경과일수로 읽을 때 다시 계산한다.
  // 시트·원장은 읽거나 쓰지 않고, 이미 읽은 월 누적값만 사용한다. 과거월/미래월은 저장된 값을 그대로 쓴다.
  const rowDailySalesV37 = n_(row['일일수익']);
  const rowDailyCostV37 = n_(row['일일비용']);
  const rowBasisDaysV37 = n_(row['기준일수']);
  const basisDaysV37 = currentMonthElapsedDaysV37_(month);
  const dailySales = basisDaysV37 > 0 ? roundWon_((postpaidTotal + usedTotal) / basisDaysV37) : rowDailySalesV37;
  const dailyCost = basisDaysV37 > 0 ? roundWon_((fixedExpense + variableExpense) / basisDaysV37) : rowDailyCostV37;
  const dailyBasisDaysV37 = basisDaysV37 > 0 ? basisDaysV37 : rowBasisDaysV37;
  const dailyBasisRefreshedV37 = basisDaysV37 > 0 && rowBasisDaysV37 !== basisDaysV37;
  const purchaseSalesRatio = totalSales ? totalPurchase / totalSales : 0;
  const positiveSum = Math.max(0, postpaidTotal) + Math.max(0, usedTotal);
  const postpaidPositiveShare = positiveSum ? Math.max(0, postpaidTotal) / positiveSum : 0;
  const usedPositiveShare = positiveSum ? Math.max(0, usedTotal) / positiveSum : 0;
  const postpaidRatio = totalProfit ? postpaidTotal / totalProfit : 0;
  const usedRatio = totalProfit ? usedTotal / totalProfit : 0;
  const status = buildStatus_(totalProfit, 0, totalPurchase, totalSales);
  measStageV40_('probe_sync_meta', 'start');
  const usedSyncMetaV34 = getUsedLinkSyncMetaLightV34_(month);
  measStageV40_('probe_sync_meta', 'end');
  const actualUsedSyncTimeV34 = usedSyncMetaV34.syncTime || '';

  const fixedTop3 = makeStandardMonthlyPseudoTop3_('고정비용', fixedExpense);
  const variableTop3 = makeStandardMonthlyPseudoTop3_('변동지출', variableExpense);
  const specialTop3 = specialExpense ? makeStandardMonthlyPseudoTop3_('특수비', specialExpense) : [];

  const baseCostDetails = {
    fixedTotal: fixedExpense,
    fixedTotalText: formatWon_(fixedExpense),
    variableTotal: variableExpense,
    variableTotalText: formatWon_(variableExpense),
    specialTotal: specialExpense,
    specialTotalText: formatWon_(specialExpense),
    receivableTotal: Math.abs(n_(row['미수금참고'])),
    receivableTotalText: formatWon_(Math.abs(n_(row['미수금참고']))),
    total: fixedExpense + variableExpense + specialExpense,
    totalText: formatWon_(fixedExpense + variableExpense + specialExpense),
    fixed: fixedTop3,
    variable: variableTop3,
    special: specialTop3,
    fixedTop3: fixedTop3,
    variableTop3: variableTop3,
    specialTop3: specialTop3,
    issueLine: specialExpense ? '특수/이슈비 ' + formatWon_(specialExpense) + ' 발생' : '특수/이슈비 발생 없음'
  };
  measStageV40_('probe_cost_details', 'start');
  const costDetails = mergeStandardMonthlyCostDetailsFromInput_(month, baseCostDetails);
  measStageV40_('probe_cost_details', 'end');
  measStageV40_('probe_profit_compare', 'start');
  const profitCompare = getStandardMonthlyActualProfitCompare_(month, totalProfit);
  measStageV40_('probe_profit_compare', 'end');
  measStageV40_('probe_past_baseline', 'start');
  const usedPastBaseline = getUsedPastBaselineV0942019_(month, usedTotal);
  measStageV40_('probe_past_baseline', 'end');
  const prevUsedTotal = profitCompare.hasPrev ? n_(profitCompare.prevUsedTotal) : 0;
  const totalRevenue = Math.max(0, postpaidTotal) + Math.max(0, usedTotal);
  const totalExpense = fixedExpense + variableExpense + specialExpense;
  const postpaidDiff = profitCompare.hasPrev ? postpaidTotal - n_(profitCompare.prevPostpaidTotal) : 0;
  const usedDiff = profitCompare.hasPrev ? usedTotal - n_(profitCompare.prevUsedTotal) : 0;
  const usedDiffRate = profitCompare.hasPrev && prevUsedTotal ? Math.round((usedDiff / Math.abs(prevUsedTotal) * 100) * 10) / 10 : null;
  const fixedExpenseDiff = profitCompare.hasPrev ? fixedExpense - Math.abs(n_(profitCompare.prevFixedExpense)) : 0;
  const variableExpenseDiff = profitCompare.hasPrev ? variableExpense - Math.abs(n_(profitCompare.prevVariableExpense)) : 0;
  const specialExpenseDiff = profitCompare.hasPrev ? specialExpense - Math.abs(n_(profitCompare.prevSpecialExpense)) : 0;
  const postpaidCountDiff = profitCompare.hasPrev ? postpaidCount - n_(profitCompare.prevPostpaidCount) : 0;
  const usedCountDiff = profitCompare.hasPrev ? usedCount - n_(profitCompare.prevUsedCount) : 0;
  const totalCountDiff = profitCompare.hasPrev ? totalCount - n_(profitCompare.prevTotalCount) : 0;
  measStageV40_('probe_recent_flow', 'start');
  const profitRecentFlow = buildStandardMonthlyRecentProfitFlowV09418_(month, 3);
  measStageV40_('probe_recent_flow', 'end');

  measStageV40_('probe_memo_lines', 'start');
  const memoLines = buildStandardMonthlyDashboardMemoLines_(row, month, {
    totalProfit: totalProfit,
    postpaidTotal: postpaidTotal,
    usedTotal: usedTotal,
    fixedExpense: fixedExpense,
    variableExpense: variableExpense,
    specialExpense: specialExpense,
    totalPurchase: totalPurchase,
    totalSales: totalSales,
    profitCompare: profitCompare,
    costDetails: costDetails,
    usedCount: usedCount,
    buyCount: buyCount,
    stockCount: stockCount,
    stockCost: stockCost
  });
  measStageV40_('probe_memo_lines', 'end');

  return {
    month: month,
    monthLabel: makeMonthLabel_(month),
    monthRangeInfo: getMonthRangeInfo_(month),
    appFinalizedAt: formatDateTimeForApp_(new Date()),
    prevMonth: getPrevMonth_(month),
    status: status,
    targetText: '목표 미설정',
    totalRevenue: totalRevenue,
    totalRevenueText: formatWon_(totalRevenue),
    totalExpense: totalExpense,
    totalExpenseText: formatWon_(totalExpense),
    postpaidDiff: postpaidDiff,
    postpaidDiffText: formatSignedWon_(postpaidDiff),
    usedDiff: usedDiff,
    usedDiffText: formatSignedWon_(usedDiff),
    usedPrevTotal: prevUsedTotal,
    usedPrevTotalText: profitCompare.hasPrev ? formatWon_(prevUsedTotal) : '전월 없음',
    usedDiffRate: usedDiffRate,
    usedDiffRateText: usedDiffRate === null ? '' : ((usedDiffRate > 0 ? '+' : '') + usedDiffRate.toFixed(1) + '%'),
    usedPastBaseline: usedPastBaseline,
    usedPastAverage: usedPastBaseline.average || 0,
    usedPastAverageText: usedPastBaseline.averageText || '기준 부족',
    usedPastFlowText: usedPastBaseline.flowText || '기준 부족',
    usedPastDiff: usedPastBaseline.diff || 0,
    usedPastDiffText: usedPastBaseline.diffText || '+0원',
    usedPastRateText: usedPastBaseline.rateText || '',
    usedPastBasisText: usedPastBaseline.basisText || '',
    fixedExpenseDiff: fixedExpenseDiff,
    fixedExpenseDiffText: formatSignedWon_(fixedExpenseDiff),
    variableExpenseDiff: variableExpenseDiff,
    variableExpenseDiffText: formatSignedWon_(variableExpenseDiff),
    specialExpenseDiff: specialExpenseDiff,
    specialExpenseDiffText: formatSignedWon_(specialExpenseDiff),
    profitRecentFlow: profitRecentFlow,
    totalProfit: totalProfit,
    totalProfitText: formatWon_(totalProfit),
    // v09.4.17.6: 특수/공백/전환월 기준을 따로 막지 않고 직전월과 실제 비교한다.
    // 전월 비교값이 없으면 화면 안정성을 위해 +0원으로 표시한다.
    profitDiff: profitCompare.diff,
    prevDataAvailable: true,
    profitDiffText: profitCompare.text,
    totalSales: totalSales,
    totalSalesText: formatWon_(totalSales),
    salesDiff: 0,
    prevSalesDataAvailable: true,
    salesDiffText: '+0원',
    totalPurchase: totalPurchase,
    totalPurchaseText: formatWon_(totalPurchase),
    withdraw: null,
    withdrawText: '미입력',
    livingCost: null,
    livingCostText: '미입력',
    cashAfter: null,
    cashAfterText: '판단보류',
    withdrawMissing: true,
    livingCostMissing: true,
    postpaidTotal: postpaidTotal,
    postpaidTotalText: formatWon_(postpaidTotal),
    usedTotal: usedTotal,
    usedTotalText: formatWon_(usedTotal),
    usedPhoneProfit: usedPhoneProfit,
    usedPhoneProfitText: formatWon_(usedPhoneProfit),
    usedCashIncome: usedCashIncome,
    usedCashIncomeText: formatWon_(usedCashIncome),
    usedCashIncomeCount: usedCashIncomeCount,
    usedCashIncomeCountText: usedCashIncomeCount ? usedCashIncomeCount + '건' : '0건',
    usedIntegratedProfit: usedTotal,
    usedIntegratedProfitText: formatWon_(usedTotal),
    usedLinkMissing: false,
    postpaidRatio: postpaidRatio,
    usedRatio: usedRatio,
    postpaidRatioText: totalProfit ? (postpaidRatio * 100).toFixed(1) + '%' : '-',
    usedRatioText: totalProfit ? (usedRatio * 100).toFixed(1) + '%' : '-',
    postpaidContributionText: contributionText_(postpaidTotal, totalProfit),
    usedContributionText: contributionText_(usedTotal, totalProfit),
    postpaidPositiveShare: postpaidPositiveShare,
    usedPositiveShare: usedPositiveShare,
    postpaidPositiveShareText: positiveSum ? (postpaidPositiveShare * 100).toFixed(1) + '%' : '-',
    usedPositiveShareText: positiveSum ? (usedPositiveShare * 100).toFixed(1) + '%' : '-',
    totalCount: totalCount,
    totalCountText: totalCount + '대',
    postpaidCount: postpaidCount,
    postpaidCountText: postpaidCount + '대',
    usedCount: usedCount,
    usedCountText: usedCount + '대',
    postpaidCountDiff: postpaidCountDiff,
    postpaidCountDiffText: formatSignedCount_(postpaidCountDiff),
    usedCountDiff: usedCountDiff,
    usedCountDiffText: formatSignedCount_(usedCountDiff),
    totalCountDiff: totalCountDiff,
    totalCountDiffText: formatSignedCount_(totalCountDiff),
    countPrevAvailable: !!profitCompare.hasPrev,
    buyCount: buyCount,
    buyCountText: buyCount ? buyCount + '대' : '0대',
    buyTotal: totalPurchase,
    buyTotalText: formatWon_(totalPurchase),
    dailySales: dailySales,
    dailySalesText: formatWon_(dailySales),
    dailyProfit: dailySales,
    dailyProfitText: formatWon_(dailySales),
    dailyCost: dailyCost,
    dailyCostText: formatWon_(dailyCost),
    dailyBasisDays: dailyBasisDaysV37,
    dailyBasisRowDays: rowBasisDaysV37,
    dailyBasisRefreshed: dailyBasisRefreshedV37,
    targetProfit: 0,
    targetProfitText: '미설정',
    targetRate: 0,
    targetRateText: '0.0%',
    purchaseSalesRatio: purchaseSalesRatio,
    purchaseSalesRatioText: totalSales ? (purchaseSalesRatio * 100).toFixed(1) + '%' : '-',
    postpaidProfit: postpaidTotal,
    postpaidProfitText: formatWon_(postpaidTotal),
    postpaidDeduct: 0,
    postpaidDeductText: '0원',
    postpaidDelta: 0,
    postpaidDeltaText: '0대',
    usedBaseProfit: usedTotal,
    usedBaseProfitText: formatWon_(usedTotal),
    usedDeduct: 0,
    usedDeductText: '0원',
    usedSalesAmount: totalSales,
    usedSalesAmountText: totalSales ? formatWon_(totalSales) : '연동 전',
    usedCostAmount: 0,
    usedCostAmountText: '미입력',
    usedStockBalance: stockCost,
    usedStockBalanceText: stockCost ? formatWon_(stockCost) : '연동 전',
    stockCount: stockCount,
    stockCountText: stockCount ? stockCount + '대' : '0대',
    usedDisplayStockCount: displayStockCount,
    usedDisplayStockCountText: displayStockCountText,
    usedDisplayStockCountSource: displayStockCountSource,
    usedMonthlyPurchase: totalPurchase,
    usedMonthlyPurchaseText: formatWon_(totalPurchase),
    usedMonthlySales: totalSales,
    usedMonthlySalesText: totalSales ? formatWon_(totalSales) : '연동 전',
    usedLinkHasSales: totalSales > 0,
    usedLinkHasPurchase: totalPurchase > 0,
    usedLinkHasStock: stockCost > 0 || stockCount > 0,
    usedLinkStatus: {
      exists: true,
      complete: true,
      coreReady: true,
      ok: true,
      status: '정상',
      statusText: row['중고연동상태'] || '월별요약_표준',
      syncTime: actualUsedSyncTimeV34,
      lastSyncTime: actualUsedSyncTimeV34,
      syncSource: usedSyncMetaV34.source || ''
    },
    usedLinkSyncTime: actualUsedSyncTimeV34,
    usedLinkSyncSource: usedSyncMetaV34.source || '',
    latestUsedLinkMonth: '',
    latestUsedLinkMonthLabel: '',
    usedLongStockCount: longStockCount,
    usedLongStockCountText: longStockCount ? longStockCount + '대' : '연동 전',
    recentFlow: [],
    fixedExpense: fixedExpense,
    fixedExpenseText: formatWon_(fixedExpense),
    variableExpense: variableExpense,
    variableExpenseText: formatWon_(variableExpense),
    specialExpense: specialExpense,
    specialExpenseText: formatWon_(specialExpense),
    costDetails: costDetails,
    fixedTop3: costDetails.fixedTop3 || fixedTop3,
    variableTop3: costDetails.variableTop3 || variableTop3,
    detailSections: measCallV40_('probe_detail_sections', function() { return makeStandardMonthlyProbeDetailSections_(row); }),
    memoLines: memoLines,
    dashboardSource: '월별요약_표준',
    dashboardFastMode: true,
    standardMonthlyStatus: {
      dataType: row['데이터구분'] || '',
      standardState: row['표준화상태'] || '',
      auditState: row['검산상태'] || '',
      includeStats: row['통계포함'] || '',
      updatedAt: row['최종갱신'] || ''
    }
  };
}

function formatDateTimeForApp_(value) {
  if (!value) return '';
  try {
    const d = value instanceof Date ? value : new Date(value);
    if (isNaN(d.getTime())) return String(value || '');
    // 프로젝트/시트 시간대와 관계없이 앱 표시시간은 한국시간으로 고정한다.
    return Utilities.formatDate(d, APP_DISPLAY_TIMEZONE_V34, 'MM/dd HH:mm:ss');
  } catch (e) {
    return String(value || '');
  }
}

function getMonthCloseStatus_(monthValue) {
  const month = normalizeMonth_(monthValue);
  if (!month) return { month: '', closed: false, status: '미마감', statusText: '미마감' };

  const rows = getSheetRows_(MONTH_CLOSE_SNAPSHOT_SHEET);
  if (!rows || !rows.length) {
    return { month: month, monthLabel: makeMonthLabel_(month), closed: false, status: '미마감', statusText: '미마감' };
  }

  let row = null;
  for (let i = rows.length - 1; i >= 0; i--) {
    if (rows[i] && rows[i]._month === month) {
      row = rows[i];
      break;
    }
  }

  if (!row) {
    return { month: month, monthLabel: makeMonthLabel_(month), closed: false, status: '미마감', statusText: '미마감' };
  }

  const status = String(row['마감상태'] || '').trim();
  const closed = status === '마감';
  return {
    month: month,
    monthLabel: makeMonthLabel_(month),
    closed: closed,
    status: status || '미마감',
    statusText: closed ? '마감 완료' : (status === '해제' ? '마감 해제' : '미마감'),
    closedAt: formatMaybeDateTimeForApp_(row['마감시간']),
    reopenedAt: formatMaybeDateTimeForApp_(row['마감해제시간']),
    closeId: row['마감ID'] || '',
    user: row['사용자'] || '',
    totalProfit: n_(row['당월순익']),
    totalProfitText: row['당월순익'] === '' || row['당월순익'] === null || row['당월순익'] === undefined ? '-' : formatWon_(n_(row['당월순익'])),
    memo: row['메모'] || ''
  };
}

function makeMonthLabel_(month) {
  const m = normalizeMonth_(month);
  if (!m) return '';
  const parts = m.split('-');
  return parts[0] + '년 ' + Number(parts[1]) + '월';
}

function nowYmdV49_(d) {
  NOW_YMD_CALLS_V51++;
  const memo = NOW_YMD_MEMO_V52;
  if (memo && d instanceof Date) {
    const k = d.getTime();
    if (!isNaN(k)) {
      const hit = memo.map[k];
      if (hit !== undefined) return hit;
      if (memo.tz === null) memo.tz = Session.getScriptTimeZone(); // 시간대는 기존과 같은 값을 요청당 한 번만 읽는다
      NOW_FMT_CALLS_V52++;
      const s = Utilities.formatDate(d, memo.tz, 'yyyy-MM-dd');
      memo.map[k] = s;
      return s;
    }
  }
  NOW_FMT_CALLS_V52++;
  const tz = Session.getScriptTimeZone();
  return Utilities.formatDate(d, tz, 'yyyy-MM-dd');
}

function mark(stage, status, message, note) {
    try {
      const now = Date.now();
      records.push({
        recordedAt: new Date(),
        stage: String(stage || ''),
        elapsedMs: Math.max(0, now - lastMs),
        totalMs: Math.max(0, now - startMs),
        status: String(status || 'success'),
        message: String(message || ''),
        note: String(note || '')
      });
      lastMs = now;
    } catch (e) {}
  }

function readUsedAppRows_() {
  const sheet = openUsedAppSheet_();
  const values = sheet.getDataRange().getValues();
  if (!values || values.length < 2) return [];
  const headers = values[0].map(function(h) { return String(h || '').trim(); });
  const headerMap = assertUsedAppColumns_(headers);
  return values.slice(1).filter(function(row) {
    return row.some(function(v) { return String(v || '').trim() !== ''; });
  }).map(function(row) {
    const obj = {};
    headers.forEach(function(h, i) { if (h) obj[h] = row[i]; });
    return normalizeUsedAppRow_(obj, headerMap);
  });
}

function readUsedAppCashIncomeRows_() {
  const sheet = openUsedAppCashIncomeSheet_();
  if (!sheet) return [];
  const values = sheet.getDataRange().getValues();
  if (!values || values.length < 2) return [];
  const headers = values[0].map(function(h) { return String(h || '').trim(); });
  return values.slice(1).filter(function(row) {
    return row.some(function(v) { return String(v || '').trim() !== ''; });
  }).map(function(row) {
    const obj = {};
    headers.forEach(function(h, i) { if (h) obj[h] = row[i]; });
    return obj;
  });
}

function usedAppDate_(v) {
  return safeDateLocal_(v);
}

function hasUsedAppValue_(v) {
  return !(v === null || v === undefined || String(v).trim() === '');
}

function nowNumV49_(v) {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  const s = String(v).replace(/[,원\s]/g, '');
  if (!s || /^#/.test(s)) return 0;
  const n = Number(s);
  return isFinite(n) ? n : 0;
}

function usedAppStatus_(row) {
  return String(row['판매상태'] || '재고중').trim() || '재고중';
}

function formatWon_(v) {
  const n = roundWon_(v);
  return n.toLocaleString('ko-KR') + '원';
}

function getStandardSheetObjects_(sheet) {
  if (!sheet || sheet.getLastRow() < 2) return [];
  const cacheKey = '__standardSheet_' + sheet.getSheetId();
  if (_TABLE_CACHE[cacheKey]) return _TABLE_CACHE[cacheKey];
  const stdNameV40 = _MEAS_V40 ? ('std_' + sheet.getName() + '#' + sheet.getSheetId()) : '';
  const readT0V40 = measReadBeginV40_('std', stdNameV40);
  const values = sheet.getDataRange().getValues();
  measReadEndV40_('std', stdNameV40, readT0V40, values.length);
  const headers = values[0].map(function(v) { return String(v || '').trim(); });
  const result = values.slice(1).map(function(row, idx) {
    const obj = { _rowNumber: idx + 2 };
    headers.forEach(function(h, i) { if (h) obj[h] = row[i]; });
    return obj;
  });
  _TABLE_CACHE[cacheKey] = result;
  return result;
}

function getStandardManualOverrideForMonth_(monthValue) {
  const month = normalizeMonth_(monthValue);
  if (!month) return null;

  const cacheKey = '__manualOverride__rows';
  if (!_TABLE_CACHE[cacheKey]) {
    measStageV40_('manual_sheet_open', 'start');
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(STANDARD_MANUAL_OVERRIDE_SHEET);
    const manualRowsV40 = (_MEAS_V40 && sheet) ? sheet.getLastRow() : -1; // 측정 중일 때만 호출
    measStageV40_('manual_sheet_open', 'end', { rows: manualRowsV40 });
    if (!sheet || sheet.getLastRow() < 2) {
      _TABLE_CACHE[cacheKey] = [];
    } else {
      const manualT0V40 = measReadBeginV40_('manual', STANDARD_MANUAL_OVERRIDE_SHEET);
      const values = sheet.getDataRange().getValues();
      measReadEndV40_('manual', STANDARD_MANUAL_OVERRIDE_SHEET, manualT0V40, values.length);
      const headers = values[0].map(function(h) { return String(h || '').trim(); });
      _TABLE_CACHE[cacheKey] = values.slice(1).map(function(row) {
        const obj = {};
        headers.forEach(function(h, i) { if (h) obj[h] = row[i]; });
        obj._monthKey = normalizeMonth_(obj['월']);
        return obj;
      });
    }
  }

  const rows = _TABLE_CACHE[cacheKey].filter(function(obj) { return obj._monthKey === month; });
  if (!rows.length) return null;

  // 같은 월이 여러 줄이면 아래쪽 행을 최종값으로 사용한다.
  const row = rows[rows.length - 1];
  const enabledRaw = String(row['적용여부'] || '').trim().toUpperCase();
  if (enabledRaw === 'N' || enabledRaw === 'FALSE' || enabledRaw === '미적용') return { applied: false, row: row };

  const valueKeys = ['중고판매대수_수동','중고판매금액_수동','중고매입수량_수동','중고매입금액_수동','재고수량_수동','재고원가_수동'];
  const hasValue = valueKeys.some(function(k) {
    const v = row[k];
    return v !== null && v !== undefined && String(v).trim() !== '';
  });
  return { applied: hasValue, row: row, memo: row['메모'] || '', updatedAt: row['수정일'] || '' };
}

function applyNumber_(inputKey, rowKey, absValue) {
    const raw = override.row[inputKey];
    if (raw === null || raw === undefined || String(raw).trim() === '') return;
    const v = absValue ? Math.abs(n_(raw)) : n_(raw);
    base[rowKey] = v;
    fields.push(rowKey);
  }

function n_(v) {
  if (v === null || v === undefined || v === '') return 0;
  return Number(String(v).replace(/,/g, '').replace(/원/g, '').replace(/대/g, '').replace(/건/g, '').replace(/개/g, '').trim()) || 0;
}

function currentMonthElapsedDaysV37_(month) {
  const m = normalizeMonth_(month);
  if (!m) return 0;
  const now = new Date();
  if (m !== Utilities.formatDate(now, 'Asia/Seoul', 'yyyy-MM')) return 0;
  return Math.max(1, Number(Utilities.formatDate(now, 'Asia/Seoul', 'd')) || 1);
}

function roundWon_(v) {
  const n = n_(v);
  // JavaScript Math.round는 음수 .5에서 사용자가 기대하는 원단위 반올림과 다르게 보일 수 있어 절댓값 기준으로 처리한다.
  return n < 0 ? -Math.round(Math.abs(n)) : Math.round(n);
}

function buildStatus_(profit, target, purchase, sales) {
  // v06.2+: 출금/생활비는 순익 확정 후 확인하는 현금흐름 참고값이므로
  // 메인 상태판단에는 반영하지 않는다.
  // v06.5: 목표가 설정되어 있으면 목표 기준을 우선하고, 목표가 없을 때 매입주의를 보조 판단으로 사용한다.
  if (profit <= 0) return '위험';

  if (target > 0) {
    const rate = profit / target;
    if (rate >= 1) return '좋음';
    if (rate >= 0.8) return '양호';
    if (rate >= 0.6) return '보통';
    return '주의';
  }

  if (sales > 0 && purchase > sales) return '매입주의';
  if (sales > 0 && purchase / sales > 0.55) return '매입확인';

  return '보통';
}

function getUsedLinkSyncMetaLightV34_(monthValue) {
  const month = normalizeMonth_(monthValue);
  if (!month) return { syncTime: '', source: '', raw: '' };
  try {
    const sheet = getSheetByNameCachedV0942020_(SHEETS.USED_LINK);
    if (!sheet || sheet.getLastRow() < 2) return { syncTime: '', source: '', raw: '' };
    const headers = getHeaderValues_(sheet);
    const rowNumber = findMonthRowNumberLightV0942020_(sheet, headers, month);
    if (!rowNumber) return { syncTime: '', source: '', raw: '' };
    const row = sheet.getRange(rowNumber, 1, 1, headers.length).getValues()[0];
    const syncAliases = ['동기화시간', '동기화시각', '마지막동기화', '업데이트시간'];
    let raw = '';
    for (let i = 0; i < syncAliases.length; i++) {
      const idx = headers.indexOf(syncAliases[i]);
      if (idx >= 0 && row[idx] !== '' && row[idx] !== null && row[idx] !== undefined) {
        raw = row[idx];
        break;
      }
    }
    const sourceIdx = headers.indexOf('동기화출처');
    const source = sourceIdx >= 0 ? String(row[sourceIdx] || '') : '';
    return {
      syncTime: raw ? formatDateTimeForApp_(raw) : '',
      source: source,
      raw: raw || ''
    };
  } catch (e) {
    return { syncTime: '', source: '', raw: '' };
  }
}

function makeStandardMonthlyPseudoTop3_(label, amount) {
  amount = Math.abs(n_(amount));
  if (!amount) return [];
  return [{
    name: label,
    amount: amount,
    amountText: formatWon_(amount),
    ratio: 1,
    percent: 100,
    value: amount,
    valueText: formatWon_(amount),
    note: '월별요약_표준 합계',
    negative: false,
    barPercent: 100
  }];
}

function mergeStandardMonthlyCostDetailsFromInput_(month, baseCostDetails) {
  baseCostDetails = baseCostDetails || {};
  try {
    const prevMonth = getPrevMonth_(month);
    measStageV40_('cost_rows', 'start');
    const postpaid = getRowByMonth_(SHEETS.POSTPAID, month);
    const used = getRowByMonth_(SHEETS.USED, month);
    const postpaidPrev = getRowByMonth_(SHEETS.POSTPAID, prevMonth);
    const usedPrev = getRowByMonth_(SHEETS.USED, prevMonth);
    measStageV40_('cost_rows', 'end');
    measStageV40_('cost_payload', 'start');
    const detail = buildCostDetailPayload_(month, postpaid, used, postpaidPrev, usedPrev);
    measStageV40_('cost_payload', 'end');
    // v45: 출금·생활비는 입력한 달에만 변동비용 상세에 '참고'로 보여준다. 변동비용 목록·합계·TOP3·손익 계산에는 넣지 않고 별도 필드로만 전달한다.
    measStageV40_('cash_ref', 'start');
    const cashReference = buildCashReferenceRowsV45_(month);
    measStageV40_('cash_ref', 'end', { n: cashReference.length });
    const fixed = detail.fixed && detail.fixed.length ? detail.fixed : (baseCostDetails.fixed || []);
    const variable = detail.variable && detail.variable.length ? detail.variable : (baseCostDetails.variable || []);
    const special = detail.special && detail.special.length ? detail.special : (baseCostDetails.special || []);
    const fixedTop3 = detail.fixedTop3 && detail.fixedTop3.length ? detail.fixedTop3 : (baseCostDetails.fixedTop3 || baseCostDetails.fixed || []);
    const variableTop3 = detail.variableTop3 && detail.variableTop3.length ? detail.variableTop3 : (baseCostDetails.variableTop3 || baseCostDetails.variable || []);
    const specialTop3 = detail.specialTop3 && detail.specialTop3.length ? detail.specialTop3 : (baseCostDetails.specialTop3 || baseCostDetails.special || []);
    return Object.assign({}, baseCostDetails, {
      items: detail.items || [],
      fixed: fixed,
      variable: variable,
      special: special,
      receivable: detail.receivable || [],
      fixedTop3: fixedTop3,
      variableTop3: variableTop3,
      specialTop3: specialTop3,
      cashReference: cashReference,
      detailSource: '입력원본 상세 + 월별요약_표준 합계'
    });
  } catch (e) {
    return baseCostDetails;
  }
}

function getStandardMonthlyActualProfitCompare_(month, currentTotalProfit) {
  const currentMonth = normalizeMonth_(month);
  const prevMonth = getPrevMonth_(currentMonth);
  if (!prevMonth) return { diff: 0, text: '+0원', prevMonth: '', prevTotalProfit: 0, hasPrev: false, prevRow: null };

  try {
    const prevRowRaw = getStandardMonthlySummaryRowForInspect_(prevMonth);
    if (!prevRowRaw) return { diff: 0, text: '+0원', prevMonth: prevMonth, prevTotalProfit: 0, hasPrev: false, prevRow: null };

    let prevRow = Object.assign({}, prevRowRaw);
    try {
      const overrideInfo = applyStandardManualOverrideToRow_(prevRowRaw, prevMonth);
      if (overrideInfo && overrideInfo.row) prevRow = overrideInfo.row;
    } catch (overrideErr) {}

    const prevTotalProfit = n_(prevRow['이달순이익'] || prevRow['표준순이익']);
    const diff = n_(currentTotalProfit) - prevTotalProfit;
    return {
      diff: diff,
      text: formatSignedWon_(diff),
      prevMonth: prevMonth,
      prevTotalProfit: prevTotalProfit,
      prevPostpaidTotal: n_(prevRow['후불수익']),
      prevUsedTotal: n_(prevRow['중고수익']),
      prevFixedExpense: Math.abs(n_(prevRow['고정비용'])),
      prevVariableExpense: Math.abs(n_(prevRow['변동지출'])),
      prevSpecialExpense: Math.abs(n_(prevRow['특수비'])),
      prevPostpaidCount: n_(prevRow['후불판매대수']),
      prevUsedCount: n_(prevRow['중고판매대수']),
      prevTotalCount: n_(prevRow['총판매대수']) || n_(prevRow['후불판매대수']) + n_(prevRow['중고판매대수']),
      hasPrev: true,
      prevRow: prevRow
    };
  } catch (e) {
    return { diff: 0, text: '+0원', prevMonth: prevMonth, prevTotalProfit: 0, hasPrev: false, prevRow: null, error: e && e.message ? e.message : String(e) };
  }
}

function getUsedPastBaselineV0942019_(monthValue, currentUsedTotal) {
  const target = normalizeMonth_(monthValue);
  const result = {
    status: 'empty',
    count: 0,
    firstMonth: '',
    lastMonth: '',
    average: 0,
    averageText: '기준 부족',
    diff: 0,
    diffText: '+0원',
    rate: null,
    rateText: '',
    flowText: '기준 부족',
    basisText: '과거 기준값 없음'
  };
  if (!target) return result;

  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(STANDARDIZATION_SHEETS.MONTHLY);
    if (!sheet) return result;
    const rows = getStandardSheetObjects_(sheet) || [];
    const baseRows = [];

    rows.forEach(function(raw) {
      const m = normalizeMonth_(raw['월']);
      if (!m) return;
      if (m >= target) return;
      // 현재 월 판단용 평균은 정상 과거 운영월만 사용한다.
      // 2025-12 철거/정리월, 2026-01~04 공백구간, 2026-05 전환월은 평균 계산에서 제외한다.
      if (m < '2021-01') return;
      if (m >= '2026-01') return;
      if (m === '2025-12') return;
      const includeFlag = String(raw['통계포함'] || '').trim().toUpperCase();
      if (includeFlag === 'N' || includeFlag === 'FALSE' || includeFlag === '제외') return;
      const stateText = [raw['데이터구분'], raw['메모'], raw['검산상태'], raw['표준화상태'], raw['데이터출처']].join(' ');
      if (/공백|전환|테스트|철거|특수월|특수/.test(stateText)) return;
      const used = n_(raw['중고수익']);
      const usedCount = n_(raw['중고판매대수'] || raw['중고폰판매대수']);
      const usedSales = n_(raw['이달판매'] || raw['중고폰판매금액']);
      if (!used && !usedCount && !usedSales) return;
      baseRows.push({ month: m, used: used });
    });

    if (!baseRows.length) return result;
    baseRows.sort(function(a, b) { return String(a.month).localeCompare(String(b.month)); });
    const sum = baseRows.reduce(function(acc, r) { return acc + n_(r.used); }, 0);
    const avg = roundWon_(sum / baseRows.length);
    const current = n_(currentUsedTotal);
    const diff = roundWon_(current - avg);
    const rate = avg ? Math.round((diff / Math.abs(avg) * 100) * 10) / 10 : null;
    let flowText = '기준 부족';
    if (baseRows.length >= 3 && avg) {
      const ratio = current / Math.abs(avg);
      if (ratio >= 1.1) flowText = '평균보다 좋음';
      else if (ratio <= 0.9) flowText = '평균보다 낮음';
      else flowText = '평균권';
    }

    return {
      status: 'success',
      count: baseRows.length,
      firstMonth: baseRows[0].month,
      lastMonth: baseRows[baseRows.length - 1].month,
      average: avg,
      averageText: formatWon_(avg),
      diff: diff,
      diffText: formatSignedWon_(diff),
      rate: rate,
      rateText: rate === null ? '' : ((rate > 0 ? '+' : '') + rate.toFixed(1) + '%'),
      flowText: flowText,
      basisText: baseRows[0].month + '~' + baseRows[baseRows.length - 1].month + ' · ' + baseRows.length + '개월'
    };
  } catch (e) {
    result.status = 'error';
    result.message = e && e.message ? e.message : String(e);
    return result;
  }
}

function buildStandardMonthlyRecentProfitFlowV09418_(month, limit) {
  const current = normalizeMonth_(month);
  const count = limit || 3;
  if (!current) return [];
  const months = [];
  let cursor = current;
  for (let i = count - 1; i >= 0; i--) {
    const parts = current.split('-').map(Number);
    const d = new Date(parts[0], parts[1] - 1 - i, 1);
    const ym = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    months.push(ym);
  }
  const rows = months.map(function(m) {
    let row = null;
    try {
      const raw = getStandardMonthlySummaryRowForInspect_(m);
      if (raw) {
        const overrideInfo = applyStandardManualOverrideToRow_(raw, m);
        row = overrideInfo && overrideInfo.row ? overrideInfo.row : raw;
      }
    } catch (e) {}
    const value = row ? n_(row['이달순이익'] || row['표준순이익']) : 0;
    return {
      month: m,
      label: makeShortMonthLabel_(m),
      totalProfit: value,
      totalProfitText: row ? formatWon_(value) : '-',
      negative: value < 0
    };
  });
  const maxAbs = Math.max.apply(null, rows.map(function(r) { return Math.abs(n_(r.totalProfit)); }).concat([1]));
  rows.forEach(function(r) {
    r.barPercent = r.totalProfitText === '-' ? 0 : Math.max(6, Math.round(Math.abs(n_(r.totalProfit)) / maxAbs * 100));
  });
  return rows;
}

function buildStandardMonthlyDashboardMemoLines_(row, month, values) {
  row = row || {};
  values = values || {};
  const dataType = String(row['데이터구분'] || '').trim();
  const auditState = String(row['검산상태'] || '').trim();
  const standardState = String(row['표준화상태'] || '').trim();
  const totalProfit = n_(values.totalProfit);
  const postpaidTotal = n_(values.postpaidTotal);
  const usedTotal = n_(values.usedTotal);
  const fixedExpense = Math.abs(n_(values.fixedExpense));
  const variableExpense = Math.abs(n_(values.variableExpense));
  const specialExpense = Math.abs(n_(values.specialExpense));
  const totalExpense = fixedExpense + variableExpense + specialExpense;
  const totalPurchase = Math.abs(n_(values.totalPurchase));
  const totalSales = Math.abs(n_(values.totalSales));
  const usedCount = Math.abs(n_(values.usedCount));
  const buyCount = Math.abs(n_(values.buyCount));
  const stockCount = Math.abs(n_(values.stockCount));
  const stockCost = Math.abs(n_(values.stockCost));
  const profitCompare = values.profitCompare || {};
  const costDetails = values.costDetails || {};
  const revenueTotal = Math.max(0, postpaidTotal) + Math.max(0, usedTotal);
  const lines = [];

  if (dataType.indexOf('공백') >= 0) {
    lines.push('거래 흐름 거의 없음. 이달 체크는 참고만.');
    lines.push('숫자 안 나온 달. 억지 판단은 안 하는 게 맞음.');
    return lines;
  }

  if (auditState.indexOf('특수월') >= 0 || standardState.indexOf('특수월') >= 0) {
    lines.push('특수 정리월. 일반 장사 흐름이랑 따로 봐야 함.');
    if (profitCompare && profitCompare.hasPrev) lines.push(makeProfitCompareInsightLine_(profitCompare.diff));
    lines.push(makeMonthlyJokeLine_(costDetails, month));
    return lines.slice(0, 4);
  }

  if (dataType.indexOf('전환월') >= 0) {
    lines.push('전환월. 숫자는 참고용으로만 보면 됨.');
  }

  const fixedLine = makeCostChangeInsightLine_(costDetails.fixed || [], 'fixed');
  const variableLine = makeCostChangeInsightLine_(costDetails.variable || [], 'variable');
  if (fixedLine) lines.push(fixedLine);
  if (variableLine) lines.push(variableLine);

  if (profitCompare && profitCompare.hasPrev) {
    lines.push(makeProfitCompareInsightLine_(profitCompare.diff));
  } else if (totalProfit < 0) {
    lines.push('순이익 **마이너스**. 비용부터 확인.');
  } else if (totalExpense > revenueTotal && revenueTotal > 0) {
    lines.push('수익은 있는데 비용도 같이 큼. 나간 돈 확인.');
  } else if (revenueTotal > 0) {
    lines.push('후불·중고 수익 흐름은 무난함.');
  }

  const usedLine = makeUsedInventoryInsightLine_(usedCount, buyCount, stockCount, stockCost, totalSales, totalPurchase);
  if (usedLine) lines.push(usedLine);

  lines.push(makeMonthlyJokeLine_(costDetails, month));

  const cleaned = [];
  const seen = {};
  for (let i = 0; i < lines.length; i++) {
    const line = String(lines[i] || '').trim();
    if (!line || seen[line]) continue;
    seen[line] = true;
    cleaned.push(line);
    if (cleaned.length >= 4) break;
  }
  return cleaned;
}

function getMonthRangeInfo_(monthValue) {
  const month = normalizeMonth_(monthValue);
  if (!month) return null;

  const cfg = DATA_RANGE_CONFIG;

  if (month >= cfg.blankRange.start && month <= cfg.blankRange.end) {
    return {
      type: 'blank',
      label: cfg.blankRange.label,
      cls: 'warn',
      message: '실제 데이터가 거의 없는 공백 구간입니다. 통계 해석에 주의하세요.',
      excludeFromStats: true
    };
  }

  if (month >= cfg.transition.start && month <= cfg.transition.end) {
    return {
      type: 'transition',
      label: cfg.transition.label,
      cls: 'muted',
      message: '앱 개발/초기 운영 데이터가 섞인 전환월입니다.',
      excludeFromStats: false
    };
  }

  if (month >= cfg.realData.start && month <= cfg.realData.end) {
    return {
      type: 'real',
      label: cfg.realData.label,
      cls: 'ok',
      message: '과거 실데이터 구간입니다.',
      excludeFromStats: false
    };
  }

  if (month >= cfg.liveFrom) {
    return {
      type: 'live',
      label: '운영기준',
      cls: 'ok',
      message: '월간 예스통신 실제 운영 기준 데이터입니다.',
      excludeFromStats: false
    };
  }

  return {
    type: 'unknown',
    label: '기준외',
    cls: 'muted',
    message: '데이터 기준 범위 밖의 월입니다.',
    excludeFromStats: true
  };
}

function getPrevMonth_(month) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 2, 1);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

function formatSignedWon_(v) {
  const n = roundWon_(v);
  if (n > 0) return '+' + n.toLocaleString('ko-KR') + '원';
  if (n < 0) return n.toLocaleString('ko-KR') + '원';
  return '+0원';
}

function contributionText_(amount, totalProfit) {
  amount = n_(amount);
  totalProfit = n_(totalProfit);

  if (amount < 0) return '적자';

  if (totalProfit > 0 && amount > totalProfit) {
    return '손실보전';
  }

  if (totalProfit > 0) {
    return (amount / totalProfit * 100).toFixed(1) + '%';
  }

  if (amount > 0) return '수익';
  return '-';
}

function formatSignedCount_(value) {
  const n = Math.round(n_(value));
  if (!n) return '0건';
  return (n > 0 ? '+' : '') + n + '건';
}

function makeStandardMonthlyProbeDetailSections_(row) {
  return {
    core: [
      detailMoney_('이달 순이익', n_(row['이달순이익'] || row['표준순이익']), '월별요약_표준'),
      detailMoney_('후불수익', n_(row['후불수익']), '월별요약_표준'),
      detailMoney_('중고수익', n_(row['중고수익']), '월별요약_표준'),
      detailMoney_('고정비용', n_(row['고정비용']), '월별요약_표준'),
      detailMoney_('변동지출', n_(row['변동지출']), '월별요약_표준')
    ],
    postpaid: [detailMoney_('후불수익', n_(row['후불수익']), '월별요약_표준')],
    used: [
      detailMoney_('중고수익', n_(row['중고수익']), '월별요약_표준'),
      detailMoney_('이달판매', n_(row['이달판매']), '월별요약_표준'),
      detailMoney_('이달매입', n_(row['이달매입']), '월별요약_표준')
    ],
    fixed: [detailMoney_('고정비용', n_(row['고정비용']), '월별요약_표준')],
    variable: [detailMoney_('변동지출', n_(row['변동지출']), '월별요약_표준')]
  };
}

function getSheetRows_(sheetName) {
  if (_TABLE_CACHE[sheetName]) return _TABLE_CACHE[sheetName];

  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  if (!sheet) {
    _TABLE_CACHE[sheetName] = [];
    return _TABLE_CACHE[sheetName];
  }

  const readT0V40 = measReadBeginV40_('rows', sheetName);
  const values = readTableValuesForSaveV36_(sheetName, sheet);
  measReadEndV40_('rows', sheetName, readT0V40, values.length);
  if (values.length < 2) {
    _TABLE_CACHE[sheetName] = [];
    return _TABLE_CACHE[sheetName];
  }

  const headers = values[0].map(v => String(v || '').trim());
  const monthColIdx = findMonthHeaderIndex_(headers);
  const rows = values.slice(1).map(row => {
    const obj = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = row[idx];
    });
    obj._month = normalizeMonth_(row[monthColIdx]);
    return obj;
  });

  _TABLE_CACHE[sheetName] = rows;
  return rows;
}

function formatMaybeDateTimeForApp_(v) {
  if (!v) return '';
  try {
    if (Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v.getTime())) return formatDateTimeForApp_(v);
    const d = new Date(v);
    if (!isNaN(d.getTime())) return formatDateTimeForApp_(d);
  } catch (e) {}
  return String(v || '');
}

function openUsedAppSheet_() {
  const ss = openUsedAppSpreadsheet_();
  const sheetName = getUsedAppSheetName_();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) throw new Error('중고관리앱 시트를 찾을 수 없습니다: ' + sheetName);
  return sheet;
}

function assertUsedAppColumns_(headers) {
  const map = buildUsedAppHeaderMap_(headers);
  const missing = [];
  if (!map.inDate) missing.push('입고일');
  if (!map.status) missing.push('판매상태');
  if (!map.saleDate) missing.push('판매일');
  if (!map.salePrice) missing.push('판매가');
  if (!map.buyPrice) missing.push('매입가');
  if (missing.length) {
    throw new Error('중고관리앱 시트에 필요한 컬럼 없음: ' + missing.join(', ') + ' / 현재 시트명: ' + getUsedAppSheetName_());
  }
  return map;
}

function normalizeUsedAppRow_(raw, map) {
  const row = Object.assign({}, raw);
  if (map.id) row['관리번호'] = raw[map.id];
  if (map.inDate) row['입고일'] = raw[map.inDate];
  if (map.status) row['판매상태'] = raw[map.status];
  if (map.saleDate) row['판매일'] = raw[map.saleDate];
  if (map.salePrice) row['판매가'] = raw[map.salePrice];
  if (map.buyPrice) row['매입가'] = raw[map.buyPrice];
  if (map.profit) row['순마진'] = raw[map.profit];
  if (map.memo) row['메모'] = raw[map.memo];
  return row;
}

function openUsedAppCashIncomeSheet_() {
  const ss = openUsedAppSpreadsheet_();
  const sheetName = getUsedAppCashSheetName_();
  return ss.getSheetByName(sheetName);
}

function safeDateLocal_(value) {
  if (!value) return null;
  if (value instanceof Date && !isNaN(value.getTime())) return value;
  const s = String(value).trim();
  if (!s) return null;
  const m = s.match(/^(\d{4})[.\-\/년\s]+(\d{1,2})(?:[.\-\/월\s]+(\d{1,2}))?/);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const da = Number(m[3] || 1);
    const d = new Date(y, mo - 1, da);
    return isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

function getSheetByNameCachedV0942020_(sheetName) {
  sheetName = String(sheetName || '').trim();
  if (!sheetName) return null;
  if (Object.prototype.hasOwnProperty.call(_SHEET_HANDLE_CACHE_V0942020, sheetName)) {
    return _SHEET_HANDLE_CACHE_V0942020[sheetName];
  }
  const sheet = getActiveSpreadsheetCachedV0942020_().getSheetByName(sheetName);
  _SHEET_HANDLE_CACHE_V0942020[sheetName] = sheet || null;
  return sheet || null;
}

function getHeaderValues_(sheet) {
  const cols = Math.max(sheet.getLastColumn(), 1);
  return sheet.getRange(1, 1, 1, cols).getValues()[0].map(function(v) { return String(v || '').trim(); });
}

function findMonthRowNumberLightV0942020_(sheet, headers, month) {
  if (!sheet) return 0;
  const targetMonth = normalizeMonth_(month);
  if (!targetMonth) return 0;
  headers = headers || getHeaderValues_(sheet);
  const monthIdx = findMonthHeaderIndex_(headers);
  if (monthIdx < 0) return 0;
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return 0;
  const monthValues = sheet.getRange(2, monthIdx + 1, lastRow - 1, 1).getValues();
  for (let i = 0; i < monthValues.length; i++) {
    if (normalizeMonth_(monthValues[i][0]) === targetMonth) return i + 2;
  }
  return 0;
}

function getRowByMonth_(sheetName, month) {
  const targetMonth = normalizeMonth_(month);
  if (!targetMonth) return {};

  const rows = getSheetRows_(sheetName);
  return rows.find(row => row._month === targetMonth) || {};
}

function buildCostDetailPayload_(month, postpaid, used, postpaidPrev, usedPrev) {
  measStageV40_('cost_items', 'start');
  const items = getCostItems_({ visibleOnly: true });
  measStageV40_('cost_items', 'end', { n: items.length });
  const rows = items.map(function(item) {
    const currentRow = item.sourceSheet === SHEETS.USED ? used : postpaid;
    const prevRow = item.sourceSheet === SHEETS.USED ? usedPrev : postpaidPrev;
    const rawValue = getCostItemValue_(currentRow, item.sourceField);
    const rawPrevValue = getCostItemValue_(prevRow, item.sourceField);
    const excludedFromProfit = isReceivableCostItem_(item);
    const value = normalizeCostDisplayAmount_(rawValue, excludedFromProfit);
    const prevValue = normalizeCostDisplayAmount_(rawPrevValue, excludedFromProfit);
    const diff = value - prevValue;
    return {
      id: item.id,
      label: item.label,
      type: item.type,
      inputGroup: item.inputGroup,
      sourceSheet: item.sourceSheet,
      sourceField: item.sourceField,
      value: value,
      rawValue: rawValue,
      absValue: Math.abs(value),
      valueText: formatWon_(value),
      prevValue: prevValue,
      rawPrevValue: rawPrevValue,
      diff: diff,
      diffText: diff ? formatSignedWon_(diff) : '변동 없음',
      note: excludedFromProfit ? '손익 제외 참고값' : (item.memo || item.inputGroup),
      negative: value < 0,
      excludedFromProfit: excludedFromProfit,
      barPercent: 0
    };
  });

  const fixed = rows.filter(function(r) { return r.type === '고정비'; });
  const variable = rows.filter(function(r) { return r.type === '변동비'; });
  const special = rows.filter(function(r) { return r.type === '특수비'; });
  const receivable = rows.filter(function(r) { return r.excludedFromProfit; });

  function sum(list) {
    return list.reduce(function(acc, r) {
      return acc + (r.excludedFromProfit ? 0 : n_(r.value));
    }, 0);
  }
  function sumReference(list) {
    return list.reduce(function(acc, r) {
      return acc + n_(r.value);
    }, 0);
  }
  function top(list) {
    return buildExpenseTop3_(list
      .filter(function(r) { return !r.excludedFromProfit; })
      .map(function(r) { return costItem_(r.label, r.value, r.inputGroup); }));
  }

  const fixedTotal = sum(fixed);
  const variableTotal = sum(variable);
  const specialTotal = sum(special);
  const receivableTotal = sumReference(receivable);
  const total = fixedTotal + variableTotal + specialTotal;

  const issueLine = specialTotal
    ? '특수/이슈비 ' + formatWon_(specialTotal) + ' 발생 · 일반 운영비와 분리 확인'
    : '특수/이슈비 발생 없음';

  return {
    items: rows,
    fixed: fixed,
    variable: variable,
    special: special,
    receivable: receivable,
    fixedTotal: fixedTotal,
    fixedTotalText: formatWon_(fixedTotal),
    variableTotal: variableTotal,
    variableTotalText: formatWon_(variableTotal),
    specialTotal: specialTotal,
    specialTotalText: formatWon_(specialTotal),
    receivableTotal: receivableTotal,
    receivableTotalText: formatWon_(receivableTotal),
    total: total,
    totalText: formatWon_(total),
    fixedTop3: top(fixed),
    variableTop3: top(variable),
    specialTop3: top(special),
    issueLine: issueLine
  };
}

function buildCashReferenceRowsV45_(month) {
  try {
    const summary = getSummaryInputMap_(month);
    const rows = [];
    ['출금', '생활비'].forEach(function(label) {
      if (!hasSummaryAmount_(summary, label)) return;
      const v = n_(summary[label]);
      rows.push({ label: label, value: v, valueText: formatWon_(v), note: '현금흐름 참고 · 손익·비용 합계에 포함되지 않음', referenceOnly: true });
    });
    return rows;
  } catch (e) {
    return [];
  }
}

function sum(list) {
    return list.reduce(function(acc, r) {
      return acc + (r.excludedFromProfit ? 0 : n_(r.value));
    }, 0);
  }

function makeShortMonthLabel_(month) {
  const m = normalizeMonth_(month);
  if (!m) return '';
  const parts = m.split('-');
  return Number(parts[1]) + '월';
}

function makeProfitCompareInsightLine_(diff) {
  const n = n_(diff);
  if (n > 0) return '순이익 **' + formatManwonSignedText_(n) + ' 개선**. 장사 흐름 괜찮음.';
  if (n < 0) return '순이익 **' + formatManwonSignedText_(n) + ' 감소**. 감소 원인 재점검.';
  return '순이익은 전월 수준. 크게 흔들린 건 없음.';
}

function makeMonthlyJokeLine_(costDetails, month) {
  costDetails = costDetails || {};
  const topFixed = ((costDetails.fixedTop3 || [])[0] || {}).name || '';
  const topVariable = ((costDetails.variableTop3 || [])[0] || {}).name || '';
  const label = cleanCostLabelForInsight_(topFixed || topVariable || '비용');
  const key = String(month || '') + '|' + label;
  const pick = hashStringForJoke_(key) % 8;

  if (label === '월세') {
    const rentJokes = [
      '**월세**는 한 번쯤 줄여달라고 말은 해보자ㅋㅋ',
      '**월세**는 출근 안 해도 매달 개근함ㅋㅋ',
      '**월세**가 조용히 1등. 존재감은 확실함ㅋㅋ'
    ];
    return rentJokes[pick % rentJokes.length];
  }

  if (label.indexOf('세금') >= 0) return '**세금** 낸 달. 나라가 제일 빠름ㅋㅋ';
  if (label.indexOf('세콤') >= 0) return '**세콤**은 조용해서 좋은데, 돈도 조용히 나감ㅋㅋ';
  if (label.indexOf('식대') >= 0) return '**식대**는 사람 사는 비용. 그래도 커지면 한번 봐야 함ㅋㅋ';
  if (label.indexOf('액세서리') >= 0) return '**액세서리**는 팔리면 자산, 안 팔리면 눈싸움ㅋㅋ';
  if (label.indexOf('매장용품') >= 0) return '**매장용품**은 꼭 필요한데, 살 땐 항상 더 담게 됨ㅋㅋ';
  if (label.indexOf('이자') >= 0) return '**이자**는 말이 없는데 통장에서는 제일 시끄러움ㅋㅋ';

  const jokes = [
    '**' + label + '**이 이달 존재감 있음. 조용히 체크.',
    '**' + label + '**이 살짝 튀어나옴. 한번만 보면 됨ㅋㅋ',
    '비용은 조용히 커짐. 통장은 먼저 눈치챔ㅋㅋ',
    '이달 비용은 웃으면서 봐도, 숫자는 한번 확인ㅋㅋ'
  ];
  return jokes[pick % jokes.length];
}

function makeCostChangeInsightLine_(items, kind) {
  const list = (items || []).filter(function(item) {
    const current = Math.abs(n_(item && item.value));
    const prev = Math.abs(n_(item && item.prevValue));
    const diff = n_(item && item.diff);
    return current > 0 || prev > 0 || diff !== 0;
  });
  if (!list.length) return '';

  const changed = list.filter(function(item) { return n_(item.diff) !== 0; });
  changed.sort(function(a, b) {
    const aAdded = Math.abs(n_(a.prevValue)) === 0 && Math.abs(n_(a.value)) > 0 ? 1 : 0;
    const bAdded = Math.abs(n_(b.prevValue)) === 0 && Math.abs(n_(b.value)) > 0 ? 1 : 0;
    if (aAdded !== bAdded) return bAdded - aAdded;
    return Math.abs(n_(b.diff)) - Math.abs(n_(a.diff));
  });

  if (!changed.length) {
    const biggest = list.slice().sort(function(a, b) { return Math.abs(n_(b.value)) - Math.abs(n_(a.value)); })[0];
    if (!biggest) return '';
    const label = cleanCostLabelForInsight_(biggest.label);
    const valueText = formatManwonText_(biggest.value);
    if (label === '월세') return '**월세 ' + valueText + '**. 고정비는 그대로 부담.';
    if (kind === 'fixed') return label + ' **' + valueText + '**. 고정비 기본값 확인.';
    return label + ' **' + valueText + '**. 커지면 한번 봐야 함.';
  }

  const increases = changed.filter(function(item) { return n_(item.diff) > 0; }).slice(0, 2);
  const decreases = changed.filter(function(item) { return n_(item.diff) < 0; }).slice(0, 2);

  if (increases.length && !decreases.length) {
    return makeCostMoveSummary_(increases, 'up');
  }
  if (!increases.length && decreases.length) {
    return makeCostMoveSummary_(decreases, 'down');
  }
  if (increases.length && decreases.length) {
    return makeCostMixedSummary_(increases[0], decreases[0]);
  }
  return '';
}

function makeUsedInventoryInsightLine_(usedCount, buyCount, stockCount, stockCost, totalSales, totalPurchase) {
  if (usedCount > 0 && buyCount > 0) {
    if (usedCount > buyCount) {
      if (stockCount > 0 || stockCost > 0) return '중고 판매 흐름 좋음. 재고 줄면 매입 타이밍 봐도 됨.';
      return '중고는 매입보다 판매 흐름이 좋음.';
    }
    if (buyCount > usedCount) return '중고 매입이 판매보다 많음. 재고 쌓이는지 확인.';
  }
  if (totalSales > 0 || totalPurchase > 0) {
    if (totalSales > totalPurchase * 1.1) return '중고는 팔리는 금액이 더 큼. 흐름 나쁘지 않음.';
    if (totalPurchase > totalSales) return '중고 매입금액이 더 큼. 재고 부담 확인.';
  }
  return '';
}

function detailMoney_(label, value, note) {
  const missing = value === null || value === undefined || String(value).trim() === '';
  const n = missing ? 0 : n_(value);
  return { label: label, value: missing ? '0원' : formatWon_(n), raw: n, note: note || '', type: 'money', negative: n < 0 };
}

function readTableValuesForSaveV36_(sheetName, sheet, headers) {
  if (!_SAVE_TABLE_CONTEXT_V36) return sheet.getDataRange().getValues();
  const tables = _SAVE_TABLE_CONTEXT_V36.tables;
  if (!tables[sheetName]) {
    const range = sheet.getDataRange();
    const values = range.getValues();
    let hasFormulas = true;
    try { hasFormulas = range.getFormulas().some(function(row) { return row.some(function(v) { return !!v; }); }); } catch (_) {}
    if (hasFormulas) _SAVE_TABLE_CONTEXT_V36.formulaSensitive = true;
    tables[sheetName] = { values: values };
  }
  const values = tables[sheetName].values;
  if (headers) values[0] = headers.slice();
  return values;
}

function findMonthHeaderIndex_(headers) {
  headers = (headers || []).map(function(h) { return String(h || '').trim(); });
  const normalized = headers.map(function(h) { return h.replace(/\s/g, ''); });
  const exactCandidates = ['월', '기준월', '정산월', '대상월', '조회월'];

  for (let i = 0; i < exactCandidates.length; i++) {
    const idx = normalized.indexOf(exactCandidates[i]);
    if (idx >= 0) return idx;
  }

  throw new Error('월/기준월 헤더를 찾을 수 없습니다. 헤더명을 월 또는 기준월로 맞춰 주세요.');
}

function openUsedAppSpreadsheet_() {
  if (_USED_APP_SPREADSHEET_CACHE) return _USED_APP_SPREADSHEET_CACHE;
  const id = assertUsedAppPullConfig_();
  _USED_APP_SPREADSHEET_CACHE = SpreadsheetApp.openById(id);
  return _USED_APP_SPREADSHEET_CACHE;
}

function getUsedAppSheetName_() {
  return String((APP_CONFIG && APP_CONFIG.USED_APP_SHEET_NAME) || '중고폰관리').trim() || '중고폰관리';
}

function buildUsedAppHeaderMap_(headers) {
  const alias = USED_APP_FIELD_ALIAS;
  return {
    id: findUsedAppHeader_(headers, alias.id),
    inDate: findUsedAppHeader_(headers, alias.inDate),
    brand: findUsedAppHeader_(headers, alias.brand),
    model: findUsedAppHeader_(headers, alias.model),
    status: findUsedAppHeader_(headers, alias.status),
    saleDate: findUsedAppHeader_(headers, alias.saleDate),
    salePrice: findUsedAppHeader_(headers, alias.salePrice),
    buyPrice: findUsedAppHeader_(headers, alias.buyPrice),
    profit: findUsedAppHeader_(headers, alias.profit),
    memo: findUsedAppHeader_(headers, alias.memo)
  };
}

function getUsedAppCashSheetName_() {
  return String((APP_CONFIG && APP_CONFIG.USED_APP_CASH_SHEET_NAME) || '현금성수익').trim() || '현금성수익';
}

function getActiveSpreadsheetCachedV0942020_() {
  if (!_SS_HANDLE_CACHE_V0942020) _SS_HANDLE_CACHE_V0942020 = SpreadsheetApp.getActiveSpreadsheet();
  return _SS_HANDLE_CACHE_V0942020;
}

function getCostItems_(options) {
  options = options || {};
  measCountV40_('getCostItems', _TABLE_CACHE[COST_ITEMS_CACHE_KEY] !== undefined);

  if (_TABLE_CACHE[COST_ITEMS_CACHE_KEY] !== undefined) {
    return filterCostItems_(_TABLE_CACHE[COST_ITEMS_CACHE_KEY], options);
  }

  // v43: 시트를 한 번 읽어 완전하면 초기화(ensure)를 건너뛴다. 완전하지 않거나 시트가 없으면 아래 이전 경로로 간다.
  let values = null;
  if (COST_ITEMS_FAST_PATH_V43) {
    const fastSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(COST_SETTINGS_SHEET);
    if (fastSheet && fastSheet.getLastRow() >= 2) {
      const fastT0V40 = measReadBeginV40_('cost_settings', COST_SETTINGS_SHEET);
      const fastValues = fastSheet.getDataRange().getValues();
      measReadEndV40_('cost_settings', COST_SETTINGS_SHEET, fastT0V40, fastValues.length);
      const fastOk = costItemSettingsCompleteV43_(fastValues);
      measCountV40_('costItemsFastPath', fastOk);
      if (fastOk) values = fastValues;
    }
  }
  if (!values) {
    measStageV40_('cost_ensure', 'start');
    ensureCostItemSettings_({ syncInput: false, autoResize: false });
    measStageV40_('cost_ensure', 'end');
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(COST_SETTINGS_SHEET);
    if (!sheet || sheet.getLastRow() < 2) {
      _TABLE_CACHE[COST_ITEMS_CACHE_KEY] = [];
      return [];
    }

    const costReadT0V40 = measReadBeginV40_('cost_settings', COST_SETTINGS_SHEET);
    values = sheet.getDataRange().getValues();
    measReadEndV40_('cost_settings', COST_SETTINGS_SHEET, costReadT0V40, values.length);
  }
  const headers = values[0].map(function(h) { return String(h || '').trim(); });
  const parsed = values.slice(1).map(function(row) {
    const obj = {};
    headers.forEach(function(h, i) { if (h) obj[h] = row[i]; });
    const item = {
      id: String(obj['항목ID'] || '').trim(),
      label: String(obj['항목명'] || '').trim(),
      type: normalizeCostType_(obj['구분']),
      inputGroup: normalizeCostInputGroup_(obj['입력그룹']),
      sourceSheet: String(obj['원본시트'] || '').trim(),
      sourceField: String(obj['원본항목'] || '').trim(),
      show: String(obj['표시여부'] || 'Y').trim().toUpperCase(),
      order: Number(obj['표시순서']) || 999,
      autoNegative: String(obj['자동음수'] || 'Y').trim().toUpperCase() !== 'N',
      memo: String(obj['메모'] || '').trim()
    };
    if (!item.sourceSheet) item.sourceSheet = sourceSheetForCostGroup_(item.inputGroup);
    if (!item.sourceField) item.sourceField = item.label;
    return item;
  });

  _TABLE_CACHE[COST_ITEMS_CACHE_KEY] = parsed;
  return filterCostItems_(parsed, options);
}

function getCostItemValue_(row, field) {
  row = row || {};
  field = String(field || '').trim();
  if (!field) return 0;
  if (field === '자동이체') return sumByKeys_(row, ['자동이체', '자동차세']);
  if (field === '케이스액세서리') return pickNumberFromObject_(row, ['케이스액세서리','케이스,액세서리','케이스, 액세서리']);
  return Object.prototype.hasOwnProperty.call(row, field) ? n_(row[field]) : 0;
}

function isReceivableCostItem_(item) {
  item = item || {};
  const s = [
    item.id,
    item.label,
    item.sourceField,
    item.memo,
    item.inputGroup
  ].map(function(v) { return String(v || ''); }).join(' ');
  return /미수금|미수\s*금|미수/.test(s);
}

function normalizeCostDisplayAmount_(value, excludedFromProfit) {
  const raw = n_(value);
  // 미수금 같은 참고값은 원 입력값 그대로 보여준다.
  if (excludedFromProfit) return raw;
  // 비용은 과거 데이터가 음수, 현재 데이터가 양수여도 화면/계산 기준을 비용금액으로 맞춘다.
  return Math.abs(raw);
}

function sumReference(list) {
    return list.reduce(function(acc, r) {
      return acc + n_(r.value);
    }, 0);
  }

function top(list) {
    return buildExpenseTop3_(list
      .filter(function(r) { return !r.excludedFromProfit; })
      .map(function(r) { return costItem_(r.label, r.value, r.inputGroup); }));
  }

function buildExpenseTop3_(items) {
  const rows = (items || [])
    .filter(function(item) { return item && Math.abs(n_(item.value)) > 0; })
    .sort(function(a, b) { return Math.abs(n_(b.value)) - Math.abs(n_(a.value)); })
    .slice(0, 3);

  const maxAbs = Math.max.apply(null, rows.map(function(item) { return Math.abs(n_(item.value)); }).concat([1]));
  rows.forEach(function(item) {
    item.barPercent = Math.max(5, Math.round(Math.abs(n_(item.value)) / maxAbs * 100));
  });
  return rows;
}

function costItem_(label, value, note) {
  const n = n_(value);
  return {
    label: label,
    value: n,
    absValue: Math.abs(n),
    valueText: formatWon_(n),
    note: note || '',
    negative: n < 0,
    barPercent: 0
  };
}

function getSummaryInputMap_(month) {
  const targetMonth = normalizeMonth_(month);
  const rows = getSheetRows_(SHEETS.SUMMARY_INPUT);
  const map = {};

  rows.forEach(row => {
    if (row._month !== targetMonth) return;
    const name = String(row['항목명'] || '').trim();
    if (!name) return;
    map[name] = row['금액'];
  });

  return map;
}

function hasSummaryAmount_(map, key) {
  if (!map) return false;
  if (!Object.prototype.hasOwnProperty.call(map, key)) return false;

  const v = map[key];
  return v !== null && v !== undefined && String(v).trim() !== '';
}

function formatManwonSignedText_(value) {
  const n = roundWon_(value);
  if (!n) return '0원';
  const sign = n > 0 ? '+' : '-';
  const abs = Math.abs(n);
  if (abs >= 10000) return sign + Math.floor(abs / 10000).toLocaleString('ko-KR') + '만원';
  return sign + abs.toLocaleString('ko-KR') + '원';
}

function cleanCostLabelForInsight_(label) {
  const raw = String(label || '').trim();
  const map = {
    '케이스액세서리': '액세서리',
    '케이스/액세서리': '액세서리',
    '케이스,액세서리': '액세서리',
    '케이스, 액세서리': '액세서리',
    '자동이체': '자동이체',
    '이자비용': '이자비용'
  };
  return map[raw] || raw;
}

function hashStringForJoke_(text) {
  text = String(text || '');
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = ((hash << 5) - hash) + text.charCodeAt(i);
    hash = hash & hash;
  }
  return Math.abs(hash);
}

function formatManwonText_(value) {
  const n = Math.abs(roundWon_(value));
  if (!n) return '0원';
  if (n >= 10000) return Math.floor(n / 10000).toLocaleString('ko-KR') + '만원';
  return n.toLocaleString('ko-KR') + '원';
}

function makeCostMoveSummary_(items, direction) {
  const parts = (items || []).map(function(item) {
    const label = cleanCostLabelForInsight_(item.label || '비용');
    return label + ' **' + formatManwonSignedText_(item.diff) + '**';
  }).filter(Boolean);
  if (!parts.length) return '';
  if (direction === 'up') {
    return parts.join(', ') + ' 추가 지출. 지출 원인 확인 필요.';
  }
  return parts.join(', ') + ' 줄었음. 지출 부담 줄어듦.';
}

function makeCostMixedSummary_(inc, dec) {
  const incText = cleanCostLabelForInsight_(inc.label || '비용') + ' **' + formatManwonSignedText_(inc.diff) + '**';
  const decText = cleanCostLabelForInsight_(dec.label || '비용') + ' **' + formatManwonSignedText_(dec.diff) + '**';
  const incAbs = Math.abs(n_(inc.diff));
  const decAbs = Math.abs(n_(dec.diff));
  if (decAbs > incAbs * 1.2) return decText + ' 줄고, ' + incText + ' 늘었음. 지출 부담 줄어듦.';
  if (incAbs > decAbs * 1.2) return incText + ' 늘고, ' + decText + ' 줄었음. 증가 항목 확인.';
  return incText + ' 늘고, ' + decText + ' 줄었음. 지출 흐름 확인.';
}

function assertUsedAppPullConfig_() {
  const id = getUsedAppSpreadsheetId_();
  if (!id) throw new Error('중고관리앱 스프레드시트 ID가 설정되지 않았습니다. Apps Script 스크립트 속성에 USED_APP_SPREADSHEET_ID를 추가해 주세요.');
  return id;
}

function findUsedAppHeader_(headers, aliases) {
  aliases = aliases || [];
  for (let i = 0; i < aliases.length; i++) {
    const name = String(aliases[i] || '').trim();
    if (headers.indexOf(name) >= 0) return name;
  }
  return '';
}

function filterCostItems_(items, options) {
  options = options || {};
  return (items || []).filter(function(item) {
    if (!item.id || !item.label) return false;
    if (options.visibleOnly === true && (item.show === 'N' || item.show === 'FALSE' || item.show === '숨김')) return false;
    return true;
  }).sort(function(a, b) {
    const ta = ({'고정비':1,'변동비':2,'특수비':3})[a.type] || 9;
    const tb = ({'고정비':1,'변동비':2,'특수비':3})[b.type] || 9;
    if (ta !== tb) return ta - tb;
    return (a.order || 999) - (b.order || 999);
  });
}

function costItemSettingsCompleteV43_(values) {
  try {
    if (!values || values.length < 2) return false;
    const hs = values[0].map(function(h) { return String(h || '').trim(); });
    const required = getCostItemHeaders_();
    for (let i = 0; i < required.length; i++) {
      if (hs.indexOf(required[i]) < 0) return false;
    }
    const idIdx = hs.indexOf('항목ID');
    if (idIdx < 0) return false;
    const existing = {};
    for (let r = 1; r < values.length; r++) {
      const id = String(values[r][idIdx] || '').trim();
      if (id) existing[id] = true;
    }
    const defaults = getDefaultCostItems_();
    for (let d = 0; d < defaults.length; d++) {
      if (!existing[String(defaults[d][0] || '').trim()]) return false;
    }
    return true;
  } catch (e) {
    return false;
  }
}

function ensureCostItemSettings_(options) {
  options = options || {};
  measCountV40_('ensureCostItemSettings', false);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const headers = getCostItemHeaders_();
  measStageV40_('ensure_headers', 'start');
  const sheet = ensureSheetHeaders_(ss, COST_SETTINGS_SHEET, headers);
  measStageV40_('ensure_headers', 'end');

  const existing = {};
  if (sheet.getLastRow() >= 2) {
    const ensureT0V40 = measReadBeginV40_('ensure_cost', COST_SETTINGS_SHEET);
    const values = sheet.getDataRange().getValues();
    measReadEndV40_('ensure_cost', COST_SETTINGS_SHEET, ensureT0V40, values.length);
    const hs = values[0].map(function(h) { return String(h || '').trim(); });
    const idIdx = hs.indexOf('항목ID');
    for (let i = 1; i < values.length; i++) {
      const id = String(values[i][idIdx] || '').trim();
      if (id) existing[id] = true;
    }
  }

  const now = new Date();
  const append = getDefaultCostItems_().filter(function(r) {
    return !existing[String(r[0] || '').trim()];
  }).map(function(r) {
    const row = r.slice();
    row[10] = now;
    row[11] = now;
    return row;
  });

  if (append.length) {
    sheet.getRange(sheet.getLastRow() + 1, 1, append.length, headers.length).setValues(append);
    clearCostItemsCache_();
  }

  measStageV40_('ensure_format', 'start');
  try {
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#FFF7ED');
    sheet.setFrozenRows(1);
    if (options.autoResize === true) sheet.autoResizeColumns(1, headers.length);
  } catch (e) {}
  measStageV40_('ensure_format', 'end');

  if (options.syncInput === true) syncCostItemsToInputSettings_();
  if (append.length) clearCostItemsCache_();
  return { added: append.length, total: Math.max(sheet.getLastRow() - 1, 0) };
}

function normalizeCostType_(type) {
  const s = String(type || '').trim();
  if (/특수|이슈|사건/.test(s)) return '특수비';
  if (/변동/.test(s)) return '변동비';
  return '고정비';
}

function normalizeCostInputGroup_(group) {
  const s = String(group || '').trim();
  if (s === '중고') return '중고';
  return '후불';
}

function sourceSheetForCostGroup_(group) {
  return normalizeCostInputGroup_(group) === '중고' ? SHEETS.USED : SHEETS.POSTPAID;
}

function sumByKeys_(obj, keys) {
  obj = obj || {};
  let total = 0;
  const seen = {};
  keys.forEach(function(key) {
    if (seen[key]) return;
    seen[key] = true;
    if (!Object.prototype.hasOwnProperty.call(obj, key)) return;
    const raw = obj[key];
    if (raw === null || raw === undefined || String(raw).trim() === '') return;
    total += n_(raw);
  });
  return total;
}

function pickNumberFromObject_(obj, keys) {
  obj = obj || {};
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (!Object.prototype.hasOwnProperty.call(obj, key)) continue;
    const raw = obj[key];
    if (raw === null || raw === undefined || String(raw).trim() === '') continue;
    return n_(raw);
  }
  return 0;
}

function getUsedAppSpreadsheetId_() {
  // v09.2.5: 실제 중고관리앱 스프레드시트 ID는 코드가 아니라 Script Properties에서 우선 읽는다.
  try {
    const propId = String(PropertiesService.getScriptProperties().getProperty('USED_APP_SPREADSHEET_ID') || '').trim();
    if (propId) return propId;
  } catch (e) {}

  const fallbackId = String((APP_CONFIG && APP_CONFIG.USED_APP_SPREADSHEET_ID) || '').trim();
  if (fallbackId) return fallbackId;
  return '';
}

function getCostItemHeaders_() {
  return ['항목ID','항목명','구분','입력그룹','원본시트','원본항목','표시여부','표시순서','자동음수','메모','생성일','수정일'];
}

function getDefaultCostItems_() {
  const now = '';
  return [
    ['cost_rent','월세','고정비','후불',SHEETS.POSTPAID,'월세','Y',10,'Y','기본 고정비',now,now],
    ['cost_mgmt','관리비','고정비','후불',SHEETS.POSTPAID,'관리비','Y',20,'Y','기본 고정비',now,now],
    ['cost_tax_accountant','세무사','고정비','후불',SHEETS.POSTPAID,'세무사','Y',30,'Y','기본 고정비',now,now],
    ['cost_20261211_secom','세콤','고정비','후불',SHEETS.POSTPAID,'세콤','Y',35,'Y','관리메뉴 추가 항목 · 에스원 보안(세콤)',now,now],
    ['cost_tax','세금','고정비','후불',SHEETS.POSTPAID,'세금','Y',40,'Y','기본 고정비',now,now],
    ['cost_auto_transfer','자동이체','고정비','후불',SHEETS.POSTPAID,'자동이체','Y',50,'Y','기본 고정비',now,now],
    ['cost_interest','이자','고정비','후불',SHEETS.POSTPAID,'이자','Y',60,'Y','기본 고정비',now,now],
    ['cost_used_interest','이자비용','고정비','중고',SHEETS.USED,'이자비용','Y',70,'Y','중고 고정비',now,now],

    ['cost_preopen','가개통','변동비','후불',SHEETS.POSTPAID,'가개통','Y',110,'Y','후불 변동비',now,now],
    ['cost_clawback','환수','변동비','후불',SHEETS.POSTPAID,'환수','Y',120,'Y','후불 변동비',now,now],
    ['cost_food','식대','변동비','중고',SHEETS.USED,'식대','Y',130,'Y','중고 변동비',now,now],
    ['cost_case','케이스액세서리','변동비','중고',SHEETS.USED,'케이스액세서리','Y',140,'Y','중고 변동비',now,now],
    ['cost_store_supply','매장용품','변동비','중고',SHEETS.USED,'매장용품','Y',150,'Y','중고 변동비',now,now],
    ['cost_misc','기타비용','변동비','중고',SHEETS.USED,'기타비용','Y',160,'Y','중고 변동비',now,now],
    ['cost_receivable','미수금','변동비','중고',SHEETS.USED,'미수금','Y',170,'Y','중고 변동/회수',now,now]
  ];
}

function ensureSheetHeaders_(ss, sheetName, headers) {
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) sheet = ss.insertSheet(sheetName);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    return sheet;
  }
  measStageV40_('esh_header_read', 'start', { sheet: sheetName });
  const current = getHeaderValues_(sheet);
  measStageV40_('esh_header_read', 'end');
  headers.forEach(function(h) { if (current.indexOf(h) < 0) sheet.getRange(1, sheet.getLastColumn() + 1).setValue(h); });
  measStageV40_('esh_frozen', 'start', { sheet: sheetName });
  sheet.setFrozenRows(1);
  measStageV40_('esh_frozen', 'end');
  return sheet;
}

function clearCostItemsCache_() {
  clearTableCache_(COST_SETTINGS_SHEET);
  clearTableCache_(COST_ITEMS_CACHE_KEY);
}

function syncCostItemsToInputSettings_() {
  ensureInputItemSettings_({ autoResize: false });
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(INPUT_SETTINGS_SHEET);
  if (!sheet) return { added: 0 };

  const headers = ['입력그룹', '항목명', '표시여부', '표시순서', '입력방식', '원본시트', '원본항목', '계산여부', '비고'];
  const existing = {};
  if (sheet.getLastRow() >= 2) {
    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, Math.max(sheet.getLastColumn(), headers.length)).getValues();
    data.forEach(function(row) {
      const key = String(row[0] || '').trim() + '|' + String(row[1] || '').trim();
      if (key !== '|') existing[key] = true;
    });
  }

  const rows = getCostItems_({ visibleOnly: false }).map(costItemToInputRow_).filter(function(row) {
    return !existing[row[0] + '|' + row[1]];
  });

  if (rows.length) {
    sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, headers.length).setValues(rows);
  }
  clearInputConfigCache_();
  return { added: rows.length };
}

function clearTableCache_(sheetName) {
  if (sheetName) {
    try {
      delete _TABLE_CACHE[sheetName];
      delete _TABLE_CACHE[sheetName + '__rows'];
    } catch (e) {
      _TABLE_CACHE = {};
    }
    return;
  }
  _TABLE_CACHE = {};
}

function ensureInputItemSettings_(options) {
  options = options || {};
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(INPUT_SETTINGS_SHEET);
  if (!sheet) sheet = ss.insertSheet(INPUT_SETTINGS_SHEET);

  const headers = ['입력그룹', '항목명', '표시여부', '표시순서', '입력방식', '원본시트', '원본항목', '계산여부', '비고'];
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  } else {
    const currentHeaders = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), headers.length)).getValues()[0].map(function(v) { return String(v || '').trim(); });
    if (currentHeaders[0] !== '입력그룹') sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  }

  const existing = new Set();
  if (sheet.getLastRow() >= 2) {
    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, Math.max(sheet.getLastColumn(), headers.length)).getValues();
    data.forEach(function(row) {
      const key = String(row[0] || '').trim() + '|' + String(row[1] || '').trim();
      if (key !== '|') existing.add(key);
    });
  }

  const defaults = getDefaultInputItems_();
  const rowsToAppend = defaults.filter(function(row) {
    return !existing.has(row[0] + '|' + row[1]);
  });

  if (rowsToAppend.length) {
    sheet.getRange(sheet.getLastRow() + 1, 1, rowsToAppend.length, headers.length).setValues(rowsToAppend);
  }

  sheet.setFrozenRows(1);
  if (options.autoResize === true) {
    sheet.autoResizeColumns(1, headers.length);
  }
  try {
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#F8F7F4');
  } catch (e) {}

  clearInputConfigCache_();
  return { added: rowsToAppend.length, total: Math.max(sheet.getLastRow() - 1, 0) };
}

function costItemToInputRow_(item) {
  const group = normalizeCostInputGroup_(item.inputGroup);
  const baseOrder = item.type === '고정비' ? 20 : (item.type === '변동비' ? 60 : 80);
  return [
    group,
    item.label,
    item.show === 'N' ? 'N' : 'Y',
    Number(item.order || 999) || baseOrder,
    '수동',
    item.sourceSheet || sourceSheetForCostGroup_(group),
    item.sourceField || item.label,
    'N',
    (item.type || '비용') + ' · 비용은 마이너스 입력'
  ];
}

function clearInputConfigCache_() {
  try {
    CacheService.getScriptCache().remove(INPUT_CONFIG_CACHE_KEY);
  } catch (e) {}
}

function getDefaultInputItems_() {
  return [
    ['후불', '판매댓수', 'Y', 1, '수동', '후불판매_월간', '판매댓수', 'N', '후불 프로그램 기준'],
    ['후불', '순이익세후', 'Y', 2, '수동', '후불판매_월간', '순이익세후', 'N', '세후 최종값'],
    ['후불', '월세', 'Y', 3, '수동', '후불판매_월간', '월세', 'N', '비용은 마이너스 입력'],
    ['후불', '관리비', 'Y', 4, '수동', '후불판매_월간', '관리비', 'N', '비용은 마이너스 입력'],
    ['후불', '세무사', 'Y', 5, '수동', '후불판매_월간', '세무사', 'N', '비용은 마이너스 입력'],
    ['후불', '세콤', 'Y', 5.5, '수동', '후불판매_월간', '세콤', 'N', '고정비 · 에스원 보안(세콤) · 비용은 마이너스 입력'],
    ['후불', '세금', 'Y', 6, '수동', '후불판매_월간', '세금', 'N', '비용은 마이너스 입력'],
    ['후불', '자동이체', 'Y', 7, '수동', '후불판매_월간', '자동이체', 'N', '비용은 마이너스 입력'],
    ['후불', '이자', 'Y', 8, '수동', '후불판매_월간', '이자', 'N', '비용은 마이너스 입력'],
    ['후불', '가개통', 'Y', 9, '수동', '후불판매_월간', '가개통', 'N', '차감/변동지출 후보'],
    ['후불', '환수', 'Y', 10, '수동', '후불판매_월간', '환수', 'N', '차감 발생 시'],
    ['후불', '메모', 'Y', 99, '수동', '후불판매_월간', '메모', 'N', '월별 특이사항'],
    ['후불', '증감', 'N', 901, '자동계산', '계산값', '후불증감', 'Y', '이달 판매대수 - 전월 판매대수'],
    ['후불', '후불합계', 'N', 902, '자동계산', '계산값', '후불수익', 'Y', '대시보드 자동계산'],

    ['중고', '판매대수', 'N', 1, '자동연동', '중고앱연동', '판매대수', 'Y', '중고관리앱 연동값'],
    ['중고', '판매금액', 'N', 2, '자동연동', '중고앱연동', '판매금액', 'Y', '중고관리앱 연동값'],
    ['중고', '매입금액', 'N', 3, '자동연동', '중고앱연동', '매입금액', 'Y', '중고관리앱 연동값'],
    ['중고', '총잔고금액', 'N', 4, '자동연동', '중고앱연동', '재고원가', 'Y', '중고관리앱 연동값'],
    ['중고', '순이익자동', 'N', 5, '자동연동', '중고앱연동', '순마진', 'Y', '중고관리앱 순마진'],
    ['중고', '순이익조정', 'Y', 6, '수동', '중고판매_월간', '순이익조정', 'N', '실제 장부 보정용'],
    ['중고', '식대', 'Y', 7, '수동', '중고판매_월간', '식대', 'N', '비용은 마이너스 입력'],
    ['중고', '케이스액세서리', 'Y', 8, '수동', '중고판매_월간', '케이스액세서리', 'N', '비용은 마이너스 입력'],
    ['중고', '매장용품', 'Y', 9, '수동', '중고판매_월간', '매장용품', 'N', '비용은 마이너스 입력'],
    ['중고', '이자비용', 'Y', 10, '수동', '중고판매_월간', '이자비용', 'N', '비용은 마이너스 입력'],
    ['중고', '기타비용', 'Y', 11, '수동', '중고판매_월간', '기타비용', 'N', '비용은 마이너스 입력'],
    ['중고', '미수금', 'Y', 12, '수동', '중고판매_월간', '미수금', 'N', '비용/차감 발생 시'],
    ['중고', '메모', 'Y', 99, '수동', '중고판매_월간', '메모', 'N', '월별 특이사항'],
    ['중고', '순이익확정', 'N', 901, '자동계산', '계산값', '중고순이익확정', 'Y', '순이익자동 + 순이익조정'],
    ['중고', '중고합계', 'N', 902, '자동계산', '계산값', '중고수익', 'Y', '대시보드 자동계산'],

    ['현황', '당월판매금액', 'N', 1, '자동계산', '계산값', '당월판매금액', 'Y', '연동/입력값 기준 자동 표시'],
    ['현황', '당월매입금액', 'N', 2, '자동연동', '중고앱연동', '매입금액', 'Y', '중고관리앱 연동값'],
    ['현황', '중고총잔고금액', 'N', 3, '자동연동', '중고앱연동', '재고원가', 'Y', '중고관리앱 연동값'],
    ['현황', '재고수량', 'N', 3.5, '자동연동', '중고앱연동', '재고수량', 'Y', '중고관리앱 현재 재고수량'],
    ['현황', '중고당월매입금액', 'N', 4, '자동연동', '중고앱연동', '매입금액', 'Y', '중고관리앱 연동값'],
    ['현황', '중고당월판매금액', 'N', 5, '자동연동', '중고앱연동', '판매금액', 'Y', '중고관리앱 연동값'],
    ['현황', '장기재고', 'N', 6, '자동연동', '중고앱연동', '장기재고', 'Y', '중고관리앱 연동값'],
    ['현황', '일일수익', 'N', 901, '자동계산', '계산값', '일일수익', 'Y', '(후불수익+중고수익) ÷ 기준일수'],
    ['현황', '일일비용', 'N', 902, '자동계산', '계산값', '일일비용', 'Y', '(고정비용+변동지출) ÷ 기준일수'],

    ['현금', '출금', 'Y', 1, '수동', '종합_월간입력', '출금', 'N', '메인 손익 미반영, 통계용'],
    ['현금', '생활비', 'Y', 2, '수동', '종합_월간입력', '생활비', 'N', '메인 손익 미반영, 통계용'],
    ['현금', '메모', 'Y', 99, '수동', '종합_월간입력', '현금메모', 'N', '현금흐름 특이사항']
  ];
}
    /* ===== 발췌 끝 ===== */
    return {
      dashboard(month){ _TABLE_CACHE = {}; const data = buildDashboardDataFromStandardMonthlyV09416_(month); data.monthCloseStatus = getMonthCloseStatusSafeV094165_(month); return sanitizeWebAppReturnV094165_(data); },
      analysis(month){ return appGetNowAnalysisCoreV52_(month); }
    };
  })();
  const client = (function () {
    const root = env.root;
    const document = {
      getElementById: (id) => root.getElementById(id),
      querySelector: (s) => root.querySelector(s),
      querySelectorAll: (s) => root.querySelectorAll(s),
      createElement: (t) => window.document.createElement(t)
    };
    let currentData = null;
    function toast(){} function setInputSheetMode_(){} function setSheetHelp_(t){ const el = document.getElementById('sheetHelp'); if (el) el.style.display = 'none'; }
    function closeMore(){ const el = document.getElementById('moreSheet'); if (el) el.classList.remove('open'); }
    function renderFreshV48_(){} function updateTopMeta_(){} function pullUsedAppFromUsedTab_(){} function setActiveNav(){}
    /* ===== 월간 index.html (V56) 발췌 ===== */

let dashboardReadEpochV36 = 0;
const dashboardRequestsV36 = {};
let inputPrefetchTimerV36 = null;
let dashboardRequestToken = 0;
let isMonthCloseRunning = false;
let currentInputForm = null;
let currentInputGroup = '후불';
let lastManagementData = null;
let isInputSaving = false;
let isUsedTabSyncing = false;
let appConfirmCallback = null;
let inputFormCache = {};
let inputFormLoading = {};
let inputFormToken = {};
let inputFormOpenedMonth = '';
let inputFormReadyToSave = true;
let inputFormCacheDisplayMode = '';
const INPUT_FORM_CLIENT_TTL_MS = 30 * 60 * 1000;
const INPUT_FORM_LOCAL_CACHE_PREFIX = 'yescd_input_form_cache_v36_';
const LAST_SELECTED_MONTH_KEY = 'yescd_last_selected_month_v0812';
const DASHBOARD_CACHE_PREFIX = 'yescd_dashboard_cache_v37_';
const INPUT_PREFETCH_ENABLED_V37 = false;
const SYNC_DASHBOARD_BUNDLE_ENABLED_V38 = true;
const PERF_REPORT_ENABLED_V37 = true;
const STORED_VIEW_SLOW_MS_V40 = 60 * 1000;
const FOREGROUND_FRESHNESS_KEY_PREFIX_V35 = 'yescd_foreground_freshness_v36_';
let isForegroundFreshnessRunningV35 = false;
let foregroundFreshnessTimerV35 = null;
const FRESH_V48 = { mutationAt:0, sentAt:0, inFlight:false, inFlightMonth:'', lastSuccessAt:{}, failCount:0, retryTimer:null, skipCount:0, state:'', stateMonth:'', awaitApply:'', pending:null, pendingTimer:null, everRan:false };
const FRESH_FAIL_RETRY_MS_V48 = [10000, 30000];
const FRESH_SKIP_RETRY_MS_V48 = 3000;
const FRESH_SKIP_RETRY_MAX_V48 = 20;
const FRESH_DUP_GUARD_MS_V48 = 30 * 1000;
const perfV37 = { marks: [], sent: false, sawSync: false, inputSent: 0 };
let storedViewV40 = null;
const NOW_V49 = { cache:{}, inFlight:false, retryTimer:null };
const NOW_TTL_MS_V49 = 3 * 60 * 1000;
let saveBlockedLastV48 = 0;
let confirmKeyboardSafeBound = false;
const _HTML_ESCAPE_MAP = {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};

function renderDashboardBaseV49_(d){
  const profitClass = d.prevDataAvailable === false ? 'muted' : (d.profitDiff >= 0 ? 'pos' : 'neg');
  const purchaseForBar = Math.abs(Number(d.usedMonthlyPurchase || 0));
  const salesForBar = Math.abs(Number(d.usedMonthlySales || 0));
  const maxTrade = Math.max(purchaseForBar, salesForBar, 1);
  const memo = (d.memoLines || [])
    .map(line => String(line || '').replace(/비율은\s*-([0-9.]+)%/g, '비율은 $1%'))
    .filter(Boolean)
    .slice(0,4);
  const insightStatus = insightStatus_(d);
  const purchaseDisplayText = usedMoneyAbsText_(d.usedMonthlyPurchaseText || d.usedMonthlyPurchase || '0원', '0원');
  const salesDisplayText = d.usedMonthlySalesText || '연동 전';
  document.getElementById('content').innerHTML = `
    <section class="hero">
      <div class="hero-left"><div class="hero-label">이달 순이익</div><div class="hero-value">${escapeHtml(d.totalProfitText)}</div><div class="hero-meta">${d.prevDataAvailable === false ? '' : '전월 대비 '}<span class="${profitClass}">${escapeHtml(d.profitDiffText)}</span></div>${recordDiffLineV56_(d)}</div>
      ${heroSplit(d)}
    </section>
    <section class="section" id="summary">
      <div class="section-head"><div><div class="section-title">핵심 지표</div></div><button class="more-btn" onclick="openMore('core')">더보기</button></div>
      <div class="grid2">
        ${stat('income','money','후불수익',d.postpaidTotalText,'판매 '+escapeHtml(d.postpaidCountText),'postpaid')}
        ${stat('income','money-phone','중고+현금수익',d.usedTotalText,d.usedLinkMissing ? '연동 전' : '판매 '+escapeHtml(d.usedCountText),'used')}
        ${stat('expense','receipt','고정비용',d.fixedExpenseText,'자동이체·이자 등','fixed')}
        ${stat('expense','card','변동지출',d.variableExpenseText,'가개통·식대 등','variable')}
      </div>
    </section>
    <section class="section" id="board">
      <div class="section-head"><div><div class="section-title">월 매장 현황</div></div></div>
      <div class="ops-grid">${op('↗','일일수익',d.dailyProfitText || d.dailySalesText)}${op('↘','일일비용',d.dailyCostText)}</div>
      <div class="board-panel">${boardStockLine_(d)}<div class="compare">${compareLine('이달매입', purchaseDisplayText, purchaseForBar, maxTrade, 'expense')}${compareLine('이달판매', salesDisplayText, salesForBar, maxTrade, 'income')}</div><div class="board-flow-note">${tradeGapNote_(purchaseForBar, salesForBar, purchaseDisplayText, salesDisplayText) || ''}</div></div>
    </section>
    <section class="section" id="costTop">
      <div class="section-head"><div><div class="section-title">비용 TOP3</div></div></div>
      <div class="top3-wrap"><div class="top3-card"><div class="top3-head"><span>고정비용</span><span>TOP3</span></div><div class="top3-list">${topRows(d.fixedTop3)}</div></div><div class="top3-card"><div class="top3-head"><span>변동지출</span><span>TOP3</span></div><div class="top3-list">${topRows(d.variableTop3)}</div></div></div>
    </section>
    <section class="section insight" id="insight" hidden></section>
  `;
}

function costSimpleV49_(d){
  // v50: 고정비·변동비 합계는 핵심 지표에 이미 있으므로, 여기서는 금액 큰 항목 3개만 보여준다.
  const sec = document.getElementById('costTop');
  if(!sec) return;
  const cdx = d.costDetails || {};
  const src = (cdx.fixed || cdx.variable) ? [].concat((cdx.fixed || []).map(r => ({ r: r, t: '고정' })), (cdx.variable || []).map(r => ({ r: r, t: '변동' })), (cdx.special || []).map(r => ({ r: r, t: '특수' })))
    : [].concat((d.fixedTop3 || []).map(r => ({ r: r, t: '고정' })), (d.variableTop3 || []).map(r => ({ r: r, t: '변동' })));
  const all = src.filter(x => !(x.r && x.r.excludedFromProfit)).map(x => ({ label: x.r.label, amt: Math.abs(Number(x.r.value !== undefined ? x.r.value : topRowAmount_(x.r)) || 0), t: x.t }))
    .filter(x => x.amt > 0).sort((a, b) => b.amt - a.amt).slice(0, 5);
  const rows = all.length ? all.map((x, i) => '<div style="display:flex;justify-content:space-between;align-items:center;padding:9px 2px;' + (i ? 'border-top:1px solid rgba(0,0,0,.06)' : '') + '">' +
      '<div style="font-weight:700;font-size:15px">' + escapeHtml(x.label) + ' <span style="font-size:11px;font-weight:700;opacity:.55">' + x.t + '</span></div>' +
      '<div style="font-weight:800;font-size:16px">' + x.amt.toLocaleString('ko-KR') + '원</div></div>').join('')
    : '<div style="padding:9px 2px;opacity:.6">비용 입력 없음</div>';
  sec.innerHTML = '<div class="section-head"><div><div class="section-title">비용 TOP5</div></div></div><div style="background:#fff;border-radius:16px;padding:2px 14px">' + rows + '</div>';
}

function nowPatchV49_(d, a){
  const heroLabel = document.querySelector('#content .hero .hero-label');
  const heroMeta = document.querySelector('#content .hero .hero-meta');
  if(heroLabel) heroLabel.textContent = '현재 입력 기준 순이익';
  if(heroMeta){
    const cmp = a.compare;
    const cmpHtml = cmp ? ('중고·현금 지난달 1~' + cmp.upto + '일보다 <span class="' + (cmp.diff >= 0 ? 'pos' : 'neg') + '">' + escapeHtml(nowSignedV49_(cmp.diff)) + '</span>') : ''; // 지난달 같은 날짜(1~어제)까지 비교
    const st = (d && d.usedLinkStatus) || {};
    const syncText = formatTopSyncTime_(st.syncTime || st.lastSyncTime || d.usedLinkSyncTime || '');
    const meta2 = ['중고 동기화 ' + (syncText || '-'), '후불 최종 입력 ' + (a.postpaidLastInput ? nowMdV49_(a.postpaidLastInput) : '기록 없음')];
    heroMeta.innerHTML = cmpHtml; // v49: 동기화·입력 시각은 상단 상태 줄 한 곳에만 표시한다
    void meta2;
  }
  const board = nowForecastElV49_();
  if(board){
    const p = a.projection, rc = a.recent;
    const man = (n) => { const v = Math.round((Number(n) || 0) / 10000); return v.toLocaleString('ko-KR') + '만'; };
    const tile = (title, value, sub, cls) => '<article class="op-card ' + (cls || 'income') + '"><div class="op-title"><span>' + title + '</span></div><div class="op-value">' + value + '</div>' + (sub ? '<div style="font-size:11.5px;opacity:.65;margin-top:2px">' + sub + '</div>' : '') + '</article>';
    const tiles = [];
    if(rc){
      tiles.push(tile('어제 ' + escapeHtml(nowMdV49_(rc.yesterday)), rc.ydCount + '대 · ' + man(rc.ydProfit), '중고 마진' + (rc.ydCash ? ' · 현금 ' + man(rc.ydCash) : '')));
      const diffN = rc.week.count - rc.lastWeek.count;
      tiles.push(tile('최근 7일', rc.week.count + '대 · ' + man(rc.week.profit), '그 전 7일 ' + rc.lastWeek.count + '대 · ' + man(rc.lastWeek.profit)));
    }
    const tm = a.topModels || [];
    const tmHtml = tm.length ? '<div class="board-panel"><div style="font-weight:800;margin-bottom:6px">이번 달 많이 팔린 모델</div>' + tm.map((o, i) => '<div style="display:flex;justify-content:space-between;padding:5px 0;' + (i ? 'border-top:1px solid rgba(0,0,0,.06)' : '') + '"><span style="font-weight:700">' + (i + 1) + '. ' + escapeHtml(o.model) + '</span><span><b>' + o.count + '대</b> <span style="font-size:12px;opacity:.65">평균 마진 ' + Number(o.avg || 0).toLocaleString('ko-KR') + '원</span></span></div>').join('') + '</div>' : '';
    const target = Number(a.target && a.target.example || 0), tp = Number(d.totalProfit || 0);
    let targetLine = '';
    if(a.target && a.target.confirmed && target){ const gap = target - tp; targetLine = gap <= 0 ? '목표 ' + man(target) + '원 달성' : '목표까지 ' + man(gap) + '원' + (p && p.remainDays ? ' · 하루 ' + nowWonV49_(Math.ceil(gap / p.remainDays)) : ''); }
    board.innerHTML = '<div class="section-head"><div><div class="section-title">판매 흐름</div></div></div>' +
      (tiles.length ? '<div class="ops-grid">' + tiles.join('') + '</div>' : '') + tmHtml +
      (targetLine ? '<div class="board-panel"><div style="font-weight:800">' + escapeHtml(targetLine) + '</div></div>' : '');
  }
  try{ renderFreshV48_(); }catch(_){ }
  const ins = document.getElementById('insight');
  if(ins){
    /* 2026-12-04: 뻔한 자동 요약("매출이 늘었습니다") 대신 실제 액션·경고만 1~3줄. 없으면 섹션째 숨김. */
    const todos = buildNowTodosV57_(d, a).slice(0, 3);
    if(!todos.length){ ins.hidden = true; ins.innerHTML = ''; }
    else {
      ins.hidden = false;
      const list = todos.map((t, i) => '<div class="check ' + (i === 0 ? 'primary' : '') + '"><span class="bullet ' + (i === 0 ? 'danger' : 'warn') + '"></span><span>' + escapeHtml(t.text) + (t.sub ? '<div class="check-sub">' + escapeHtml(t.sub) + '</div>' : '') + '</span></div>').join('');
      ins.innerHTML = '<div class="insight-head"><div class="insight-title">지금 할 일</div></div><div class="check-list">' + list + '</div>';
    }
  }
}

/* 2026-12-04 — 종합 하단 `지금 할 일`: 실제 신호만 모은다(서버 분석 + 화면에서 바로 계산되는 값).
   순서: 데이터 미입력/연동 지연 → 전월 대비 급감 → 고정비 페이스 미달 → 고가 장기 재고 → 마진 하락 */
function nowManV57_(n){ const v = Math.round(Math.abs(Number(n) || 0) / 10000); return v.toLocaleString('ko-KR') + '만원'; }
function buildNowTodosV57_(d, a){
  d = d || {}; a = a || {};
  const out = [];
  const num = function(v){ return Math.round(Number(String(v == null ? '' : v).replace(/[^0-9.-]/g, '')) || 0); };
  const todayN = Number(a.today ? String(a.today).slice(8, 10) : 0) || 0;
  const monthDays = Number(a.monthDays || 0) || 30;
  const st = d.usedLinkStatus || {};
  const syncRaw = st.syncTime || st.lastSyncTime || d.usedLinkSyncTime || '';
  const syncDt = parseTopSyncDate_(syncRaw);
  const syncAgeH = syncDt ? Math.floor((Date.now() - syncDt.getTime()) / 3600000) : null;
  const postpaid = num(d.postpaidTotal);
  const fixed = Math.abs(num(d.fixedExpense));
  const rev = Math.max(0, postpaid) + Math.max(0, num(d.usedTotal));

  if(syncAgeH !== null && syncAgeH >= 48) out.push({ kind: 'sync_stale', text: '중고 동기화 ' + Math.floor(syncAgeH / 24) + '일 지남 — ↻ 눌러 갱신' });
  if(todayN >= 5 && postpaid === 0) out.push({ kind: 'postpaid_missing', text: '이달 후불 실적 0원 — 후불 입력 확인' });

  const cmp = a.compare;
  if(cmp && cmp.prev && Math.abs(num(cmp.prev.total)) >= 300000){
    const cur = num(cmp.cur && cmp.cur.total), prev = num(cmp.prev.total);
    const rate = prev ? (cur - prev) / Math.abs(prev) : 0;
    if(rate <= -0.4) out.push({ kind: 'revenue_drop', text: '지난달 같은 기간(' + cmp.upto + '일)보다 ' + nowSignedV49_(cur - prev) + ' (' + Math.round(rate * 100) + '%)' });
  }

  if(todayN >= 5 && fixed > 0){
    const pace = fixed * Math.min(1, (todayN - 1) / monthDays);
    if(pace > 0 && rev < pace - 10000) out.push({ kind: 'fixed_pace', text: '고정비 페이스보다 ' + nowManV57_(pace - rev) + ' 모자람 (수익 ' + nowManV57_(rev) + ' / 페이스 ' + nowManV57_(pace) + ')' });
  }

  const hs = highPriceStockV57_();
  const longTodo = (a.todos || []).filter(t => t && t.kind === 'long_stock')[0];
  /* 2026-12-05: 중고 탭에서 이미 본 기기는 접고, 새로 기준을 넘은 기기만 띄운다 */
  const seenHs = (env && env.seenHighStock) || {};
  const newHs = hs.all.filter(function(x){ return x.id && !seenHs[x.id]; });
  if(newHs.length > 0) out.push({ kind: 'high_stock', text: '새로 ' + Math.round(HS_MIN_COST_V58 / 10000) + '만원+ ' + HS_MIN_DAYS_V58 + '일 넘은 재고 ' + newHs.length + '대 (원가 ' + nowManV57_(newHs.reduce(function(s, x){ return s + x.cost; }, 0)) + ') — 가격 조정 검토', sub: newHs.slice(0, 3).map(function(x){ return x.model + ' ' + x.days + '일'; }).join(' · ') });
  else if(hs.count > 0) { /* 모두 본 기기 — 접음 */ }
  else if(longTodo) out.push({ kind: 'long_stock', text: nowTodoTextV49_(longTodo), sub: (a.stock && a.stock.oldest && a.stock.oldest.length) ? ('오래된 순: ' + a.stock.oldest.map(o => o.model + ' ' + o.days + '일').join(' · ')) : '' });

  (a.todos || []).forEach(function(t){ if(t && t.kind === 'margin_drop') out.push({ kind: 'margin_drop', text: nowTodoTextV49_(t) }); });
  return out;
}

/* 지금 재고 중 고가 장기 재고 — used_t2_items(중고관리앱) 실제 값으로만 계산한다.
   2026-12-05: 기준을 중고 앱 통계 탭과 하나로 맞춤(매입가 50만원 이상 · 입고 30일 이상 · 재고중) */
/* 기준값은 중고 앱 통계 탭이 바꾸는 used_t2_settings 'highage' 를 읽는다(못 읽으면 50만·30일). 바꾸는 건 중고 앱에서만 */
const HS_MIN_COST_V58 = (env && env.highAge && env.highAge.price) || 500000, HS_MIN_DAYS_V58 = (env && env.highAge && env.highAge.days) || 30;
const USED_APP_ITEM_URL_V58 = 'https://yesmobile-roos0200.github.io/yes-used-app/?item=';
function highPriceStockV57_(){
  const items = (env && env.usedItems) || [];
  const today = new Date();
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const list = [];
  items.forEach(function(r){
    if(String((r && r.status) || '').trim() !== '재고중') return;
    const cost = Math.abs(Number(String(r.buy_price == null ? '' : r.buy_price).replace(/[^0-9.-]/g, '')) || 0);
    if(cost < HS_MIN_COST_V58) return;
    const dt = r.in_date ? new Date(r.in_date) : null;
    if(!dt || isNaN(dt.getTime())) return;
    const age = Math.floor((t0 - new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime()) / 86400000);
    if(age < HS_MIN_DAYS_V58) return;
    const cap = String(r.capacity || '').trim();
    const nm = (String(r.model || r.brand || '모델 미기재').trim() + (cap ? ' ' + cap : '')).slice(0, 22);
    list.push({ model: nm, days: age, cost: cost, id: String(r.manage_id || '') });
  });
  list.sort(function(a, b){ return b.days - a.days || b.cost - a.cost; });
  return {
    count: list.length,
    cost: list.reduce(function(s, x){ return s + x.cost; }, 0),
    oldest: list.slice(0, 3),
    all: list,
    oldestText: list.length ? ('오래된 순: ' + list.slice(0, 3).map(function(x){ return x.model + ' ' + x.days + '일'; }).join(' · ')) : ''
  };
}

function openMore(type){
  setInputSheetMode_(false);
  if(!currentData){ toast('데이터를 먼저 불러오는 중'); return; }
  setSheetHelp_('');
  const c = currentData.costDetails || {};
  if(type === 'costAll' || type === 'fixed' || type === 'variable' || type === 'special'){
    const titleMap = {costAll:'비용 상세', fixed:'고정비용 상세', variable:'변동비용 상세', special:'일회성 비용'};
    document.getElementById('sheetTitle').textContent = titleMap[type] || '비용 상세';
    const cashRefHtmlV45 = cashReferenceGroupV45_(c.cashReference);
    const html = type === 'fixed'
      ? costDetailGroup_('고정비용', c.fixedTotalText, c.fixed)
      : (type === 'variable'
        ? (cashRefHtmlV45 ? `<div class="cost-detail-wrap">${costDetailGroup_('변동비용', c.variableTotalText, c.variable)}${cashRefHtmlV45}</div>` : costDetailGroup_('변동비용', c.variableTotalText, c.variable))
        : (type === 'special'
          ? costDetailGroup_('일회성 비용', c.specialTotalText, c.special)
          : `<div class="cost-detail-wrap">${costDetailGroup_('고정비용', c.fixedTotalText, c.fixed)}${costDetailGroup_('변동비용', c.variableTotalText, c.variable)}${cashRefHtmlV45}${costDetailGroup_('일회성 비용', c.specialTotalText, c.special)}</div>`));
    document.getElementById('sheetBody').innerHTML = html;
    document.getElementById('moreSheet').classList.add('open');
    return;
  }
  const sections = currentData.detailSections || {};
  const items = sections[type] || [];
  const titles = {core:'핵심 지표 더보기',postpaid:'후불수익 상세',used:'중고수익 상세',fixed:'고정비용 상세',variable:'변동지출 상세',cash:'현금흐름 참고'};
  document.getElementById('sheetTitle').textContent = titles[type] || '상세보기';
  document.getElementById('sheetBody').innerHTML = items.length ? items.map(item => detailRow(item, type)).join('') : `<div class="detail-row"><div><div class="detail-label">표시할 항목이 없습니다</div><div class="detail-note">대시보드항목설정에서 표시여부를 확인</div></div><div class="detail-value">-</div></div>`;
  document.getElementById('moreSheet').classList.add('open');
}

function renderUsedDashboard(d){
  const status = d.usedLinkStatus || {};
  const purchaseAbs = usedNumericAbs_(d.usedMonthlyPurchase, d.usedMonthlyPurchaseText);
  const salesAbs = usedNumericAbs_(d.usedMonthlySales, d.usedMonthlySalesText);
  const profitAbs = usedNumericAbs_(d.usedTotal, d.usedTotalText);
  const phoneProfitAbs = usedNumericAbs_(d.usedPhoneProfit, d.usedPhoneProfitText || d.usedTotalText);
  const cashIncomeAbs = usedNumericAbs_(d.usedCashIncome, d.usedCashIncomeText);
  const maxProfitFlow = Math.max(profitAbs, phoneProfitAbs, cashIncomeAbs, 1);
  const maxTradeFlow = Math.max(purchaseAbs, salesAbs, 1);
  const maxFlowAll = Math.max(maxProfitFlow, maxTradeFlow, 1);
  const noUsedData = isUsedDataMissing_(d);
  const missingBlock = usedMissingBlock_(d, noUsedData);
  const usedProfitText = noUsedData ? '데이터 없음' : (d.usedTotalText || '0원');
  const phoneProfitText = noUsedData ? '데이터 없음' : (d.usedPhoneProfitText || d.usedTotalText || '0원');
  const cashIncomeText = noUsedData ? '데이터 없음' : (d.usedCashIncomeText || '0원');
  const cashCountText = noUsedData ? '데이터 없음' : (d.usedCashIncomeCountText || '0건');
  const fieldMissingText = noUsedData ? '데이터 없음' : '미입력';
  const salesCountText = noUsedData ? '데이터 없음' : (d.usedCountText || '0대');
  const buyCountText = noUsedData ? '데이터 없음' : (d.buyCountText || '0대');
  const purchaseTextRaw = d.usedLinkHasPurchase ? (d.usedMonthlyPurchaseText || d.usedMonthlyPurchase || '0원') : fieldMissingText;
  const purchaseText = d.usedLinkHasPurchase ? usedMoneyAbsText_(purchaseTextRaw, '0원') : fieldMissingText;
  const salesText = d.usedLinkHasSales ? (d.usedMonthlySalesText || '0원') : fieldMissingText;
  const stockText = d.usedLinkHasStock ? (d.usedStockBalanceText || '0원') : fieldMissingText;
  const displayStockCountRaw = String(d.usedDisplayStockCountText || d.usedLongStockCountText || '').trim();
  const displayStockCountLinked = !!displayStockCountRaw && !/연동 전|미입력|데이터 없음/.test(displayStockCountRaw);
  const longStockLinked = displayStockCountLinked;
  const longStockText = displayStockCountLinked ? displayStockCountRaw : fieldMissingText;
  const reliability = usedReliabilityInfo_(d, noUsedData, longStockLinked);
  const connection = usedConnectionInfo_(d, noUsedData);
  const syncTime = usedSyncTimeShort_(status.syncTime || status.lastSyncTime || d.usedLinkSyncTime || '');
  document.getElementById('content').innerHTML = `
    <div class="used-page">
      <section class="used-hero">
        <div class="used-hero-top">
          <div><div class="used-title">중고+현금수익 요약</div></div>
          <div class="used-hero-actions">
            <span class="used-status ${usedStatusClass_(status.status)}">${escapeHtml(connection.text)}</span>
            <button class="used-sync-btn" type="button" title="중고관리앱 가져오기" aria-label="중고관리앱 가져오기" onclick="pullUsedAppFromUsedTab_(event)">↻</button>
          </div>
        </div>
        <div><div class="used-profit-value">${escapeHtml(usedProfitText)}</div><div class="used-profit-sub">중고폰 ${escapeHtml(phoneProfitText)} · 현금 ${escapeHtml(cashIncomeText)}${syncTime ? ` · 동기화 ${escapeHtml(syncTime)}` : ''}</div></div>
      </section>
      ${missingBlock}

      <section class="used-section">
        <div class="used-section-head"><div><div class="used-section-title">중고·현금 현황</div><div class="used-section-sub">판매 · 현금 · 매입 · 재고</div></div></div>
        <div class="used-kpi-grid used-kpi-grid-clean">
          ${usedKpi_('판매대수', salesCountText, '', false)}
          ${usedKpi_('판매금액', salesText, '', false)}
          ${usedKpi_('현금건수', cashCountText, '', false)}
          ${usedKpi_('현금성수익', cashIncomeText, '', false)}
          ${usedKpi_('매입수량', buyCountText, '', false)}
          ${usedKpi_('매입금액', purchaseText, '', false)}
          ${usedKpi_('재고수량', longStockText, '', false)}
          ${usedKpi_('재고원가', stockText, '', false)}
        </div>
      </section>

      <section class="used-section used-flow-card">
        <div class="used-section-head"><div><div class="used-section-title">이달 거래·수익 흐름</div><div class="used-section-sub">매입 · 판매 · 중고폰수익 · 현금 · 합계</div></div><div class="used-flow-legend"><span><i class="dot-gray"></i>매입·판매</span><span><i class="dot-accent"></i>수익</span></div></div>
        <div class="used-flow used-flow-compact">
          ${usedFlowRow_('이달매입', purchaseText, purchaseAbs, maxFlowAll, '')}
          ${usedFlowRow_('이달판매', salesText, salesAbs, maxFlowAll, 'accent')}
          <div class="used-flow-sep"></div>
          ${usedFlowRow_('중고폰수익', phoneProfitText, phoneProfitAbs, maxFlowAll, 'accent')}
          ${usedFlowRow_('현금성수익', cashIncomeText, cashIncomeAbs, maxFlowAll, 'accent')}
          ${usedFlowRow_('합계수익', d.usedTotalText, profitAbs, maxFlowAll, 'accent')}
        </div>
        ${(function(){const g = tradeGapNote_(purchaseAbs, salesAbs, purchaseText, salesText); return g ? '<div class="used-flow-note">' + g + '</div>' : '';})()}
      </section>

      ${usedPastCompareCardV0942019_(d, noUsedData, purchaseAbs, salesAbs)}
      ${usedHighStockCardV57_(d)}
    </div>`;
  updateTopMeta_(d);
}

function renderProfitDashboard(d){
  d = d || {};
  updateTopMeta_(d);
  const revenue = Math.max(0, profitNum_(d.postpaidTotal)) + Math.max(0, profitNum_(d.usedTotal));
  const expense = profitNum_(d.fixedExpense) + profitNum_(d.variableExpense) + profitNum_(d.specialExpense);
  const revDiff = profitTotalRevenueDiff_(d);
  const expDiff = profitTotalExpenseDiff_(d);
  const fixed = Math.abs(profitNum_(d.fixedExpense));
  const prevFixed = d.countPrevAvailable ? Math.max(0, fixed - profitNum_(d.fixedExpenseDiff)) : 0;
  const bep = fixed > 0 ? { base: fixed, prev: false } : (prevFixed > 0 ? { base: prevFixed, prev: true } : null);
  const sharePost = Math.max(0, Math.min(1, profitNum_(d.postpaidPositiveShare)));
  const shareUsed = Math.max(0, Math.min(1, profitNum_(d.usedPositiveShare)));
  const postCount = Math.max(0, Math.round(profitNum_(d.postpaidCount)));
  const usedCount = Math.max(0, Math.round(profitNum_(d.usedCount)));
  const flowRows = profitRecentRows_(d);
  const profitText = d.totalProfitText || profitWonText_(d.totalProfit);
  const revenueText = d.totalRevenueText || profitWonText_(revenue);
  const expenseText = d.totalExpenseText || profitWonText_(expense);

  /* 1블록 — 손익분기 진도 (기준선 = 월 고정비) */
  let bepHtml = '';
  if(bep){
    const rate = Math.max(0, Math.min(1, revenue / bep.base));
    const width = Math.max(revenue > 0 ? 3 : 0, Math.round(rate * 1000) / 10);
    const remain = bep.base - revenue;
    const over = remain <= 0;
    bepHtml = '<div class="pf-bep' + (over ? ' over' : '') + '">' +
      '<div class="pf-bep-head"><span>월 고정비 기준선</span><b>' + escapeHtml(profitWonText_(bep.base)) + '</b></div>' +
      '<div class="pf-bep-track"><span style="width:' + width + '%"></span></div>' +
      '<div class="pf-bep-foot">' + (over
        ? '<span class="pf-bep-rate">고정비 넘어 +' + escapeHtml(profitWonText_(Math.abs(remain))) + '</span>'
        : '<span class="pf-bep-rate">회수 ' + Math.round(rate * 100) + '%</span><span class="pf-bep-left">남은 ' + escapeHtml(profitWonText_(remain)) + '</span>') + '</div>' +
      (bep.prev ? '<div class="pf-bep-note">이달 고정비 입력 전 — 지난달 고정비 기준으로 계산</div>' : '') +
      '</div>';
  } else {
    bepHtml = '<div class="pf-bep empty"><div class="pf-bep-head"><span>월 고정비 기준선</span><b>미입력</b></div><div class="pf-bep-note">고정비가 입력되면 손익분기 진도가 표시됩니다</div></div>';
  }

  const mixWidth = (sharePost + shareUsed) > 0 ? sharePost / (sharePost + shareUsed) * 100 : 50;
  const postPct = sharePost + shareUsed > 0 ? Math.round(sharePost / (sharePost + shareUsed) * 100) : 0;
  const usedPct = 100 - postPct;
  const mixHtml = '<div class="pf-mix">' +
    '<div class="pf-mix-head"><span>수익구조</span><span>후불 ' + postPct + '% · 중고+현금 ' + usedPct + '%</span></div>' +
    '<div class="pf-mix-bar"><span class="pf-mix-post" style="width:' + mixWidth.toFixed(1) + '%"></span><span class="pf-mix-used" style="width:' + (100 - mixWidth).toFixed(1) + '%"></span></div>' +
    '<div class="pf-mix-rows">' +
      '<div class="pf-mix-row"><span class="pf-mix-name">후불수익</span><span class="pf-mix-value">' + escapeHtml(d.postpaidTotalText || profitWonText_(d.postpaidTotal)) + '</span></div>' +
      '<div class="pf-mix-row"><span class="pf-mix-name">중고+현금수익</span><span class="pf-mix-value">' + escapeHtml(d.usedTotalText || profitWonText_(d.usedTotal)) + '</span></div>' +
    '</div>' +
    '<div class="pf-mix-note">후불 ' + postCount + '건 · 중고 ' + usedCount + '건 판매</div>' +
    '</div>';

  const block1 = '<section class="pf-card pf-bep-card">' +
    '<div class="pf-card-head"><div class="pf-card-title">손익분기 · 수익구조</div></div>' +
    '<div class="pf-profit"><div class="pf-profit-label">이달 순이익</div><div class="pf-profit-value">' + escapeHtml(profitText) + '</div>' +
      '<div class="pf-profit-meta">' + escapeHtml(profitDeltaPhrase_(profitNum_(d.profitDiff))) + '</div></div>' +
    '<div class="pf-duo">' +
      '<div class="pf-duo-box"><span class="pf-duo-label">총수익</span><strong>' + escapeHtml(revenueText) + '</strong><em class="pf-delta ' + profitDeltaClass_(revDiff) + '">' + escapeHtml(profitDeltaPhrase_(revDiff)) + '</em></div>' +
      '<div class="pf-duo-box expense"><span class="pf-duo-label">총비용</span><strong>' + escapeHtml(expenseText) + '</strong><em class="pf-delta ' + profitDeltaClass_(expDiff) + '">' + escapeHtml(profitDeltaPhrase_(expDiff)) + '</em></div>' +
    '</div>' +
    bepHtml + mixHtml +
    '</section>';

  /* 2블록 — 최근 월별 손익 흐름 */
  const flowHtml = flowRows.map(function(r){
    return '<div class="pf-flow-item"><div class="pf-flow-month">' + escapeHtml(r.label) + '</div>' +
      '<div class="pf-flow-value' + (r.value < 0 ? ' negative' : '') + '">' + escapeHtml(r.text) + '</div>' +
      '<div class="pf-flow-bar' + (r.value < 0 ? ' negative' : '') + '"><span style="height:' + Math.max(6, Math.min(100, r.pct)) + '%"></span></div></div>';
  }).join('');
  const block2 = '<section class="pf-card pf-flow-card">' +
    '<div class="pf-card-head"><div class="pf-card-title">최근 월별 손익 흐름</div></div>' +
    '<div class="pf-flow-grid">' + flowHtml + '</div>' +
    '<div class="pf-flow-note">' + escapeHtml(profitTrendText_(flowRows)) + '</div>' +
    '</section>';

  /* 3블록 — 변동비 특이사항 (전월 대비 크게 튄 항목 2~3개만, 없으면 생략) */
  let varRows = (((d.costDetails || {}).items) || []).filter(function(r){
    return r && r.type === '변동비' && !r.excludedFromProfit && Math.abs(profitNum_(r.diff)) >= 100000;
  }).sort(function(a, b){ return Math.abs(profitNum_(b.diff)) - Math.abs(profitNum_(a.diff)); }).slice(0, 3);
  if(!varRows.length && Math.abs(profitNum_(d.variableExpenseDiff)) >= 100000 && !(((d.costDetails || {}).items) || []).length){
    varRows = [{ label: '변동지출', diff: profitNum_(d.variableExpenseDiff) }];
  }
  const block3 = varRows.length ? '<section class="pf-card pf-var-card">' +
    '<div class="pf-card-head with-action"><div class="pf-card-title">변동비 특이사항</div><button class="pf-more" type="button" onclick="openMore(\'variable\')">상세</button></div>' +
    '<div class="pf-var-list">' + varRows.map(function(r){
      const diff = profitNum_(r.diff);
      return '<div class="pf-var-row"><span class="pf-var-name">' + escapeHtml(profitCleanLabel_(r.label)) + '</span><span class="pf-var-delta ' + (diff > 0 ? 'up' : 'down') + '">' + escapeHtml(profitSignedManwon_(diff)) + '</span></div>';
    }).join('') + '</div>' +
    '<div class="pf-var-note">전월 대비 10만원 이상 움직인 변동비만</div>' +
    '</section>' : '';

  document.getElementById('content').innerHTML = '<div class="profit-page">' + block1 + '<div class="pf-side">' + block2 + block3 + '</div></div>';
  /* 예전엔 여기서 .app 으로 smooth 스크롤을 걸었다 — 붙은 상단 바 높이만큼 카드 제목이 가려지고
     탭 이동(맨 위로)도 덮어써서 뺐다(2026-12-06). */
}
function insightStatus_(d){
  const status = String((d && d.status) || '');
  const st = (d && d.standardMonthlyStatus) || {};
  const dataType = String(st.dataType || ((d && d.monthRangeInfo && d.monthRangeInfo.label) || '') || '').trim();
  const auditState = String(st.auditState || '').trim();
  const standardState = String(st.standardState || '').trim();
  const includeStats = String(st.includeStats || '').trim().toUpperCase();
  const profit = Number((d && d.totalProfit) || 0);

  // v09.4.17.7: 이번 달 체크 문구는 서버 자연어 판단값 사용.
  // 과거 표준화·수동보정 구간은 상태값을 참고용으로만 표시한다.
  if(dataType.indexOf('공백') >= 0) return {label:'제외', cls:'warn'};
  if(auditState.indexOf('특수월') >= 0 || standardState.indexOf('특수월') >= 0) return {label:'제외', cls:'warn'};
  if(dataType.indexOf('전환월') >= 0) return {label:'참고', cls:'warn'};
  if(includeStats === 'N') return {label:'제외', cls:'warn'};
  if(status.indexOf('위험') >= 0 || profit < 0) return {label:'위험', cls:'danger'};
  if(status.indexOf('주의') >= 0 || status.indexOf('확인') >= 0 || status.indexOf('매입') >= 0) return {label:'주의', cls:'warn'};
  return {label:'양호', cls:'ok'};
}

function usedMoneyAbsText_(value, fallback){
  const raw = String(value ?? '').trim();
  if(/연동 전|미입력|데이터 없음/.test(raw)) return raw || fallback || '미입력';
  const n = usedParseNumber_(raw);
  if(isNaN(n)) return raw.replace(/^\s*-\s*/, '');
  return Math.round(Math.abs(n)).toLocaleString('ko-KR') + '원';
}

function escapeHtml(v){ return String(v ?? '').replace(/[&<>"']/g, s => _HTML_ESCAPE_MAP[s]); }

function recordDiffLineV56_(d){
  // v56: 매월 1일 자동 기록 뒤 숫자가 바뀌었으면 한 줄만 보여 준다(차이 없으면 안 보임).
  try{
    const st = (d && d.monthCloseStatus) || {};
    if(st.status !== '기록') return '';
    const diff = Math.round((Number(d.totalProfit) || 0) - (Number(st.totalProfit) || 0));
    if(!diff) return '';
    return '<div class="hero-meta">기록 대비 ' + (diff > 0 ? '+' : '-') + formatWonClient_(Math.abs(diff)) + '</div>';
  }catch(_){ return ''; }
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

function stat(color, icon, title, value, meta, detailKey){
  const valueCls = String(value || '').trim().startsWith('-') ? ' neg' : '';
  const tone = (detailKey === 'postpaid' || detailKey === 'used') ? 'income' : ((detailKey === 'fixed' || detailKey === 'variable') ? 'expense' : 'neutral');
  const cardTone = tone !== 'neutral' ? ' ' + tone : '';
  const iconTone = tone !== 'neutral' ? tone : color;
  const iconHtml = solidKpiIcon_(detailKey);
  return `<article class="stat-card${cardTone}" onclick="openMore('${detailKey}')"><button class="more-mini" type="button" onclick="event.stopPropagation();openMore('${detailKey}')">더보기</button><div class="stat-top"><div class="ico ${escapeAttr(iconTone)}">${iconHtml}</div><div class="stat-title">${escapeHtml(title)}</div></div><div class="stat-value${valueCls}">${escapeHtml(value)}</div><div class="stat-meta">${meta}</div></article>`;
}

function op(icon, name, value){
  const cls = String(value).trim().startsWith('-') ? 'neg' : '';
  const tone = /비용|지출|매입/.test(String(name || '')) ? 'expense' : 'income';
  return `<article class="op-card ${tone}"><div class="op-title"><span>${icon}</span><span>${escapeHtml(name)}</span></div><div class="op-value ${cls}">${escapeHtml(value)}</div></article>`;
}

function boardStockLine_(d){
  const raw = String((d && d.usedStockBalanceText) || '').trim();
  const missing = !raw || /연동 전|미입력|데이터 없음/.test(raw);
  const countRaw = String((d && d.usedDisplayStockCountText) || '').trim();
  const countOk = !!countRaw && !/연동 전|미입력|데이터 없음/.test(countRaw);
  const countHtml = countOk ? ' <span class="board-stock-count">· 재고 ' + escapeHtml(countRaw) + '</span>' : '';
  const valueHtml = missing ? '<span class="status-pill">' + escapeHtml(raw || '연동 전') + '</span>' : escapeHtml(raw);
  return '<div class="board-stock-line"><div class="board-stock-label">중고보유액' + countHtml + '</div><div class="board-stock-value">' + valueHtml + '</div></div><div class="board-stock-divider"></div>';
}

function compareLine(name, valueText, valueAbs, maxValue, color){
  const missing = /연동 전|미입력|데이터 없음/.test(String(valueText||''));
  const n = Math.abs(Number(valueAbs || 0));
  const max = Math.max(Math.abs(Number(maxValue || 0)), 1);
  const rawPct = missing || n <= 0 ? 0 : (n / max) * 100;
  const pct = Math.max(0, Math.min(100, Math.round(rawPct * 10) / 10));
  const tone = color === 'expense' ? 'expense' : 'income';
  return `<div class="compare-row"><div class="compare-name">${escapeHtml(name)}</div><div class="compare-bar ${tone}"><span style="width:${pct}%"></span></div><div class="compare-value ${tone}">${escapeHtml(valueText || '-')}</div></div>`;
}

function tradeGapNote_(purchaseAbs, salesAbs, purchaseText, salesText){
  if(/연동 전|미입력|데이터 없음/.test(String(purchaseText || '') + String(salesText || ''))) return '';
  const p = Math.abs(Number(purchaseAbs || 0));
  const s = Math.abs(Number(salesAbs || 0));
  if(!p && !s) return '';
  const gap = Math.abs(s - p);
  if(!gap) return '매입과 판매가 같음';
  return (s > p ? '판매가 매입보다 ' : '매입이 판매보다 ') + gap.toLocaleString('ko-KR') + '원 많음';
}

function topRows(rows){
  rows = rows || [];
  if(!rows.length) return '<div class="empty-mini">표시할 비용 없음</div>';
  const top = rows.slice(0,3);
  const max = Math.max.apply(null, top.map(topRowAmount_).concat([1]));
  return top.map((r,i)=>{
    const amt = topRowAmount_(r);
    const pct = amt > 0 ? Math.max(4, Math.min(100, Math.round(amt / max * 1000) / 10)) : Math.max(4, Math.min(100, Number(r.barPercent || 5)));
    return `<div class="rank-row"><div class="rank-no${i===0?' top':''}">${i+1}</div><div class="rank-main"><div class="rank-top"><div class="rank-label">${escapeHtml(r.label)}</div><div class="rank-value">${escapeHtml(r.valueText)}</div></div><div class="rank-bar"><span class="${i===0?'top':''}" style="width:${pct}%"></span></div></div></div>`;
  }).join('');
}

function isSingleLineCheckLine_(raw){
  const plain = checkPlainText_(raw);
  // v09.4.19.4: 한 줄로 들어가는 짧은 판단문은 강제로 한 줄 유지.
  // 긴 항목만 브라우저 자연 줄바꿈 또는 문장 단위 줄바꿈 처리.
  return plain.length > 0 && plain.length <= 26;
}

function formatCheckLine_(line){
  const raw = String(line || '').replace(/^•\s*/,'').replace(/\s+/g, ' ').trim();
  const safe = escapeHtml(raw);
  const stronged = safe.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  if(!shouldBreakCheckLine_(raw)) return stronged;
  return stronged
    .replace(/\.\s+(?=\S)/g, '.<br>')
    .replace(/요\.\s+(?=\S)/g, '요.<br>');
}

function topRowAmount_(r){
  if(r && r.value != null && isFinite(Number(r.value))) return Math.abs(Number(r.value));
  const n = Number(String((r && (r.valueText || '')) || '').replace(/[^0-9.-]/g, ''));
  return isFinite(n) ? Math.abs(n) : 0;
}

function nowSignedV49_(n){ n = Math.round(Number(n) || 0); return (n > 0 ? '+' : (n < 0 ? '-' : '')) + formatWonClient_(Math.abs(n)); }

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

function nowMdV49_(ymd){ const s = String(ymd || ''); return s.length >= 10 ? (Number(s.slice(5,7)) + '/' + Number(s.slice(8,10))) : ''; }

function nowForecastElV49_(){
  let el = document.getElementById('forecastV49');
  if(el) return el;
  const anchor = document.getElementById('costTop') || document.getElementById('board');
  if(!anchor || !anchor.parentNode) return null;
  el = document.createElement('section');
  el.className = 'section';
  el.id = 'forecastV49';
  anchor.parentNode.insertBefore(el, anchor.nextSibling); // v49: 비용 TOP3 밑
  return el;
}

function nowWonV49_(n){ return formatWonClient_(Math.round(Number(n) || 0)); }

function nowTodoTextV49_(t){
  try{
    if(t.kind === 'long_stock') return '60일 넘은 재고 ' + t.count + '대 (원가 ' + nowManV49_(t.cost).replace('약 ','') + ')' + (t.veryLong ? ' · 90일 넘은 ' + t.veryLong + '대' : '');
    if(t.kind === 'margin_drop') return '중고 평균마진 하락 (' + nowWonV49_(t.prevAvg) + ' → ' + nowWonV49_(t.recentAvg) + ')';
    if(t.kind === 'postpaid_stale') return '후불 입력 ' + t.days + '일 전';
  }catch(_){ }
  return t.text || '';
}

function cashReferenceGroupV45_(rows){
  rows = (rows || []).filter(r => r && r.label);
  if(!rows.length) return '';
  const body = rows.map(r => {
    const neg = Number(r.value || 0) < 0 ? ' neg' : '';
    return `<div class="cost-detail-row"><div><div class="cost-detail-label">${escapeHtml(r.label)}</div></div><div class="cost-detail-value${neg}">${escapeHtml(r.valueText || '0원')}</div></div>`;
  }).join('');
  return `<div class="cost-detail-card"><div class="cost-detail-head"><div class="cost-detail-title">현금 참고 (출금·생활비)</div><div class="cost-detail-sum">계산 제외</div></div>${body}</div>`;
}

function costDetailGroup_(title, totalText, rows){
  rows = normalizeCostDetailRows_(title, rows || []);
  const body = rows.length ? rows.map(costDetailRow_).join('') : '<div class="cost-detail-row"><div><div class="cost-detail-label">표시 항목 없음</div><div class="cost-detail-note">비용 항목 설정에서 확인</div></div><div class="cost-detail-value">-</div></div>';
  const neg = String(totalText || '').startsWith('-') ? ' neg' : '';
  return `<div class="cost-detail-card"><div class="cost-detail-head"><div class="cost-detail-title">${escapeHtml(title)}</div><div class="cost-detail-sum${neg}">${escapeHtml(totalText || '0원')}</div></div>${body}</div>`;
}

function detailRow(item, sheetType){
  const tone = detailToneClass_(item, sheetType);
  if(item && item.type === 'section') return `<div class="detail-section${tone}">${escapeHtml(item.label || '')}</div>`;
  const accent = detailAccentClass_(item, sheetType);
  const neg = item && item.negative ? ' neg' : '';
  return `<div class="detail-row${tone}${accent}"><div><div class="detail-label">${escapeHtml(item.label || '-')}</div><div class="detail-note">${escapeHtml(item.note || '')}</div></div><div class="detail-value${neg}">${escapeHtml(item.value || '-')}</div></div>`;
}

function usedNumericAbs_(value, text){
  let n = usedParseNumber_(value);
  if(isNaN(n)) n = usedParseNumber_(text);
  return isNaN(n) ? 0 : Math.abs(n);
}

function isUsedDataMissing_(d){
  const status = d.usedLinkStatus || {};
  if(status.exists === false || status.dataExists === false) return true;
  return !status.profit && !status.purchase && !status.sales &&
    !d.usedLinkHasSales && !d.usedLinkHasPurchase && !d.usedLinkHasStock &&
    Number(d.usedTotal || 0) === 0 &&
    Number(d.usedCashIncome || 0) === 0 &&
    Number(d.usedMonthlyPurchase || 0) === 0 &&
    Number(d.usedMonthlySales || 0) === 0;
}

function usedMissingBlock_(d, noUsedData){
  if(!noUsedData) return '';
  const recent = d.latestUsedLinkMonth || '';
  const recentLabel = d.latestUsedLinkMonthLabel || recent;
  const recentBtn = recent && recent !== d.month ? `<button class="used-action" onclick="switchMonthAndOpenUsed_('${escapeAttr(recent)}')">${escapeHtml(recentLabel)} 보기</button>` : '';
  const actions = recentBtn ? `<div class="used-empty-actions">${recentBtn}<button class="used-action neutral" onclick="openInputPrep()">중고 입력</button></div>` : `<div class="used-empty-actions"><button class="used-action neutral" onclick="openInputPrep()">중고 입력</button></div>`;
  const recentText = recent && recent !== d.month ? `최근 중고 데이터: ${recentLabel}` : '해당 월 중고 데이터가 아직 없습니다.';
  return `<section class="used-section used-empty"><div class="used-empty-title">${escapeHtml(d.monthLabel || d.month)} 중고 데이터 없음</div><div class="used-empty-text">${escapeHtml(recentText)}</div>${actions}</section>`;
}

function usedReliabilityInfo_(d, noUsedData, longStockLinked){
  const status = d.usedLinkStatus || {};
  if(noUsedData) return { ok:false, text:'확인 필요', level:'warn' };
  const checks = [
    !!(status.profit || status.integratedProfit || Number(d.usedTotal || 0) !== 0),
    !!(status.cashIncome || Number(d.usedCashIncome || 0) !== 0),
    !!(status.purchase || d.usedLinkHasPurchase),
    !!(status.sales || d.usedLinkHasSales),
    !!d.usedLinkHasStock
  ];
  const okCount = checks.filter(Boolean).length;
  if(okCount >= 3) return { ok:true, text:'정상', level:'ok' };
  if(okCount >= 1) return { ok:false, text:'일부 확인', level:'warn' };
  return { ok:false, text:'확인 필요', level:'warn' };
}

function usedConnectionInfo_(d, noUsedData){
  const status = d.usedLinkStatus || {};
  const s = String(status.status || status.statusText || '').trim();
  if(noUsedData) return { ok:false, text:'확인 필요', level:'warn' };
  if(/정상/.test(s) || status.ok || status.complete) return { ok:true, text:'정상', level:'ok' };
  if(/부분|일부/.test(s) || status.coreReady) return { ok:false, text:'일부 확인', level:'warn' };
  if(status.exists || status.dataExists) return { ok:false, text:'확인', level:'warn' };
  return { ok:false, text:'확인 필요', level:'warn' };
}

function usedSyncTimeShort_(value){
  const s = String(value || '').trim();
  if(!s || s === '-') return '';
  const m = s.match(/(\d{1,2})[\/-](\d{1,2}).*?(\d{1,2}:\d{2})/);
  if(m) return `${m[1].padStart(2,'0')}/${m[2].padStart(2,'0')} ${m[3]}`;
  const hm = s.match(/(\d{1,2}:\d{2})/);
  if(hm && s.length > 12) return hm[1];
  return s.replace(/:\d{2}$/, '');
}

function usedStatusClass_(status){
  const s = String(status || '').trim();
  if(/정상/.test(s)) return 'ok';
  if(/부분/.test(s)) return 'partial';
  if(/데이터 없음|없음/.test(s)) return 'none';
  return 'warn';
}

function usedKpi_(label, value, note, money, full){
  const raw = String(value || '').trim();
  const missing = /연동 전|미입력|데이터 없음/.test(raw);
  const neg = raw.startsWith('-') ? ' neg' : '';
  const display = missing ? `<span class="used-badge ${usedBadgeClass_(raw)}">${escapeHtml(raw || '연동 전')}</span>` : escapeHtml(raw || '-');
  const noteHtml = note ? `<div class="used-kpi-note">${escapeHtml(note || '')}</div>` : '';
  return `<article class="used-kpi ${money?'warm':''} ${full?'full':''}"><div class="used-kpi-label">${escapeHtml(label)}</div><div class="used-kpi-value${neg}">${display}</div>${noteHtml}</article>`;
}

function usedFlowRow_(name, valueText, valueAbs, maxValue, color){
  const missing = /연동 전|미입력|데이터 없음/.test(String(valueText||''));
  const n = Math.abs(Number(valueAbs || 0));
  const max = Math.max(Math.abs(Number(maxValue || 0)), 1);
  const rawPct = missing || n <= 0 ? 0 : (n / max) * 100;
  const pct = Math.max(0, Math.min(100, Math.round(rawPct * 10) / 10));
  const neg = String(valueText||'').trim().startsWith('-') ? ' neg' : '';
  const display = missing ? `<span class="used-badge ${usedBadgeClass_(valueText)}">${escapeHtml(valueText || '미입력')}</span>` : escapeHtml(valueText || '-');
  return `<div class="used-flow-row"><div class="used-flow-name">${escapeHtml(name)}</div><div class="used-flow-bar ${color==='accent'?'accent':''}"><span style="width:${pct}%"></span></div><div class="used-flow-value${neg}">${display}</div></div>`;
}

function usedPastCompareCardV0942019_(d, noUsedData, purchaseAbs, salesAbs){
  const currentText = noUsedData ? '데이터 없음' : (d.usedTotalText || '0원');
  const usedDiff = Number(d.usedDiff || 0);
  const prevUsed = Number(d.usedPrevTotal || (Number(d.usedTotal || 0) - usedDiff));
  const diffText = noUsedData ? '데이터 없음' : (d.usedDiffText || usedSignedWonTextV0942019_(usedDiff));
  const diffRateText = noUsedData ? '' : (d.usedDiffRateText || usedSignedRateTextV0942019_(usedDiff, prevUsed));
  const diffDisplay = diffRateText ? diffText + ' (' + diffRateText + ')' : diffText;
  const avgText = noUsedData ? '데이터 없음' : (d.usedPastAverageText || '기준 부족');
  const flowText = noUsedData ? '데이터 없음' : (d.usedPastFlowText || '기준 부족');
  const trade = usedTradeGapTextV0942019_(purchaseAbs, salesAbs, noUsedData);
  const unitCount = Math.abs(Number(d.usedCount || 0));
  const unitProfit = Number(d.usedPhoneProfit || 0);
  const unitText = noUsedData ? '데이터 없음' : (unitCount > 0 ? (unitProfit < 0 ? nowSignedV49_(unitProfit / unitCount) : formatWonClient_(Math.round(unitProfit / unitCount))) : '—');
  const unitNote = unitCount > 0 ? '중고폰수익 ÷ 판매 ' + unitCount + '대' : '판매 0대';
  const basisText = (d.usedPastBasisText ? '기준: ' + d.usedPastBasisText : '과거 표준자료 기준 · 현재 재고 계산에는 미사용') + ' · 대당 = 중고폰수익 ÷ 판매대수';
  return `<section class="used-section used-past-card">
    <div class="used-section-head"><div><div class="used-section-title">과거 기준 대비</div><div class="used-section-sub">전월 · 과거 월평균 · 매입차이</div></div></div>
    <div class="used-past-list">
      <div class="used-past-row"><div class="used-past-label">중고+현금수익</div><div class="used-past-value main">${escapeHtml(currentText)}</div></div>
      <div class="used-past-row"><div class="used-past-label">전월대비</div><div class="used-past-value ${usedCompareToneV0942019_(usedDiff)}">${escapeHtml(diffDisplay)}</div></div>
      <div class="used-past-row"><div class="used-past-label">대당 평균 마진<span class="used-past-hint">${escapeHtml(unitNote)}</span></div><div class="used-past-value">${escapeHtml(unitText)}</div></div>
      <div class="used-past-row"><div class="used-past-label">과거 월평균</div><div class="used-past-value">${escapeHtml(avgText)}</div></div>
      <div class="used-past-row"><div class="used-past-label">현재 흐름</div><div class="used-past-value ${usedFlowToneV0942019_(flowText)}">${escapeHtml(flowText)}</div></div>
      <div class="used-past-divider"></div>
      <div class="used-past-row"><div class="used-past-label">매입 - 판매</div><div class="used-past-value ${trade.tone}">${escapeHtml(trade.text)}</div></div>
    </div>
    <div class="used-past-note">${escapeHtml(basisText)}</div>
  </section>`;
}

function usedHighStockCardV57_(d){
  const hs = highPriceStockV57_();
  if(!hs.count) return '';
  /* 2026-12-05: 전체 펼치기(처음 3대만 보이고 '전체 n대'), 줄을 누르면 중고 앱 그 기기로 — 수정은 중고 앱에서만 */
  const rows = hs.all.map(function(x, i){ return '<a class="used-hs-item' + (i >= 3 ? ' more' : '') + '"' + (i >= 3 ? ' hidden' : '') + ' href="' + escapeAttr(USED_APP_ITEM_URL_V58 + encodeURIComponent(x.id)) + '" target="_blank" rel="noopener"><span class="used-hs-name">' + escapeHtml(x.model) + '</span><span class="used-hs-days">' + x.days + '일</span><span class="used-hs-cost">' + formatWonClient_(x.cost) + '</span></a>'; }).join('') +
    (hs.all.length > 3 ? '<button type="button" class="used-hs-toggle" data-hs-toggle="1">전체 ' + hs.all.length + '대 보기</button>' : '');
  return '<section class="used-section used-high-stock">' +
    '<div class="used-section-head"><div><div class="used-section-title">고가 장기 재고</div><div class="used-section-sub">지금 재고 · ' + Math.round(HS_MIN_COST_V58 / 10000) + '만원 이상 · ' + HS_MIN_DAYS_V58 + '일 이상</div></div><div class="used-hs-count">' + hs.count + '대</div></div>' +
    '<div class="used-hs-sum">원가 합계 <strong>' + formatWonClient_(hs.cost) + '</strong></div>' +
    '<div class="used-hs-list">' + rows + '</div>' +
    '</section>';
}

function profitWonText_(v){
  const n = Math.round(profitNum_(v));
  return n.toLocaleString('ko-KR') + '원';
}

function profitNum_(v){
  if(v === null || v === undefined || v === '') return 0;
  const n = Number(String(v).replace(/,/g,'').replace(/원/g,'').replace(/대/g,'').replace(/[^0-9.-]/g,''));
  return isNaN(n) ? 0 : n;
}

function profitTotalRevenueDiff_(d){
  d = d || {};
  return profitNum_(d.postpaidDiff) + profitNum_(d.usedDiff);
}

function profitTotalExpenseDiff_(d){
  d = d || {};
  return profitNum_(d.fixedExpenseDiff) + profitNum_(d.variableExpenseDiff) + profitNum_(d.specialExpenseDiff);
}

function profitDeltaPhrase_(v){
  const n = Math.round(profitNum_(v));
  if(!n) return '전월과 비슷';
  const amount = profitAbsManwon_(n);
  return '전월보다 ' + amount + (n > 0 ? ' 증가' : ' 감소');
}

function profitDeltaClass_(v){
  const n = profitNum_(v);
  if(n > 0) return 'up';
  if(n < 0) return 'down';
  return 'flat';
}

function profitShareText_(ratio){
  const n = Number(ratio || 0);
  if(!isFinite(n) || n <= 0) return '0.0%';
  return (n * 100).toFixed(1) + '%';
}

function profitAbsManwon_(v){
  const n = Math.abs(Math.round(profitNum_(v)));
  if(!n) return '0원';
  if(n >= 10000) return Math.floor(n / 10000).toLocaleString('ko-KR') + '만원';
  return n.toLocaleString('ko-KR') + '원';
}

function profitRevenueDiffClass_(v){
  const n = profitNum_(v);
  if(!n) return 'muted';
  // 수익 분석 전월대비는 증감 방향과 무관하게 비교용 블루로 통일
  return 'blue';
}

function profitCostRows_(d, type){
  const NOISE_LIMIT = 1000; // 이 금액 미만 증감은 노이즈로 숨김
  const items = (((d || {}).costDetails || {}).items || []).filter(r => r && !r.excludedFromProfit && profitNum_(r.diff) !== 0);
  const dirItems = items.filter(r => type === 'increase' ? profitNum_(r.diff) > 0 : profitNum_(r.diff) < 0);
  const mainItems = dirItems.filter(r => Math.abs(profitNum_(r.diff)) >= NOISE_LIMIT);
  const hiddenCount = dirItems.length - mainItems.length;
  let rows = mainItems
    .sort((a,b) => Math.abs(profitNum_(b.diff)) - Math.abs(profitNum_(a.diff)))
    .slice(0,5)
    .map((r,idx) => ({label:profitCleanLabel_(r.label), value:profitSignedManwon_(r.diff), icon:idx===0?'↻':'▦'}));
  if(rows.length){
    if(hiddenCount > 0) rows = rows.concat([{note:'1,000원 미만 변동 ' + hiddenCount + '건 숨김'}]);
    return rows;
  }
  if(dirItems.length && hiddenCount === dirItems.length){
    return [{note:'1,000원 미만 변동 ' + hiddenCount + '건 숨김'}];
  }
  const fallback = [];
  if(type === 'increase'){
    if(profitNum_(d.variableExpenseDiff) > 0) fallback.push({label:'변동지출', value:profitSignedManwon_(d.variableExpenseDiff), icon:'▥'});
    if(profitNum_(d.fixedExpenseDiff) > 0) fallback.push({label:'고정비용', value:profitSignedManwon_(d.fixedExpenseDiff), icon:'▦'});
    if(profitNum_(d.specialExpenseDiff) > 0) fallback.push({label:'특수비', value:profitSignedManwon_(d.specialExpenseDiff), icon:'!'});
  } else {
    if(profitNum_(d.variableExpenseDiff) < 0) fallback.push({label:'변동지출', value:profitSignedManwon_(d.variableExpenseDiff), icon:'▥'});
    if(profitNum_(d.fixedExpenseDiff) < 0) fallback.push({label:'고정비용', value:profitSignedManwon_(d.fixedExpenseDiff), icon:'▦'});
    if(profitNum_(d.specialExpenseDiff) < 0) fallback.push({label:'특수비', value:profitSignedManwon_(d.specialExpenseDiff), icon:'!'});
  }
  if(fallback.length) return fallback.slice(0,5);
  return type === 'increase' ? [{label:'비용증가항목', value:'없음', icon:'·'}] : [{label:'비용감소항목', value:'없음', icon:'·'}];
}

function profitRecentRows_(d){
  let rows = (d && (d.profitRecentFlow || d.recentFlow)) || [];
  if(!rows.length){
    rows = [{label:'이달', totalProfit:d.totalProfit || 0, totalProfitText:d.totalProfitText || '0원', barPercent:100}];
  }
  const max = Math.max.apply(null, rows.map(r => Math.abs(profitNum_(r.totalProfit))).concat([1]));
  return rows.slice(-3).map(r => {
    const pct = Number(r.barPercent || (max ? Math.round(Math.abs(profitNum_(r.totalProfit))/max*100) : 0));
    return {label:r.label || shortMonthLabelFromKey_(r.month), text:r.totalProfitText || profitWonText_(r.totalProfit), value:profitNum_(r.totalProfit), pct:Math.max(6, Math.min(100, pct || 6))};
  });
}

function profitFinalBullets_(d){
  d = d || {};
  const profit = profitNum_(d.totalProfit);
  const diff = profitNum_(d.profitDiff);
  const revenueDiff = profitNum_(d.postpaidDiff) + profitNum_(d.usedDiff);
  const expenseDiff = profitNum_(d.fixedExpenseDiff) + profitNum_(d.variableExpenseDiff) + profitNum_(d.specialExpenseDiff);
  const postShare = profitNum_(d.postpaidPositiveShare);
  const usedShare = profitNum_(d.usedPositiveShare);
  const inc = profitCostRows_(d,'increase').filter(r => r.value !== '없음').slice(0,2);
  const dec = profitCostRows_(d,'decrease').filter(r => r.value !== '없음').slice(0,2);
  const flowRows = profitRecentRows_(d);
  const allPositiveFlow = flowRows && flowRows.length >= 2 && flowRows.every(r => profitNum_(r.value) >= 0);

  let profitLine = '이달 순이익은 전월 수준.';
  if(profit < 0) profitLine = '이달 순이익은 마이너스.';
  else if(diff > 0) profitLine = '이달 순이익은 전월보다 개선.';
  else if(diff < 0) profitLine = '이달 순이익은 흑자지만 전월보다 감소.';

  let causeLine = '수익·비용 흐름은 안정권.';
  if(profit < 0){
    causeLine = '수익보다 나간 돈이 더 컸음.';
  } else if(revenueDiff > 0 && revenueDiff >= Math.max(expenseDiff, 0)){
    causeLine = '수익 증가가 비용 증가보다 큼.';
  } else if(expenseDiff > 0 && expenseDiff > Math.max(revenueDiff, 0)){
    causeLine = inc.length ? '늘어난 비용: ' + inc.map(r=>r.label).join('·') + ' 확인.' : '늘어난 비용 항목 확인.';
  } else if(revenueDiff < 0 && Math.abs(revenueDiff) > Math.max(expenseDiff, 0)){
    causeLine = '수익 감소 흐름 확인.';
  } else if(!inc.length && dec.length){
    causeLine = '비용 증가는 크지 않음.';
  } else if(usedShare >= 0.6){
    causeLine = '중고수익 비중이 높은 달.';
  }

  let flowLine = '최근 손익 흐름 확인.';
  if(profit < 0) flowLine = '특수비·일회성 지출 확인.';
  else if(diff < 0 && expenseDiff > 0) flowLine = '비용 부담으로 순이익 감소.';
  else if(diff < 0 && revenueDiff < 0) flowLine = '수익 감소 흐름 확인.';
  else if(usedShare >= 0.6) flowLine = '중고수익 흐름 확인.';
  else if(allPositiveFlow) flowLine = '운영 흐름은 안정권.';

  return [profitLine, causeLine, flowLine];
}

function profitIncomeCostCompareLine_(d){
  d = d || {};
  const info = d.monthRangeInfo || {};
  const rangeType = String(info.type || '').toLowerCase();
  if(rangeType === 'blank') return '공백월. 수익·비용 비교는 참고용.';
  if(rangeType === 'transition') return '전환월. 수익·비용 흐름만 확인.';

  const revDiff = profitTotalRevenueDiff_(d);
  const expDiff = profitTotalExpenseDiff_(d);
  const profitDiff = profitNum_(d.profitDiff);
  const revText = profitDirectionText_(revDiff, '총수익 증가', '총수익 감소');
  const expText = profitDirectionText_(expDiff, '총비용 증가', '총비용 감소');

  if(revDiff > 0 && expDiff < 0) return '전월대비 총수익 증가 · 총비용 감소. 좋은 흐름.';
  if(revDiff < 0 && expDiff > 0) return '전월대비 총수익 감소 · 총비용 증가. 재점검 필요.';
  if(revDiff > 0 && expDiff > 0){
    if(revDiff > expDiff && profitDiff >= 0) return '전월대비 총수익 증가 · 총비용도 증가. 수익 증가가 더 큼.';
    return '전월대비 총수익 증가 · 총비용 증가. 지출 원인 확인.';
  }
  if(revDiff < 0 && expDiff < 0){
    if(Math.abs(expDiff) > Math.abs(revDiff) && profitDiff >= 0) return '전월대비 총수익 감소 · 총비용도 감소. 순이익은 방어됨.';
    return '전월대비 총수익 감소 · 총비용 감소. 수익 흐름 확인.';
  }
  if(revDiff > 0) return `전월대비 ${revText} · ${expText}. 순이익 흐름 확인.`;
  if(expDiff > 0) return `전월대비 ${revText} · ${expText}. 비용 원인 확인.`;
  if(profitDiff > 0) return '전월대비 순이익 개선. 수익·비용 흐름 양호.';
  if(profitDiff < 0) return '전월대비 순이익 감소. 수익·비용 원인 확인.';
  return '전월과 비슷한 흐름. 수익·비용 구조 확인.';
}

function profitRevenueInsightLine_(d){
  d = d || {};
  const postTotal = profitNum_(d.postpaidTotal);
  const usedTotal = profitNum_(d.usedTotal);
  const postCount = Math.max(0, Math.round(profitNum_(d.postpaidCount)));
  const usedCount = Math.max(0, Math.round(profitNum_(d.usedCount)));
  if(postTotal + usedTotal <= 0) return '수익 입력 부족. 후불·중고 수익 확인 필요.';
  const postAvg = postCount > 0 ? Math.round(postTotal / postCount) : 0;
  const usedAvg = usedCount > 0 ? Math.round(usedTotal / usedCount) : 0;
  const postAvgText = postAvg ? profitAbsManwon_(postAvg) + '/건' : '확인필요';
  const usedAvgText = usedAvg ? profitAbsManwon_(usedAvg) + '/건' : '확인필요';
  return `후불 평균 ${postAvgText} · 중고 평균 ${usedAvgText}.`;
}

function profitRevenueCountInsightLines_(d){
  d = d || {};
  if(d.countPrevAvailable === false) return ['전월 건수 비교 없음. 후불·중고 판매 건수 확인.'];
  const postCount = Math.max(0, Math.round(profitNum_(d.postpaidCount)));
  const usedCount = Math.max(0, Math.round(profitNum_(d.usedCount)));
  if((d.usedLinkMissing && usedCount === 0) || (postCount === 0 && usedCount === 0)) return ['건수 확인 필요. 후불·중고 판매 건수를 확인.'];
  return [
    profitCountTrendTone_(postCount, d.postpaidCountDiff, '후불'),
    profitCountTrendTone_(usedCount, d.usedCountDiff, '중고')
  ];
}

function profitCostRowsHtml_(rows, type){
  const cls = type === 'increase' ? 'increase' : 'decrease';
  return (rows || []).map(r => {
    if(r && r.note) return `<div class="profit-cost-note">${escapeHtml(r.note)}</div>`;
    return `<div class="profit-cost-row"><span class="profit-cost-dot ${cls}"></span><div class="profit-cost-label">${escapeHtml(r.label)}</div><div class="profit-cost-value ${cls}">${escapeHtml(r.value)}</div></div>`;
  }).join('');
}

function profitInsightLine_(d){
  d = d || {};
  const s = profitCostChangeSummary_(d);
  const profitDiff = profitNum_(d.profitDiff);
  const revenueDiff = profitNum_(d.postpaidDiff) + profitNum_(d.usedDiff);
  const expenseDiff = profitNum_(d.fixedExpenseDiff) + profitNum_(d.variableExpenseDiff) + profitNum_(d.specialExpenseDiff);
  const fixedMove = Math.abs(profitNum_(d.fixedExpenseDiff));
  const totalExpense = Math.max(Math.abs(profitNum_(d.fixedExpense) + profitNum_(d.variableExpense) + profitNum_(d.specialExpense)), 1);
  const smallInc = s.incTotal <= 100000 || s.incTotal <= totalExpense * 0.03;
  const bigInc = s.incTotal >= 500000 || s.incTotal >= totalExpense * 0.12;
  const bigDec = s.decTotal >= 300000 || s.decTotal > s.incTotal * 1.5;
  const fixedText = fixedMove >= 300000 ? '고정비 변동도 같이 확인.' : '고정비는 대체로 안정적.';

  if(!s.incTotal){
    if(s.decTotal) return '비용 증가는 없음. 줄어든 항목이 지출 부담 줄임.';
    return '이달 비용 증가는 크지 않음. 기본 흐름 확인.';
  }
  if(s.incTotal && bigDec && s.decTotal > s.incTotal){
    return '비용 증가는 작음. 감소 항목이 지출 부담 줄임.';
  }
  if(smallInc){
    return '비용 증가는 크지 않음. 지출 흐름은 안정권.';
  }
  if(bigInc && profitDiff < 0 && expenseDiff > Math.max(revenueDiff, 0)){
    return `순이익대비 비용이 큼. 비용증가항목 중 ${escapeHtml(s.topIncLabel || '증가 항목')} 확인필요.`;
  }
  if(expenseDiff > 0 && revenueDiff > expenseDiff && profitDiff > 0){
    return '비용은 늘었지만 수익 증가가 더 큼. 흐름 유지.';
  }
  if(bigInc){
    return `이달 비용 증가는 ${escapeHtml(s.topIncLabel || '증가 항목')} 영향이 큼. ${fixedText}`;
  }
  return '비용 증가는 보통 수준. 늘어난 항목만 확인.';
}

function profitFlowHtml_(rows){
  return (rows || []).map(r => `<div class="profit-flow-item"><div class="profit-flow-month">${escapeHtml(r.label)}</div><div class="profit-flow-value ${r.value < 0 ? 'negative':'positive'}">${escapeHtml(r.text)}</div><div class="profit-flow-bar${r.value < 0 ? ' negative':''}"><span style="height:${Math.max(5, r.pct)}%"></span></div>${r.value < 0 ? '<div class="profit-flow-flag">적자</div>' : ''}</div>`).join('');
}

function profitTrendText_(rows){
  if(!rows || rows.length < 2) return '최근 손익 흐름은 참고값 기준.';
  const last = rows[rows.length-1], prev = rows[rows.length-2];
  const lastValue = profitNum_(last.value);
  const prevValue = profitNum_(prev.value);
  const diff = lastValue - prevValue;
  if(diff >= 0) return `${last.label}은 전월 대비 개선.`;

  const dropAbs = Math.abs(diff);
  const dropRate = prevValue ? (dropAbs / Math.max(Math.abs(prevValue), 1)) : 1;
  if(lastValue < 0 || dropRate >= 0.30 || dropAbs >= 1000000){
    return `${last.label}은 전월 대비 크게 감소. 특수월 여부 확인.`;
  }
  return `${last.label}은 전월 대비 소폭 감소.`;
}

function profitFinalHeadline_(d){
  d = d || {};
  const info = d.monthRangeInfo || {};
  const rangeType = String(info.type || '').toLowerCase();
  const profit = profitNum_(d.totalProfit);
  const diff = profitNum_(d.profitDiff);
  const revenueDiff = profitNum_(d.postpaidDiff) + profitNum_(d.usedDiff);
  const expenseDiff = profitNum_(d.fixedExpenseDiff) + profitNum_(d.variableExpenseDiff) + profitNum_(d.specialExpenseDiff);
  const usedShare = profitNum_(d.usedPositiveShare);
  const inc = profitCostRows_(d,'increase').filter(r => r.value !== '없음');

  // v09.4.19.1: 최고 상태 최종멘트는 앱 문구형 장사 판단 톤으로 표시한다.
  if(rangeType === 'blank') return '이달은 데이터부터 확인하면 됨.';
  if(rangeType === 'transition') return '이달은 전환월. 흐름만 보면 됨.';
  if(profit < 0) return '이달은 통장 방어가 먼저임.';
  if(diff < 0) return '이달은 순이익 감소. 감소 원인 재점검.';
  if(expenseDiff > 1000000 && expenseDiff > Math.max(revenueDiff, 0)) return '이달은 비용 부담 큼. 비용증가항목 확인.';
  if(usedShare >= 0.6) return '이달은 중고가 일 좀 했음. 흐름 이어가면 됨.';
  if(diff > 0 && revenueDiff >= Math.max(expenseDiff, 0)) return '이달은 수익 흐름 좋음. 크게 손댈 것 없음.';
  if(inc.length && expenseDiff > 300000) return '벌긴 벌었는데 비용도 같이 달림. 비용만 한번 보면 됨.';
  return '이달은 안정권. 욕심만 안 내면 됨.';
}

function usedParseNumber_(value){
  const raw = String(value ?? '').replace(/,/g,'').replace(/원/g,'').replace(/대/g,'').replace(/[^0-9.-]/g,'').trim();
  if(raw === '' || raw === '-') return NaN;
  const n = Number(raw);
  return isNaN(n) ? NaN : n;
}

function formatWonClient_(n){ return (Math.round(Number(n) || 0)).toLocaleString('ko-KR') + '원'; }

function solidKpiIcon_(detailKey){
  const icons = {
    postpaid: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.2c0-1.1 2.2-2 4.9-2s4.9.9 4.9 2-2.2 2-4.9 2-4.9-.9-4.9-2Zm0 2.15c.9.8 2.65 1.35 4.9 1.35s4-.55 4.9-1.35v1.55c0 1.1-2.2 2-4.9 2S5 17 5 15.9v-1.55Zm0 3.65c.9.8 2.65 1.35 4.9 1.35s4-.55 4.9-1.35v.55c0 1.1-2.2 2-4.9 2S5 19.65 5 18.55V18Zm9-13.8 5.7 5.7a2.2 2.2 0 0 1 0 3.1l-3 3c-.15-.2-.32-.38-.52-.55v-3.25c0-2.05-2.75-3.5-6.28-3.5-.43 0-.85.02-1.25.06L12.9 4.5a.8.8 0 0 1 1.1-.3Zm2.35 3.1a1.25 1.25 0 1 0 0-2.5 1.25 1.25 0 0 0 0 2.5Z" fill="currentColor"></path></svg>',
    used: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.7 3h6.6A2.7 2.7 0 0 1 16 5.7v7.7a2.7 2.7 0 0 1-2.7 2.7H6.7A2.7 2.7 0 0 1 4 13.4V5.7A2.7 2.7 0 0 1 6.7 3Zm1.1 2.25a.65.65 0 0 0-.65.65v7.25c0 .36.29.65.65.65h4.4c.36 0 .65-.29.65-.65V5.9a.65.65 0 0 0-.65-.65H7.8Zm8.15 9.05c0-.85 1.55-1.55 3.45-1.55s3.45.7 3.45 1.55-1.55 1.55-3.45 1.55-3.45-.7-3.45-1.55Zm0 1.8c.66.58 1.9.95 3.45.95s2.79-.37 3.45-.95v1.25c0 .85-1.55 1.55-3.45 1.55s-3.45-.7-3.45-1.55V16.1Zm0 2.95c.66.58 1.9.95 3.45.95s2.79-.37 3.45-.95v.25c0 .85-1.55 1.55-3.45 1.55s-3.45-.7-3.45-1.55v-.25Z" fill="currentColor"></path></svg>',
    fixed: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.2 2.8h11.6A1.2 1.2 0 0 1 19 4v15.9a.9.9 0 0 1-1.33.8L15.5 19.6l-2.18 1.1a.72.72 0 0 1-.64 0l-2.18-1.1-2.17 1.1a.9.9 0 0 1-1.33-.8V4a1.2 1.2 0 0 1 1.2-1.2Zm2.1 4.1v1.7h7.4V6.9H8.3Zm0 4v1.7h7.4v-1.7H8.3Zm0 4v1.7h5.4v-1.7H8.3Z" fill="currentColor"></path></svg>',
    variable: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.2 5h15.6A2.2 2.2 0 0 1 22 7.2v9.6a2.2 2.2 0 0 1-2.2 2.2H4.2A2.2 2.2 0 0 1 2 16.8V7.2A2.2 2.2 0 0 1 4.2 5Zm0 2.3v2.25H22V7.3H4.2Zm2.1 6.05A1.1 1.1 0 0 0 5.2 14.4v.1a1.1 1.1 0 0 0 1.1 1.1h3a1.1 1.1 0 0 0 1.1-1.1v-.1a1.1 1.1 0 0 0-1.1-1.1h-3Zm7 0A1.1 1.1 0 0 0 12.2 14.4v.1a1.1 1.1 0 0 0 1.1 1.1h4.4a1.1 1.1 0 0 0 1.1-1.1v-.1a1.1 1.1 0 0 0-1.1-1.1h-4.4Z" fill="currentColor"></path></svg>'
  };
  return icons[detailKey] || '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Z" fill="currentColor"></path></svg>';
}

function escapeAttr(v){ return escapeHtml(v).replace(/`/g,'&#96;'); }

function checkPlainText_(raw){
  return String(raw || '').replace(/\*\*/g, '').replace(/<[^>]*>/g, '').replace(/^•\s*/,'').replace(/\s+/g, ' ').trim();
}

function shouldBreakCheckLine_(raw){
  const plain = checkPlainText_(raw);
  if(isSingleLineCheckLine_(plain)) return false;
  if(plain.length < 64) return false;
  return /[.。]/.test(plain);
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

function nowManV49_(n){ const v = Math.round((Number(n) || 0) / 10000); return '약 ' + v.toLocaleString('ko-KR') + '만원'; }

function normalizeCostDetailRows_(title, rows){
  rows = rows || [];
  // v09.3.1: 고정비용 상세에서 0원 이자/이자비용이 반복처럼 보이는 문제만 표시단에서 정리한다.
  // 계산/저장/비용항목설정 값은 건드리지 않는다.
  if(String(title || '') === '고정비용'){
    return rows.filter(r => {
      const label = String((r && r.label) || '').trim();
      const value = Math.abs(Number((r && r.value) || 0));
      if(/^(이자|이자비용)$/.test(label) && value === 0) return false;
      return true;
    });
  }
  return rows;
}

function costDetailRow_(r){
  const neg = Number(r.value || 0) < 0 ? ' neg' : '';
  const note = r.diffText ? '전월대비 ' + r.diffText : '';
  const noteHtml = note ? `<div class="cost-detail-note">${escapeHtml(note)}</div>` : '';
  return `<div class="cost-detail-row"><div><div class="cost-detail-label">${escapeHtml(r.label || '-')}</div>${noteHtml}</div><div class="cost-detail-value${neg}">${escapeHtml(r.valueText || '0원')}</div></div>`;
}

function detailToneClass_(item, sheetType){
  if(!item || sheetType !== 'core') return '';
  if(item.type === 'section') return ' neutral';
  const label = String(item.label || '');
  const note = String(item.note || '');
  const key = label + ' ' + note;
  if(/현금흐름|사용률|참고|미수금/.test(key)) return ' neutral';
  if(/후불수익|중고수익|판매금액|판매 합계|판매/.test(key)) return ' income';
  if(/고정비|변동지출|비용|지출|매입|출금|생활비/.test(key)) return ' expense';
  return ' neutral';
}

function detailAccentClass_(item, sheetType){
  if(!item || sheetType !== 'core') return '';
  const label = String(item.label || '');
  if(/이달판매|당월판매금액|판매금액|판매 합계/.test(label)) return ' title-accent-income';
  if(/이달매입|당월매입금액|매입금액/.test(label)) return ' title-accent-expense';
  return '';
}

function switchMonthAndOpenUsed_(month){
  if(!month) return;
  const sel = document.getElementById('monthSelect');
  if(sel) sel.value = month;
  persistSelectedMonth_(month);
  const usedBtn = Array.from(document.querySelectorAll('.nav')).find(btn => (btn.textContent || '').includes('중고'));
  if(usedBtn) setActiveNav(usedBtn);
  loadDashboard(month);
}

function openInputPrep(btn){
  setSheetHelp_('');
  setInputSheetMode_(true);
  setActiveNav(btn);
  const month = document.getElementById('monthSelect')?.value || (currentData && currentData.month) || '';
  inputFormOpenedMonth = month;
  perfV37.inputOpenAt = perfNowV37_();
  document.getElementById('sheetTitle').textContent = '입력/수정';
  document.getElementById('moreSheet').classList.add('open');
  syncInputKeyboardViewport_();

  const cached = getInputCacheEntry_(month);
  if(cached){
    currentInputForm = cached.data;
    currentInputGroup = (cached.data.groups && cached.data.groups[0] && cached.data.groups[0].name) || '후불';
    setInputReadyState_(false, 'checking');
    renderInputForm();
    if(!inputFormLoading[month]) fetchInputFormAndRender_(month, { preserveGroup:true, fromCache:true });
    return;
  }

  currentInputForm = null;
  currentInputGroup = '후불';
  setInputReadyState_(false, 'checking');
  document.getElementById('sheetBody').innerHTML = inputFormLoading[month]
    ? '<div class="input-empty">최신 입력값 확인중</div>'
    : '<div class="input-empty">입력창 여는 중 · 최신값 확인중</div>';

  if(inputFormLoading[month]) return;
  fetchInputFormAndRender_(month, { preserveGroup:false });
}

function usedBadgeClass_(text){
  const s = String(text || '').trim();
  if(/데이터 없음/.test(s)) return 'none';
  if(/미입력|연동 전|기록 없음/.test(s)) return 'missing';
  if(/정상/.test(s)) return 'ok';
  return '';
}

function usedSignedWonTextV0942019_(value){
  const n = Math.round(Number(value || 0));
  if(!n) return '+0원';
  return (n > 0 ? '+' : '-') + Math.abs(n).toLocaleString('ko-KR') + '원';
}

function usedSignedRateTextV0942019_(diff, base){
  const b = Math.abs(Number(base || 0));
  if(!b) return '';
  const rate = Math.round((Number(diff || 0) / b * 100) * 10) / 10;
  return (rate > 0 ? '+' : '') + rate.toFixed(1) + '%';
}

function usedTradeGapTextV0942019_(purchaseAbs, salesAbs, noUsedData){
  if(noUsedData) return { text:'데이터 없음', tone:'muted' };
  const diff = Math.round(Number(purchaseAbs || 0) - Number(salesAbs || 0));
  if(diff > 0) return { text: Math.abs(diff).toLocaleString('ko-KR') + '원 매입 초과', tone:'warn' };
  if(diff < 0) return { text: Math.abs(diff).toLocaleString('ko-KR') + '원 판매 초과', tone:'pos' };
  return { text:'매입·판매 균형', tone:'muted' };
}

function usedCompareToneV0942019_(value){
  const n = Number(value || 0);
  if(n > 0) return 'pos';
  if(n < 0) return 'neg';
  return 'muted';
}

function usedFlowToneV0942019_(text){
  const s = String(text || '');
  if(/좋음|양호/.test(s)) return 'pos';
  if(/낮음|약함|부족/.test(s)) return 'warn';
  if(/기준/.test(s)) return 'muted';
  return 'muted';
}

function profitCleanLabel_(label){
  const s = String(label || '').trim();
  const map = {'케이스액세서리':'액세서리','케이스/액세서리':'액세서리','케이스,액세서리':'액세서리','케이스, 액세서리':'액세서리','중고수익':'중고','후불수익':'후불'};
  return map[s] || s || '항목';
}

function profitSignedManwon_(v){
  const n = Math.round(profitNum_(v));
  if(!n) return '0원';
  const sign = n > 0 ? '+' : '-';
  const abs = Math.abs(n);
  if(abs >= 10000) return sign + Math.floor(abs / 10000).toLocaleString('ko-KR') + '만원';
  return sign + abs.toLocaleString('ko-KR') + '원';
}

function shortMonthLabelFromKey_(m){
  const s = String(m || '');
  const mm = s.match(/-(\d{1,2})$/);
  return mm ? Number(mm[1]) + '월' : s;
}

function profitDirectionText_(v, posWord, negWord){
  const n = profitNum_(v);
  if(n > 0) return posWord;
  if(n < 0) return negWord;
  return '전월 수준';
}

function profitCountTrendTone_(count, diff, label){
  const c = Math.max(0, Math.round(profitNum_(count)));
  const d = Math.round(profitNum_(diff));
  const abs = Math.abs(d);
  const rate = c > 0 ? abs / Math.max(c - d, 1) : 0;
  const base = `${label} ${c}건, 전월대비 ${profitCountDiffText_(d)}.`;
  if(d > 0) return `${base} ${label} 흐름 양호.`;
  if(d === 0) return `${base} 전월 수준 유지.`;
  if(abs >= 11 || rate >= 0.20) return `${base} ${label === '중고' ? '중고 판매 흐름' : '후불 흐름'} 재점검.`;
  return `${base} ${label === '중고' ? '중고 흐름' : '후불 흐름'} 확인.`;
}

function profitCostChangeSummary_(d){
  d = d || {};
  const items = (((d || {}).costDetails || {}).items || []).filter(r => r && !r.excludedFromProfit && profitNum_(r.diff) !== 0);
  let incTotal = 0;
  let decTotal = 0;
  let topInc = null;
  if(items.length){
    items.forEach(r => {
      const diff = profitNum_(r.diff);
      if(diff > 0){
        incTotal += diff;
        if(!topInc || diff > profitNum_(topInc.diff)) topInc = r;
      } else if(diff < 0){
        decTotal += Math.abs(diff);
      }
    });
  } else {
    [d.fixedExpenseDiff, d.variableExpenseDiff, d.specialExpenseDiff].forEach(v => {
      const diff = profitNum_(v);
      if(diff > 0) incTotal += diff;
      else if(diff < 0) decTotal += Math.abs(diff);
    });
    const candidates = [
      {label:'고정비용', diff:profitNum_(d.fixedExpenseDiff)},
      {label:'변동지출', diff:profitNum_(d.variableExpenseDiff)},
      {label:'특수비', diff:profitNum_(d.specialExpenseDiff)}
    ].filter(r => r.diff > 0).sort((a,b) => b.diff - a.diff);
    topInc = candidates[0] || null;
  }
  return {incTotal, decTotal, topIncLabel:topInc ? profitCleanLabel_(topInc.label) : ''};
}

function persistSelectedMonth_(month){
  if(!month) return;
  try { localStorage.setItem(LAST_SELECTED_MONTH_KEY, month); } catch(e) {}
}

function perfNowV37_(){ try{ return Math.round(performance.now()); }catch(_){ return 0; } }

function syncInputKeyboardViewport_(){
  const vv = window.visualViewport;
  const h = vv ? vv.height : window.innerHeight;
  const top = vv ? vv.offsetTop : 0;
  const layoutH = window.innerHeight || h;
  const keyboard = vv ? Math.max(0, layoutH - h - top) : 0;
  const safeKeyboard = keyboard > 80 ? Math.min(360, Math.floor(keyboard)) : 0;
  document.documentElement.style.setProperty('--input-vvh', Math.max(320, Math.floor(h)) + 'px');
  document.documentElement.style.setProperty('--input-keyboard-space', safeKeyboard + 'px');
  document.body.classList.toggle('input-keyboard-open', safeKeyboard > 0 && isInputSheetOpen_());
}

function getInputCacheEntry_(month){
  const entry = inputFormCache[month];
  if(entry && entry.data && isInputFormCacheFresh_(entry.ts)) return Object.assign({source:'memory'}, entry);
  if(entry) delete inputFormCache[month];
  const local = readLocalInputCache_(month);
  if(local){
    inputFormCache[month] = { data: local.data, ts: local.ts };
    return local;
  }
  return null;
}

function setInputReadyState_(ready, mode){
  inputFormReadyToSave = !!ready;
  inputFormCacheDisplayMode = mode || (ready ? 'ready' : 'checking');
  applyInputReadyState_();
}

function renderInputForm(){
  if(!currentInputForm){ return; }
  const closeStatus = currentInputForm.monthCloseStatus || {};
  if(closeStatus.closed){
    document.getElementById('sheetTitle').textContent = '입력/수정 · ' + (currentInputForm.monthLabel || closeStatus.monthLabel || '');
    document.getElementById('sheetBody').innerHTML = `
      <div class="input-form">
        <div class="input-empty" style="text-align:left;line-height:1.7">
          <b>${escapeHtml(closeStatus.monthLabel || currentInputForm.monthLabel || '')} 마감 완료</b><br>
          입력 수정이 차단됩니다.<br>
          관리 메뉴에서 마감 해제 후 수정하세요.
        </div>
        <div class="savebar"><button class="save-btn" type="button" disabled style="opacity:.45">마감월 저장 차단</button></div>
      </div>`;
    return;
  }
  const groups = normalizeInputGroups_(currentInputForm.groups || []);
  const active = groups.find(g => g.name === currentInputGroup) || groups[0] || {name:'후불',items:[]};
  currentInputGroup = active.name;
  const tabs = groups.map(g => `<button type="button" class="input-tab ${g.name===active.name?'active':''}" onclick="switchInputGroup('${escapeAttr(g.name)}')">${escapeHtml(g.name)}</button>`).join('');
  const manualCount = (active.items || []).filter(i => i.editable).length;
  const prefilledCount = (active.items || []).filter(i => i && i.prefilled).length;
  const prefillLine = prefilledCount ? `<div class="input-prefill-line">전월 고정비 ${prefilledCount}개 자동입력 · 확인 후 저장</div>` : '';
  const hasManual = manualCount > 0;
  let autoDividerAdded = false;
  const items = (active.items || []).map(item => {
    if(!item.editable && hasManual && !autoDividerAdded){
      autoDividerAdded = true;
      return '<div class="input-auto-divider">자동값</div>' + formRow(item);
    }
    return formRow(item);
  }).join('') || '<div class="input-empty">표시할 항목이 없습니다</div>';
  document.getElementById('sheetTitle').textContent = '입력/수정 · ' + currentInputForm.monthLabel;
  document.getElementById('sheetBody').innerHTML = `
    <div class="input-form">
      <div class="input-tabs">${tabs}</div>
      <div class="input-summary"><div class="input-summary-top"><div class="input-summary-main"><b>${escapeHtml(active.name)}</b><span>수동 ${manualCount}개</span></div><button type="button" class="refresh-btn" onclick="refreshInputForm(true)">최신값 다시 불러오기</button></div>${prefillLine}</div>
      <div class="form-list">${items}</div>
      <div class="savebar"><button class="save-btn${inputFormReadyToSave ? '' : ' waiting'}" type="button" onclick="saveInputForm()" ${inputFormReadyToSave ? '' : 'disabled'}>${inputFormReadyToSave ? '저장' : '최신 확인중'}</button><div class="save-status show" id="inputSaveStatus">${escapeHtml(inputReadyStatusText_())}</div></div>
    </div>`;
  setInputSheetMode_(true);
  applyInputReadyState_();
  setTimeout(syncInputKeyboardViewport_, 60);
}

function fetchInputFormAndRender_(month, options){
  options = options || {};
  const token = inputFormToken[month] || 0;
  inputFormLoading[month] = true;
  google.script.run.withSuccessHandler(res => {
    inputFormLoading[month] = false;
    if((inputFormToken[month] || 0) !== token) return;
    if(!res || res.status !== 'success'){
      if(currentInputForm && inputFormOpenedMonth === month){
        setInputReadyState_(false, 'failed');
        toast(res && res.message ? res.message : '최신값 확인 실패');
        return;
      }
      document.getElementById('sheetBody').innerHTML = `<div class="input-empty">${escapeHtml(res && res.message ? res.message : '입력 화면 조회 실패')}</div>`;
      return;
    }
    setInputCache_(month, res.data);
    if(perfV37.inputOpenAt && PERF_REPORT_ENABLED_V37 && perfV37.inputSent < 3){
      perfV37.inputSent++;
      const inputMarksV37 = [{n:'input_open', t:perfV37.inputOpenAt}, {n:'input_ready', t:perfNowV37_(), x:{m:month, cached: options.fromCache ? 1 : 0}}];
      setTimeout(() => perfSendV37_('input_open', inputMarksV37, month), 0);
      perfV37.inputOpenAt = 0;
    }
    const prevGroup = currentInputGroup;
    currentInputForm = res.data;
    const groups = normalizeInputGroups_(res.data.groups || []);
    currentInputGroup = options.preserveGroup && groups.some(g => g.name === prevGroup)
      ? prevGroup
      : ((groups[0] && groups[0].name) || '후불');
    setInputReadyState_(true, 'ready');
    renderInputForm();
  }).withFailureHandler(err => {
    inputFormLoading[month] = false;
    if(currentInputForm && inputFormOpenedMonth === month){
      setInputReadyState_(false, 'failed');
      toast(err && err.message ? err.message : '최신값 확인 실패');
      return;
    }
    document.getElementById('sheetBody').innerHTML = `<div class="input-empty">${escapeHtml(err && err.message ? err.message : err)}</div>`;
  }).appGetInputForm(month, currentData ? JSON.stringify(currentData) : null);
}

function profitCountDiffText_(v){
  const n = Math.round(profitNum_(v));
  if(!n) return '0건';
  return (n > 0 ? '+' : '') + n + '건';
}

function isInputSheetOpen_(){
  const sheet = document.getElementById('moreSheet');
  const panel = sheetPanel_();
  return !!(sheet && panel && sheet.classList.contains('open') && panel.classList.contains('input-sheet'));
}

function isInputFormCacheFresh_(ts){ return !!ts && (Date.now() - Number(ts)) <= INPUT_FORM_CLIENT_TTL_MS; }

function readLocalInputCache_(month){
  if(!month) return null;
  try {
    const raw = localStorage.getItem(inputFormCacheKey_(month));
    if(!raw) return null;
    const parsed = JSON.parse(raw);
    if(!parsed || !parsed.data || !isInputFormCacheFresh_(parsed.ts || parsed.savedAt)){
      localStorage.removeItem(inputFormCacheKey_(month));
      return null;
    }
    return { data: parsed.data, ts: Number(parsed.ts || parsed.savedAt), source: 'local' };
  } catch(e) { return null; }
}

function applyInputReadyState_(){
  const btn = document.querySelector('.save-btn');
  if(btn && !isInputSaving){
    btn.disabled = !inputFormReadyToSave;
    btn.textContent = inputFormReadyToSave ? '저장' : '최신 확인중';
    btn.classList.toggle('waiting', !inputFormReadyToSave);
  }
  document.querySelectorAll('.input-field').forEach(el => { el.disabled = !inputFormReadyToSave || isInputSaving; });
  const status = document.getElementById('inputSaveStatus');
  if(status){
    status.textContent = isInputSaving ? (status.textContent || '저장 중입니다. 잠시만 기다려 주세요.') : inputReadyStatusText_();
    status.classList.add('show');
  }
}

function normalizeInputGroups_(groups){
  const order = ['후불','중고','현금'];
  return (groups || [])
    .filter(g => g && g.name !== '현황')
    .map(g => {
      let items = (g.items || [])
        .filter(item => !shouldHideInputItem_(item))
        .map(item => normalizeInputItemLabel_(Object.assign({}, item)));

      items = dedupeInputItems_(items, g.name);
      if(g.name === '중고') items = expandUsedProfitAdjustItems_(items);
      items = items.slice().sort((a,b) => sortInputItems_(a, b, g.name));

      return Object.assign({}, g, {
        items,
        manualCount: items.filter(i => i.editable).length,
        readonlyCount: items.filter(i => !i.editable).length
      });
    })
    .filter(g => g.items.length || order.includes(g.name))
    .sort((a,b) => {
      const ia = order.indexOf(a.name), ib = order.indexOf(b.name);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
}

function switchInputGroup(name){ currentInputGroup = name; renderInputForm(); }

function formRow(item){
  const modeCls = item.editable ? 'manual' : '';
  const badge = `<span class="mode-badge ${modeCls}">${escapeHtml(item.mode || (item.editable?'수동':'자동'))}</span>`;
  const prefillBadge = item && item.prefilled ? `<span class="mode-badge prefill">전월값</span>` : '';
  const head = `<div class="form-head"><div class="form-name">${escapeHtml(item.label)}</div><div class="mode-badges">${badge}${prefillBadge}</div></div>`;
  if(item.editable){
    const memo = isMemoField(item.sourceField, item.label);
    const isCost = isCostField_(item.label, item.sourceField, item.group);
    const isAdjust = !!item.adjustKind;
    const value = memo ? (item.value ?? '') : formatEditableNumber_(isCost ? Math.abs(parseInputNumber_(item.value)) : item.value);
    const inputmode = memo ? 'text' : 'decimal';
    const placeholder = getInputPlaceholder_(item, isCost, memo);
    const baseOriginal = item.originalValue !== undefined ? item.originalValue : item.value;
    const originalForInput = isAdjust ? (item.value ?? '') : (baseOriginal ?? '');
    const disabledAttr = inputFormReadyToSave ? '' : ' disabled';
    const prefilledClass = item && item.prefilled ? ' prefilled' : '';
    return `<div class="form-row${prefilledClass}"><div class="form-label">${head}</div><input class="form-input input-field" data-source-sheet="${escapeAttr(item.sourceSheet)}" data-source-field="${escapeAttr(item.sourceField)}" data-label="${escapeAttr(item.label)}" data-original-label="${escapeAttr(item.originalLabel || item.label)}" data-group="${escapeAttr(item.group)}" data-cost="${isCost ? 'Y' : 'N'}" data-adjust-kind="${escapeAttr(item.adjustKind || '')}" data-adjust-key="${escapeAttr(item.adjustKey || '')}" data-original="${escapeAttr(originalForInput)}" data-prefilled="${item && item.prefilled ? 'Y' : 'N'}" data-prefill-source-month="${escapeAttr(item && item.prefillSourceMonth || '')}" value="${escapeAttr(value)}" placeholder="${escapeAttr(placeholder)}" inputmode="${inputmode}" oninput="handleInputTyping(this)" onblur="handleInputBlur(this)"${disabledAttr} /></div>`;
  }
  return `<div class="form-row readonly"><div class="form-label">${head}</div><div class="form-value">${escapeHtml(item.valueText || '-')}</div></div>`;
}

function refreshInputForm(force){
  const month = (currentInputForm && currentInputForm.month) || inputFormOpenedMonth || document.getElementById('monthSelect')?.value || (currentData && currentData.month) || '';
  if(!month){ toast('불러올 월이 없습니다'); return; }
  if(isInputSaving){ toast('저장 중에는 다시 불러올 수 없습니다'); return; }
  const fields = Array.from(document.querySelectorAll('.input-field'));
  const changes = buildInputChangePreview_(fields);
  const doRefresh = () => {
    invalidateInputCache_(month);
    currentInputForm = null;
    currentInputGroup = '후불';
    setInputReadyState_(false, 'checking');
    document.getElementById('sheetTitle').textContent = '입력/수정';
    document.getElementById('sheetBody').innerHTML = '<div class="input-empty">최신값 다시 불러오는 중</div>';
    fetchInputFormAndRender_(month, { preserveGroup:false });
  };
  if(force && changes.length){
    showAppConfirm({
      title:'최신값 다시 불러오기',
      sub:'저장하지 않은 변경값이 있습니다.',
      body:`<div class="confirm-note">최신값을 다시 불러오면 입력 중인 값이 사라집니다.<br>그래도 다시 불러올까요?</div>`,
      okText:'다시 불러오기',
      cancelText:'취소',
      onOk:doRefresh
    });
    return;
  }
  doRefresh();
}

function saveInputForm(){
  if(!currentInputForm || isInputSaving){ return; }
  if(!inputFormReadyToSave){ toast('최신값 확인 후 저장 가능합니다'); return; }
  const fields = Array.from(document.querySelectorAll('.input-field'));
  const monthLabel = currentInputForm.monthLabel || currentInputForm.month;
  const changes = buildInputChangePreview_(fields);
  if(!changes.length){ toast('변경된 입력값이 없습니다'); return; }
  const rowsHtml = changes.slice(0, 8).map(c => `
    <div class="confirm-row"><div class="confirm-label">${escapeHtml(c.label)}</div><div class="confirm-value">${escapeHtml(c.preview)}</div></div>
  `).join('') + (changes.length > 8 ? `<div class="confirm-more">외 ${changes.length - 8}개 변경</div>` : '');
  showAppConfirm({
    title:'저장 확인 · ' + monthLabel,
    sub:'변경 항목 확인',
    body:`<div class="confirm-list">${rowsHtml}</div>`,
    okText:'저장',
    cancelText:'취소',
    onOk:() => performSaveInput_(changes.map(c => c.el))
  });
}

function inputReadyStatusText_(){
  if(inputFormReadyToSave) return '최신 입력값 확인완료 · 저장 가능';
  if(inputFormCacheDisplayMode === 'failed') return '최신 확인 실패 · 다시 불러오기 필요';
  return '최근 입력값 표시중 · 최신 확인중';
}

function setInputCache_(month, data){
  if(!month || !data) return;
  const ts = Date.now();
  inputFormCache[month] = { data, ts };
  writeLocalInputCache_(month, data, ts);
}

function perfSendV37_(reason, marks, month){
  try{
    google.script.run.withSuccessHandler(() => {}).withFailureHandler(() => {})
      .appReportPerfV37(JSON.stringify({ reason: reason, month: month || '', marks: marks }));
  }catch(_){ }
}

function sheetPanel_(){ return document.querySelector('#moreSheet .sheet-panel'); }

function inputFormCacheKey_(month){ return INPUT_FORM_LOCAL_CACHE_PREFIX + String(month || ''); }

function shouldHideInputItem_(item){
  const s = `${item && item.label || ''} ${item && item.sourceField || ''} ${item && item.sourceSheet || ''}`;
  return /증감|입력합계/.test(s);
}

function normalizeInputItemLabel_(item){
  const label = String(item && item.label || '');
  if(/케이스\s*\/?\s*액세서리|케이스액세서리|악세사리/.test(label)){
    item.label = '케이스/액세서리';
  }
  return item;
}

function dedupeInputItems_(items, groupName){
  const seen = new Set();
  return (items || []).filter(item => {
    const labelKey = String(item && item.label || '').replace(/\s+/g,'').trim();
    const fieldKey = String(item && item.sourceField || '').replace(/\s+/g,'').trim();
    const sheetKey = String(item && item.sourceSheet || '').replace(/\s+/g,'').trim();
    let key;
    if(groupName === '중고'){
      // 중고 입력 탭은 화면 표시명 기준으로 중복 제거한다.
      // 비용항목설정에서 같은 항목이 다른 원본키로 중복되어도 한 번만 보여준다.
      key = labelKey || fieldKey || sheetKey;
    } else {
      key = `${item && item.group || groupName || ''}|${sheetKey}|${fieldKey}|${labelKey}`;
    }
    if(seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function expandUsedProfitAdjustItems_(items){
  const out = [];
  (items || []).forEach(item => {
    const s = `${item && item.label || ''} ${item && item.sourceField || ''}`;
    if(item && item.editable && /순이익조정/.test(s)){
      const raw = parseInputNumber_(item.value);
      const base = Object.assign({}, item, { originalLabel:'순이익조정', mode:'수동' });
      out.push(Object.assign({}, base, {
        label:'순이익 추가등록',
        value: raw > 0 ? raw : '',
        adjustKind:'plus',
        adjustKey:`${item.group || '중고'}|${item.sourceSheet || ''}|${item.sourceField || ''}`
      }));
      out.push(Object.assign({}, base, {
        label:'순이익 삭제등록',
        value: raw < 0 ? Math.abs(raw) : '',
        adjustKind:'minus',
        adjustKey:`${item.group || '중고'}|${item.sourceSheet || ''}|${item.sourceField || ''}`
      }));
    } else {
      out.push(item);
    }
  });
  return out;
}

function sortInputItems_(a, b, groupName){
  const ae = a && a.editable ? 0 : 1;
  const be = b && b.editable ? 0 : 1;
  if(ae !== be) return ae - be;

  if(groupName === '중고' && ae === 0){
    const pa = getUsedManualInputPriority_(a);
    const pb = getUsedManualInputPriority_(b);
    if(pa !== pb) return pa - pb;
  }
  return Number(a.order || 0) - Number(b.order || 0);
}

function isMemoField(field, label){ return String(field||'').includes('메모') || String(label||'').includes('메모'); }

function isCostField_(label, field, group){
  const s = `${label||''} ${field||''} ${group||''}`;
  const costWords = ['월세','관리비','세무사','세콤','세금','자동이체','이자','가개통','환수','식대','케이스','액세서리','매장용품','이자비용','기타비용','미수금'];
  return costWords.some(w => s.includes(w));
}

function formatEditableNumber_(v){
  if(v === null || v === undefined || String(v).trim() === '') return '';
  const raw = String(v).replace(/,/g,'').replace(/원/g,'').trim();
  if(raw === '-' || raw === '') return raw;
  const n = Number(raw);
  if(isNaN(n)) return String(v);
  return Math.round(n).toLocaleString('ko-KR');
}

function parseInputNumber_(v){
  const s = String(v||'').replace(/,/g,'').replace(/원/g,'').trim();
  if(s === '' || s === '-') return 0;
  const n = Number(s);
  return isNaN(n) ? 0 : n;
}

function getInputPlaceholder_(item, isCost, memo){
  const s = `${item && item.label || ''} ${item && item.sourceField || ''}`;
  if(/순이익\s*추가등록/.test(s)) return '추가 금액';
  if(/순이익\s*삭제등록/.test(s)) return '삭제 금액';
  if(/순이익조정/.test(s)) return '± 조정금액';
  if(memo) return '메모';
  return '';
}

function handleInputTyping(el){
  if(isMemoField(el.dataset.sourceField, el.dataset.label)) return;
  const startNeg = String(el.value).trim().startsWith('-');
  let s = String(el.value).replace(/[^0-9.-]/g,'');
  s = s.replace(/(?!^)-/g,'').replace(/\..*$/,'');
  if(startNeg && !s.startsWith('-')) s = '-' + s;
  if(s === '-' || s === '') { el.value = s; return; }
  const n = Number(s);
  if(!isNaN(n)) el.value = Math.round(n).toLocaleString('ko-KR');
}

function handleInputBlur(el){ handleInputTyping(el); }

function buildInputChangePreview_(fields){
  const changes = [];
  fields.forEach(el => {
    const isMemo = isMemoField(el.dataset.sourceField, el.dataset.label);
    const next = normalizePreviewValue_(el.value, el.dataset.cost === 'Y', isMemo, el.dataset.label, el.dataset.sourceField);
    const prev = normalizePreviewValue_(el.dataset.original || '', el.dataset.cost === 'Y', isMemo, el.dataset.label, el.dataset.sourceField);
    if(String(next.norm) !== String(prev.norm)) {
      changes.push({ label: el.dataset.label, preview: `${prev.text || '미입력'} → ${next.text || '미입력'}${el.dataset.cost === 'Y' && next.text ? ' 저장' : ''}`, el });
    }
  });
  return changes;
}

function invalidateInputCache_(month){
  if(month){
    delete inputFormCache[month];
    try { localStorage.removeItem(inputFormCacheKey_(month)); } catch(e) {}
    inputFormToken[month] = (inputFormToken[month] || 0) + 1;
    return;
  }
  inputFormCache = {}; inputFormToken = {};
  try {
    Object.keys(localStorage || {}).forEach(k => { if(String(k).startsWith(INPUT_FORM_LOCAL_CACHE_PREFIX)) localStorage.removeItem(k); });
  } catch(e) {}
}

function showAppConfirm(opts){
  opts = opts || {};
  appConfirmCallback = typeof opts.onOk === 'function' ? opts.onOk : null;
  document.getElementById('confirmTitle').textContent = opts.title || '확인';
  document.getElementById('confirmSub').textContent = opts.sub || '';
  document.getElementById('confirmBody').innerHTML = opts.body || '';
  document.getElementById('confirmOk').textContent = opts.okText || '확인';
  document.getElementById('confirmCancel').textContent = opts.cancelText || '취소';
  const modal = document.getElementById('appConfirm');
  modal.classList.remove('keyboard-open');
  modal.classList.add('open');
  bindConfirmKeyboardSafe_();
  updateConfirmViewport_();
}

function performSaveInput_(fields){
  if(isMutationBusyV36_()){ reportSaveBlockedV48_('save'); toast('동기화·저장이 끝난 뒤 저장해 주세요'); return; }
  clearTimeout(foregroundFreshnessTimerV35);
  clearTimeout(inputPrefetchTimerV36);
  const month = currentInputForm && currentInputForm.month;
  if(!month){ toast('저장할 월이 없습니다'); return; }
  setInputSaving_(true, '저장 중입니다. 잠시만 기다려 주세요.');
  const items = buildSaveItemsFromFields_(fields);
  google.script.run.withSuccessHandler(res => {
    if(!res || res.status !== 'success') {
      setInputSaving_(false);
      toast(res && res.message ? res.message : '저장 실패');
      return;
    }
    const changed = typeof res.changed === 'number' ? res.changed : (res.saved || 0);
    const selected = res.month || (currentInputForm && currentInputForm.month) || document.getElementById('monthSelect').value;
    markMutationV48_(); // v48
    clearRuntimeViewCache_(selected, true);
    setInputSaving_(false);
    const secText = res.saveSeconds !== undefined && res.saveSeconds !== '' ? ` · ${res.saveSeconds}초` : '';
    const refresh = res.standardMonthlyRefresh || {};
    const refreshText = refresh.status === 'error' ? ' · 표준요약 확인필요' : '';
    toast(`저장 완료 · 변경 ${changed}개${secText}${refreshText}`);
    closeMore(true);
    document.getElementById('monthSelect').value = selected;
    const patched = applyDashboardPatchAfterSave_(selected, res.dashboardPatch);
    document.getElementById('status-sub').textContent = patched ? '저장 완료 · 화면 반영됨' : '저장 완료 · 최신화 대기';
    softReloadDashboardAfterSave_(selected);
  }).withFailureHandler(err => {
    setInputSaving_(false);
    toast(err && err.message ? err.message : String(err));
  }).appSaveInputData({ month, items });
}

function writeLocalInputCache_(month, data, ts){
  if(!month || !data) return;
  try { localStorage.setItem(inputFormCacheKey_(month), JSON.stringify({ts: ts || Date.now(), data})); } catch(e) {}
}

function getUsedManualInputPriority_(item){
  const s = `${item && item.label || ''} ${item && item.sourceField || ''}`;
  if(/케이스|액세서리|악세사리/.test(s)) return 10;
  if(/식대/.test(s)) return 20;
  if(/매장용품/.test(s)) return 30;
  if(/이자비용|이자/.test(s)) return 40;
  if(/기타비용/.test(s)) return 50;
  if(/미수금/.test(s)) return 60;
  if(/메모/.test(s)) return 70;
  if(/순이익\s*추가등록/.test(s)) return 80;
  if(/순이익\s*삭제등록/.test(s)) return 81;
  return 75;
}

function normalizePreviewValue_(value, isCost, isMemo, label, field){
  if(isMemo){ const s = String(value || '').trim(); return {norm:s, text:s}; }
  const unit = getPreviewUnit_(label, field);
  const raw = String(value || '').replace(/,/g,'').replace(/원/g,'').replace(/대/g,'').trim();
  if(raw === '') return {norm:'', text:''};
  const n = Number(raw);
  if(isNaN(n)) return {norm:raw, text:raw};
  const saved = isCost && n > 0 ? -n : n;
  return {norm:String(saved), text:Math.round(saved).toLocaleString('ko-KR') + unit};
}

function bindConfirmKeyboardSafe_(){
  if(confirmKeyboardSafeBound) return;
  confirmKeyboardSafeBound = true;
  if(window.visualViewport){
    window.visualViewport.addEventListener('resize', updateConfirmViewport_);
    window.visualViewport.addEventListener('scroll', updateConfirmViewport_);
  }
  window.addEventListener('resize', updateConfirmViewport_);
  const modal = document.getElementById('appConfirm');
  if(modal){
    modal.addEventListener('focusin', e => {
      if(isConfirmTextControl_(e.target)){
        updateConfirmViewport_();
        scrollConfirmInputIntoView_(e.target);
      }
    });
    modal.addEventListener('focusout', () => {
      setTimeout(updateConfirmViewport_, 160);
    });
  }
}

function updateConfirmViewport_(){
  const vv = window.visualViewport;
  const h = vv ? vv.height : window.innerHeight;
  const top = vv ? vv.offsetTop : 0;
  document.documentElement.style.setProperty('--app-vvh', Math.max(320, Math.floor(h)) + 'px');
  document.documentElement.style.setProperty('--app-vvoffset-top', Math.max(0, Math.floor(top)) + 'px');

  const modal = document.getElementById('appConfirm');
  if(!modal) return;
  const active = document.activeElement;
  const activeInModal = modal.classList.contains('open') && modal.contains(active) && isConfirmTextControl_(active);
  const keyboardLikely = !!(vv && window.innerHeight && h < window.innerHeight * 0.82);
  modal.classList.toggle('keyboard-open', !!(activeInModal && keyboardLikely));
}

function isMutationBusyV36_() {
  return isUsedTabSyncing || isForegroundFreshnessRunningV35 || isInputSaving || isMonthCloseRunning;
}

function reportSaveBlockedV48_(kind){
  try{
    if(!PERF_REPORT_ENABLED_V37) return;
    if(Date.now() - saveBlockedLastV48 < 20000) return;
    saveBlockedLastV48 = Date.now();
    const why = isForegroundFreshnessRunningV35 ? 'fresh' : (isUsedTabSyncing ? 'usedsync' : (isInputSaving ? 'saving' : (isMonthCloseRunning ? 'close' : 'other')));
    const rep = JSON.stringify({ reason: 'save_blocked_v48', month: selectedMonthForFreshnessV35_(), marks: [{ n: 'blocked', t: Math.round(perfNowV37_()), x: { k: String(kind || 'save'), w: why } }] });
    google.script.run.withSuccessHandler(() => {}).withFailureHandler(() => {}).appReportPerfV37(rep);
  }catch(_){ }
}

function setInputSaving_(saving, message){
  isInputSaving = !!saving;
  const btn = document.querySelector('.save-btn');
  if(btn){
    btn.disabled = !!saving || !inputFormReadyToSave;
    btn.textContent = saving ? '저장 중' : (inputFormReadyToSave ? '저장' : '최신 확인중');
    btn.classList.toggle('waiting', !inputFormReadyToSave && !saving);
  }
  document.querySelectorAll('.input-field').forEach(el => { el.disabled = !!saving || !inputFormReadyToSave; });
  document.querySelectorAll('.refresh-btn,.input-tab').forEach(el => { el.disabled = !!saving; });
  const status = document.getElementById('inputSaveStatus');
  if(status){
    status.textContent = saving ? (message || '저장 중입니다. 잠시만 기다려 주세요.') : inputReadyStatusText_();
    status.classList.add('show');
  }
}

function buildSaveItemsFromFields_(fields){
  const adjustKeys = new Set();
  const items = [];

  (fields || []).forEach(el => {
    if(el.dataset.adjustKind){
      adjustKeys.add(el.dataset.adjustKey || `${el.dataset.group}|${el.dataset.sourceSheet}|${el.dataset.sourceField}`);
      return;
    }
    items.push({
      group: el.dataset.group,
      label: el.dataset.label,
      sourceSheet: el.dataset.sourceSheet,
      sourceField: el.dataset.sourceField,
      value: el.value,
      cost: el.dataset.cost
    });
  });

  if(adjustKeys.size){
    const allFields = Array.from(document.querySelectorAll('.input-field'));
    adjustKeys.forEach(key => {
      const pair = allFields.filter(el => (el.dataset.adjustKey || `${el.dataset.group}|${el.dataset.sourceSheet}|${el.dataset.sourceField}`) === key);
      if(!pair.length) return;
      const plus = pair.find(el => el.dataset.adjustKind === 'plus');
      const minus = pair.find(el => el.dataset.adjustKind === 'minus');
      const ref = plus || minus || pair[0];
      const plusValue = plus ? Math.abs(parseInputNumber_(plus.value)) : 0;
      const minusValue = minus ? Math.abs(parseInputNumber_(minus.value)) : 0;
      const finalAdjust = plusValue - minusValue;
      items.push({
        group: ref.dataset.group || '중고',
        label: ref.dataset.originalLabel || '순이익조정',
        sourceSheet: ref.dataset.sourceSheet,
        sourceField: ref.dataset.sourceField,
        value: String(finalAdjust),
        cost: ''
      });
    });
  }

  return items;
}

function markMutationV48_(){
  try{
    FRESH_V48.mutationAt = Date.now();
    const p = FRESH_V48.pending;
    if(p && (p.sentAt || 0) < FRESH_V48.mutationAt){
      // 저장 전 계산일 수 있는 보관 결과는 버리고, 저장 후 화면 반영(약 1.2초 뒤 재조회)이 끝난 다음 새로 확인한다.
      FRESH_V48.pending = null;
      perfMarkV37_('fg_discard', {w: 'mutation'});
      delete FRESH_V48.lastSuccessAt[p.month];
      scheduleForegroundFreshnessCheckV35_(p.month, 8000, 'after_mutation');
    }
  }catch(_){ }
}

function clearRuntimeViewCache_(month, preserveDashboard){
  invalidateDashboardRequestsV36_();
  if(month) invalidateDashboardCache_(month);
  invalidateInputCache_(month);
  if(!preserveDashboard) currentData = null;
  lastManagementData = null;
}

function applyDashboardPatchAfterSave_(month, patch){
  if(!patch || !month) return false;
  if(storedViewV40) return false; // v40: 저장된 화면 위에는 패치를 합치지 않는다. 호출한 쪽이 기존대로 최신 재조회로 이어간다.
  const currentMonth = currentData && currentData.month;
  if(currentMonth && currentMonth !== month) return false;
  const base = currentData && currentData.month === month ? currentData : { month, monthLabel: patch.monthLabel || month };
  const merged = Object.assign({}, base, patch);
  if(base.standardMonthlyStatus || patch.standardMonthlyStatus){
    merged.standardMonthlyStatus = Object.assign({}, base.standardMonthlyStatus || {}, patch.standardMonthlyStatus || {});
  }
  if(base.usedLinkStatus || patch.usedLinkStatus){
    merged.usedLinkStatus = Object.assign({}, base.usedLinkStatus || {}, patch.usedLinkStatus || {});
  }
  // 패치에 없는 상세/흐름 데이터는 기존 화면값을 유지한다.
  ['costDetails','fixedTop3','variableTop3','specialTop3','detailSections','memoLines','recentFlow','profitRecentFlow','monthCloseStatus'].forEach(k => {
    if(merged[k] === undefined && base[k] !== undefined) merged[k] = base[k];
  });
  currentData = merged;
  cacheDashboardData_(merged);
  renderActiveDashboardView_(merged);
  updateTopMeta_(merged, '성공');
  return true;
}

function softReloadDashboardAfterSave_(month){
  if(!month) return;
  const target = month;
  setTimeout(() => {
    const selectedNow = document.getElementById('monthSelect')?.value || (currentData && currentData.month) || '';
    if(selectedNow !== target) return;
    requestDashboardDataV36_(target, res => {
      const selectedLatest = document.getElementById('monthSelect')?.value || '';
      if(selectedLatest !== target) return;
      if(!res || res.status !== 'success' || !res.data) return;
      currentData = res.data;
      cacheDashboardData_(res.data);
      renderActiveDashboardView_(res.data);
      updateTopMeta_(res.data);
      scheduleInputPrefetch(res.data.month || target);
    }, err => {
      // 저장은 이미 성공했으므로 후속 재조회 실패는 조용히 둔다.
      try { console.warn('softReloadDashboardAfterSave_ failed', err); } catch(e) {}
    });
  }, 1200);
}

function getPreviewUnit_(label, field){
  const s = `${label || ''} ${field || ''}`;
  if(/판매댓수|판매대수|중고판매대수|매입수량|중고매입수량|장기재고|장기재고대수|수량|대수/.test(s)) return '대';
  return '원';
}

function isConfirmTextControl_(el){
  if(!el || !el.tagName) return false;
  return /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
}

function scrollConfirmInputIntoView_(el){
  if(!el) return;
  setTimeout(() => {
    try { el.scrollIntoView({block:'center', inline:'nearest', behavior:'smooth'}); } catch(e) {}
    updateConfirmViewport_();
  }, 120);
}

function selectedMonthForFreshnessV35_(){
  return document.getElementById('monthSelect')?.value || (currentData && currentData.month) || getStoredMonth_() || '';
}

function perfMarkV37_(name, extra){
  try{
    const mk = { n: String(name || '').slice(0, 24), t: perfNowV37_() };
    if(extra && typeof extra === 'object') mk.x = extra;
    perfV37.marks.push(mk);
    if(perfV37.marks.length > 24) perfV37.marks.shift();
    console.log('[YM37]', mk.n, mk.t, extra ? JSON.stringify(extra) : '');
  }catch(_){ }
}

function scheduleForegroundFreshnessCheckV35_(month, delayMs, reason){
  const target = month || selectedMonthForFreshnessV35_();
  if(!target || target !== seoulCurrentMonthKeyV35_()) { renderFreshV48_(); return; }
  if(FRESH_V48.inFlight) return; // 진행 중인 최신화가 끝나면 그 결과를 쓴다
  const last = FRESH_V48.lastSuccessAt[target] || 0;
  if(reason !== 'manual' && last && (Date.now() - last) < FRESH_DUP_GUARD_MS_V48) return; // 방금 성공했으면 중복 요청하지 않는다
  clearTimeout(foregroundFreshnessTimerV35);
  foregroundFreshnessTimerV35 = setTimeout(() => runForegroundFreshnessCheckV35_(target, reason || 'scheduled'), Math.max(0, Number(delayMs || 0)));
}

function invalidateDashboardRequestsV36_() {
  dashboardReadEpochV36++;
  dashboardRequestToken++;
}

function invalidateDashboardCache_(month){
  if(!month) return;
  try { localStorage.removeItem(dashboardCacheKey_(month)); } catch(e) {}
}

function cacheDashboardData_(data){
  if(!data || !data.month) return;
  if(storedViewV40 && data.month === storedViewV40.month) clearStoredViewV40_(); // v40: 최신 데이터가 도착했으므로 저장본 안내를 끈다
  try {
    localStorage.setItem(dashboardCacheKey_(data.month), JSON.stringify({savedAt:Date.now(), data:data}));
  } catch(e) {}
}

function renderActiveDashboardView_(d){
  if(shouldRenderUsedAfterLoad_()) renderUsedDashboard(d);
  else if(shouldRenderProfitAfterLoad_()) renderProfitDashboard(d);
  else renderDashboard(d);
}

function requestDashboardDataV36_(month, onSuccess, onFailure) {
  const key = String(month) + '|' + dashboardReadEpochV36;
  const waiting = dashboardRequestsV36[key];
  if(waiting){ waiting.callbacks.push({onSuccess,onFailure}); return; }
  const entry = {epoch:dashboardReadEpochV36, callbacks:[{onSuccess,onFailure}]};
  dashboardRequestsV36[key] = entry;
  function finish(res, err){
    delete dashboardRequestsV36[key];
    const stale = entry.epoch !== dashboardReadEpochV36;
    const failure = stale ? {message:'데이터 변경 후 다시 조회가 필요합니다'} : err;
    entry.callbacks.forEach(cb => {
      try {
        if(failure){ if(typeof cb.onFailure === 'function') cb.onFailure(failure); }
        else if(typeof cb.onSuccess === 'function') cb.onSuccess(res);
      }catch(e){ try{ console.warn('dashboard callback', e); }catch(_){} }
    });
  }
  google.script.run.withSuccessHandler(res => finish(res, null)).withFailureHandler(err => finish(null, err || {message:'화면 조회 실패'})).appGetDashboardData(month);
}

function scheduleInputPrefetch(month){
  // v37: 입력폼 자동 선로딩 제거. 입력창을 열 때(openInputPrep) 조회한다.
  if(!INPUT_PREFETCH_ENABLED_V37) return;
  if(!month || !currentData) return;
  // v09.4.19.1: 과거/공백월을 넘겨볼 때 입력폼 자동 선로딩이 계속 붙어 속도 로그가 커졌다.
  // 입력은 주로 현재 운영월에서 쓰므로 과거/공백월 자동 프리패치는 막고, 필요할 때만 입력 탭에서 불러온다.
  const rangeType = inferMonthRangeType_(currentData);
  if(rangeType === 'real' || rangeType === 'blank') return;
  if(getInputCacheEntry_(month) || inputFormLoading[month]) return;
  clearTimeout(inputPrefetchTimerV36);
  inputPrefetchTimerV36 = setTimeout(() => {
    if(!currentData || currentData.month !== month) return;
    if(document.hidden || isMutationBusyV36_() || currentDashboardReadPendingV36_(month)) return;
    if(getInputCacheEntry_(month) || inputFormLoading[month]) return;
    prefetchInputForm_(month);
  }, 1800);
}

function getStoredMonth_(){
  try { return localStorage.getItem(LAST_SELECTED_MONTH_KEY) || ''; } catch(e) { return ''; }
}

function seoulCurrentMonthKeyV35_(){
  try{
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone:'Asia/Seoul', year:'numeric', month:'2-digit'
    }).formatToParts(new Date());
    const y = parts.find(p => p.type === 'year')?.value || '';
    const m = parts.find(p => p.type === 'month')?.value || '';
    return y && m ? `${y}-${m}` : '';
  }catch(_){
    const now = new Date();
    return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2,'0');
  }
}

function runForegroundFreshnessCheckV35_(month, reason){
  const target = month || selectedMonthForFreshnessV35_() || seoulCurrentMonthKeyV35_();
  const why = freshBlockReasonV48_(target);
  if(why){
    perfMarkV37_('fg_skip', {r: String(reason || '').slice(0, 10), w: why});
    if(why === 'busy' && FRESH_V48.skipCount < FRESH_SKIP_RETRY_MAX_V48){
      FRESH_V48.skipCount++;
      clearTimeout(foregroundFreshnessTimerV35);
      foregroundFreshnessTimerV35 = setTimeout(() => runForegroundFreshnessCheckV35_(target, 'busy_retry'), FRESH_SKIP_RETRY_MS_V48);
    }
    // hidden: 화면으로 돌아오면 visibilitychange에서 다시 시도한다. inflight: 진행 중인 요청 결과를 쓴다.
    return;
  }
  FRESH_V48.skipCount = 0;
  clearTimeout(foregroundFreshnessTimerV35);
  clearTimeout(FRESH_V48.retryTimer);
  clearTimeout(inputPrefetchTimerV36);
  FRESH_V48.inFlight = true;
  FRESH_V48.inFlightMonth = target;
  const sentAtV48 = Date.now();
  FRESH_V48.sentAt = sentAtV48;
  FRESH_V48.everRan = true;
  isForegroundFreshnessRunningV35 = true;
  setLastForegroundFreshnessAtV35_(target, Date.now());
  setFreshStateV48_(target, 'checking');
  const traceId = 'FG48-' + Date.now().toString(36).toUpperCase() + '-' + String(reason || 'check').slice(0,12);
  perfV37.sawSync = true;
  perfMarkV37_('sync_sent', {r: String(reason || '').slice(0, 12)});
  const guardV38 = bundleGuardV38_();
  const done = () => { FRESH_V48.inFlight = false; FRESH_V48.inFlightMonth = ''; isForegroundFreshnessRunningV35 = false; };
  google.script.run.withSuccessHandler(res => {
    const guardOkV38 = bundleGuardOkV38_(guardV38); // 응답을 받은 즉시 확인한다.
    done();
    const dg = (res && res.diagV37) || {};
    const bg = (res && res.diagV38) || {};
    perfMarkV37_('sync_done', {ok: res && res.status === 'success' ? 1 : 0, ch: dg.changedCount, hit: dg.cacheHit ? 1 : 0, age: dg.cacheAgeMinutes, rep: dg.summaryRepaired ? 1 : 0, att: dg.summaryRefreshAttempted ? 1 : 0, ms: dg.serverMs, bd: bg.included ? 1 : 0, bms: bg.ms, berr: bg.error ? 1 : 0});
    if(!res || res.status !== 'success'){ onFreshFailV48_(target, res); return; }
    FRESH_V48.failCount = 0;
    const warning = usedSyncWarningV36_(res);
    if(warning) toast(warning);
    applyFreshResultV48_(target, res, guardV38, guardOkV38, 'foreground', sentAtV48);
  }).withFailureHandler(err => {
    done();
    try{ console.warn('foreground freshness check failed', err); }catch(_){ }
    onFreshFailV48_(target, err);
  }).appPullUsedAppData(target, traceId, false, SYNC_DASHBOARD_BUNDLE_ENABLED_V38);
}

function dashboardCacheKey_(month){ return DASHBOARD_CACHE_PREFIX + String(month || ''); }

function clearStoredViewV40_(){
  if(storedViewV40 && storedViewV40.timer) clearTimeout(storedViewV40.timer);
  storedViewV40 = null;
  renderStoredBannerV40_();
}

function shouldRenderUsedAfterLoad_(){
  const active = document.querySelector('.nav.active');
  return !!active && (active.textContent || '').includes('중고');
}

function shouldRenderProfitAfterLoad_(){
  const active = document.querySelector('.nav.active');
  return !!active && (active.textContent || '').includes('손익');
}

function renderDashboard(d){
  renderDashboardBaseV49_(d);
  try{ costSimpleV49_(d); }catch(_){ }
  try{ nowAnalysisApplyV49_(d); }catch(_){ }
}

function finish(res, err){
    delete dashboardRequestsV36[key];
    const stale = entry.epoch !== dashboardReadEpochV36;
    const failure = stale ? {message:'데이터 변경 후 다시 조회가 필요합니다'} : err;
    entry.callbacks.forEach(cb => {
      try {
        if(failure){ if(typeof cb.onFailure === 'function') cb.onFailure(failure); }
        else if(typeof cb.onSuccess === 'function') cb.onSuccess(res);
      }catch(e){ try{ console.warn('dashboard callback', e); }catch(_){} }
    });
  }

function inferMonthRangeType_(d){
  const info = (d && d.monthRangeInfo) || {};
  const fromServer = String(info.type || '').trim();
  if(fromServer) return fromServer;
  const month = normalizeMonthKey_((d && d.month) || document.getElementById('monthSelect')?.value || '');
  if(month >= '2024-07' && month <= '2025-12') return 'real';
  if(month >= '2026-01' && month <= '2026-04') return 'blank';
  if(month === '2026-05') return 'transition';
  if(month >= '2026-06') return 'live';
  return '';
}

function currentDashboardReadPendingV36_(month) {
  return !!dashboardRequestsV36[String(month) + '|' + dashboardReadEpochV36];
}

function prefetchInputForm_(month){
  if(!INPUT_PREFETCH_ENABLED_V37) return;
  if(!month || !currentData || isMutationBusyV36_() || currentDashboardReadPendingV36_(month)) return;
  if(getInputCacheEntry_(month) || inputFormLoading[month]) return;
  const token = inputFormToken[month] || 0;
  inputFormLoading[month] = true;
  google.script.run.withSuccessHandler(res => {
    inputFormLoading[month] = false;
    if((inputFormToken[month] || 0) !== token) return;
    if(!res || res.status !== 'success' || !res.data) return;
    setInputCache_(month, res.data);
    if(inputFormOpenedMonth === month && document.getElementById('moreSheet')?.classList.contains('open')){
      const prevGroup = currentInputGroup;
      currentInputForm = res.data;
      const groups = normalizeInputGroups_(res.data.groups || []);
      currentInputGroup = groups.some(g => g.name === prevGroup) ? prevGroup : ((groups[0] && groups[0].name) || '후불');
      setInputReadyState_(true, 'ready');
      renderInputForm();
    }
  }).withFailureHandler(() => {
    inputFormLoading[month] = false;
    if(inputFormOpenedMonth === month && document.getElementById('moreSheet')?.classList.contains('open')){
      document.getElementById('sheetBody').innerHTML = '<div class="input-empty">미리 불러오기 실패 · 다시 여는 중</div>';
      fetchInputFormAndRender_(month);
    }
  }).appGetInputForm(month, currentData ? JSON.stringify(currentData) : null);
}

function freshBlockReasonV48_(month){
  if(!month || month !== seoulCurrentMonthKeyV35_()) return 'not_current';
  if(FRESH_V48.inFlight) return 'inflight';
  if(document.hidden) return 'hidden';
  if(isUsedTabSyncing || isInputSaving || isMonthCloseRunning || isInputSheetOpen_() || inputFormLoading[month] || currentDashboardReadPendingV36_(month)) return 'busy';
  return '';
}

function setLastForegroundFreshnessAtV35_(month, value){
  try{ sessionStorage.setItem(foregroundFreshnessStorageKeyV35_(month), String(value || Date.now())); }catch(_){ }
}

function setFreshStateV48_(month, state, waitMs){
  FRESH_V48.state = state;
  FRESH_V48.stateMonth = month;
  FRESH_V48.waitMs = waitMs || 0;
  renderFreshV48_();
}

function bundleGuardV38_(){ return { epoch: dashboardReadEpochV36, token: dashboardRequestToken }; }

function bundleGuardOkV38_(g){ return !!g && g.epoch === dashboardReadEpochV36 && g.token === dashboardRequestToken; }

function onFreshFailV48_(target, err){
  FRESH_V48.failCount++;
  perfMarkV37_('fg_fail', {n: FRESH_V48.failCount});
  if(FRESH_V48.failCount <= FRESH_FAIL_RETRY_MS_V48.length){
    const wait = FRESH_FAIL_RETRY_MS_V48[FRESH_V48.failCount - 1];
    setFreshStateV48_(target, 'retrywait', wait);
    clearTimeout(FRESH_V48.retryTimer);
    FRESH_V48.retryTimer = setTimeout(() => runForegroundFreshnessCheckV35_(target, 'fail_retry'), wait);
  } else {
    setFreshStateV48_(target, 'failed');
  }
}

function usedSyncWarningV36_(res) {
  return res && (res.warning || (res.result && res.result.summaryStatus === 'error' ? '표준요약 갱신 실패 · 다시 동기화해 주세요' : '')) || '';
}

function applyFreshResultV48_(target, res, guardV38, guardOkV38, source, sentAt){
  if(sentAt && FRESH_V48.mutationAt && sentAt < FRESH_V48.mutationAt){
    // 저장·마감이 이 동기화를 보낸 뒤에 성공했다: 저장 전 계산일 수 있으므로 쓰지 않고, 저장 후 화면을 기준으로 새로 확인한다.
    perfMarkV37_('fg_discard', {w: 'after_mutation'});
    delete FRESH_V48.lastSuccessAt[target];
    scheduleForegroundFreshnessCheckV35_(target, 1500, 'after_mutation');
    return;
  }
  const sel = document.getElementById('monthSelect');
  const selected = (sel && sel.value) || (currentData && currentData.month) || '';
  if(!selected){
    // 최초 화면(월 목록)이 아직 없다: 결과를 보관했다가 앱 시작 응답 직후에 적용한다.
    FRESH_V48.pending = { month: target, res: res, guard: guardV38, at: Date.now(), sentAt: sentAt || 0 };
    perfMarkV37_('fg_pending', {w: 'no_month'});
    return;
  }
  if(selected !== target){ renderFreshV48_(); return; } // 다른 월로 바꿨으면 쓰지 않는다
  if(isInputSheetOpen_() || isInputSaving || isMonthCloseRunning){
    // 입력창·저장·마감 중에는 화면을 바꾸지 않는다. 끝나면 적용한다.
    FRESH_V48.pending = { month: target, res: res, guard: guardV38, at: Date.now(), sentAt: sentAt || 0 };
    perfMarkV37_('fg_pending', {w: 'busy'});
    watchPendingFreshV48_();
    return;
  }
  if(applyBundledDashboardV38_(target, res, source, guardOkV38)){
    FRESH_V48.pending = null;
    markFreshOkV48_(target);
    if(perfV37.sawSync) perfFlushV37_('after_sync_bundle');
    return;
  }
  // 번들을 쓸 수 없으면(화면 조회 세대가 바뀜·기준일 불일치 등) 동기화 뒤 서버 데이터를 다시 조회한다.
  FRESH_V48.pending = null;
  FRESH_V48.awaitApply = target;
  clearDashboardViewCacheV35_(target);
  loadDashboard(target, null, {skipForegroundFreshness:true});
}

function renderStoredBannerV40_(){
  const el = storedBannerElV40_();
  if(!el) return;
  if(!storedViewV40){ el.style.display = 'none'; el.textContent = ''; return; }
  const v = storedViewV40;
  const at = fmtSavedAtV40_(v.savedAt);
  let msg;
  if(v.state === 'failed') msg = '갱신 실패 · 이전 자료(저장된 화면) 표시 중 · 마지막 갱신 ' + at;
  else if(v.state === 'slow') msg = '최신 확인이 오래 걸리는 중 · 저장된 화면 표시 중 · 마지막 갱신 ' + at;
  else msg = '이전 자료(저장된 화면) · 최신 확인 중 · 마지막 갱신 ' + at;
  if(v.dayStale) msg += ' · 일일 수치는 최신 확인 후 표시';
  const subEl = document.getElementById('status-sub');
  if(subEl && v.state === 'failed') subEl.textContent = '최신 확인 실패 · 저장된 화면';
  else if(subEl && v.state === 'slow') subEl.textContent = '최신 확인 지연 · 저장된 화면';
  el.innerHTML = '<span style="flex:1;min-width:0">' + escapeHtml(msg) + '</span>' +
    (v.state === 'checking' ? '' : '<button type="button" onclick="retryLatestV40_()" style="flex:none;border:1px solid #D9B94A;background:#fff;color:#7A5B00;border-radius:12px;padding:4px 10px;font-size:11.5px;font-weight:800">다시 시도</button>');
  el.style.display = 'flex';
}

function nowAnalysisApplyV49_(d){
  if(!d || !d.month || d.month !== seoulCurrentMonthKeyV35_()) return;
  const c = NOW_V49.cache[d.month];
  if(c) nowPatchV49_(d, c.res);
  else nowPatchLoadingV49_();
  if(c && (Date.now() - c.at) < NOW_TTL_MS_V49) return;
  if(typeof FRESH_V48 !== 'undefined' && FRESH_V48.inFlight){ // 최신화가 끝나면 화면이 다시 그려지며 이 함수가 다시 불린다. 실패 대비로 한 번 더 확인한다.
    clearTimeout(NOW_V49.retryTimer);
    NOW_V49.retryTimer = setTimeout(() => { if(currentData && currentData.month === d.month) nowAnalysisApplyV49_(currentData); }, 25000);
    return;
  }
  nowFetchV49_(d.month);
}

function normalizeMonthKey_(value){
  const s = String(value || '').trim();
  let m = s.match(/^(\d{4})[-.\/년\s]?(\d{1,2})/);
  if(!m) return '';
  return `${m[1]}-${String(Number(m[2])).padStart(2,'0')}`;
}

function foregroundFreshnessStorageKeyV35_(month){
  return FOREGROUND_FRESHNESS_KEY_PREFIX_V35 + String(month || '');
}

function watchPendingFreshV48_(){
  if(FRESH_V48.pendingTimer) return;
  FRESH_V48.pendingTimer = setInterval(() => {
    const p = FRESH_V48.pending;
    if(!p || (Date.now() - p.at) > 10 * 60 * 1000){ clearInterval(FRESH_V48.pendingTimer); FRESH_V48.pendingTimer = null; if(p){ FRESH_V48.pending = null; delete FRESH_V48.lastSuccessAt[p.month]; } return; }
    if(isInputSheetOpen_() || isInputSaving || isMonthCloseRunning) return;
    clearInterval(FRESH_V48.pendingTimer); FRESH_V48.pendingTimer = null;
    if(selectedMonthForFreshnessV35_() !== p.month){ FRESH_V48.pending = null; return; }
    applyPendingFreshV48_(p.month, 'after_busy');
  }, 2000);
}

function applyBundledDashboardV38_(month, res, source, guardOk){
  try{
    if(!SYNC_DASHBOARD_BUNDLE_ENABLED_V38 || guardOk !== true || !res || res.status !== 'success') return false;
    const b = res.dashboard;
    if(!b || b.status !== 'success' || !b.data || b.data.month !== month) return false;
    if(selectedMonthForFreshnessV35_() !== month) return false;
    if(isInputSaving || isMonthCloseRunning) return false;
    // 현재월 일평균 기준일이 오늘(한국시간)과 다르면 쓰지 않는다. (V37 기준일 검증과 같은 규칙)
    if(isDashboardDayStaleV37_(b.data)) return false;
    invalidateDashboardRequestsV36_(); // 진행 중이던 예전 조회 응답이 나중에 덮어쓰지 못하게 한다.
    currentData = b.data;
    persistSelectedMonth_(b.data.month || month);
    const sel = document.getElementById('monthSelect');
    if(sel && b.data.month) sel.value = b.data.month;
    renderActiveDashboardView_(b.data);
    cacheDashboardData_(b.data);
    updateTopMeta_(b.data);
    perfMarkV37_('render_bundled', Object.assign({s: String(source || '').slice(0, 12)}, perfDashExtraV37_(b.data)));
    return true;
  }catch(_){ return false; }
}

function markFreshOkV48_(month){
  FRESH_V48.lastSuccessAt[month] = Date.now();
  FRESH_V48.failCount = 0;
  FRESH_V48.awaitApply = '';
  setFreshStateV48_(month, 'ok');
}

function perfFlushV37_(reason){
  try{
    if(!PERF_REPORT_ENABLED_V37 || perfV37.sent || !perfV37.marks.length) return;
    perfV37.sent = true;
    // 화면 표시 뒤에 보내는 단방향 호출이다. 응답을 기다리지 않고 실패는 무시한다.
    setTimeout(() => perfSendV37_(reason, perfV37.marks.slice(0, 20), (currentData && currentData.month) || ''), 0);
  }catch(_){ }
}

function clearDashboardViewCacheV35_(month){
  invalidateDashboardRequestsV36_();
  if(month) invalidateDashboardCache_(month);
  currentData = null;
  lastManagementData = null;
}

function storedBannerElV40_(){
  let el = document.getElementById('storedBannerV40');
  if(el) return el;
  const content = document.getElementById('content');
  if(!content || !content.parentNode) return null;
  el = document.createElement('div');
  el.id = 'storedBannerV40';
  el.style.cssText = 'display:none;align-items:center;gap:8px;padding:7px 14px;font-size:12px;font-weight:750;line-height:1.35;color:#7A5B00;background:#FFF6DB;border-bottom:1px solid #F0DFA8';
  content.parentNode.insertBefore(el, content);
  return el;
}

function fmtSavedAtV40_(ms){
  try{
    const p = new Intl.DateTimeFormat('ko-KR', { timeZone:'Asia/Seoul', month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit', hour12:false }).formatToParts(new Date(ms));
    const g = t => (p.find(x => x.type === t) || {}).value || '';
    return g('month') + '/' + g('day') + ' ' + g('hour') + ':' + g('minute');
  }catch(_){ const d = new Date(ms); return (d.getMonth()+1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0'); }
}

function retryLatestV40_(){
  const m = storedViewV40 && storedViewV40.month;
  if(!m) { clearStoredViewV40_(); return; }
  if(storedViewV40.timer) clearTimeout(storedViewV40.timer);
  const me = storedViewV40;
  me.state = 'checking';
  me.timer = setTimeout(() => { if(storedViewV40 === me && me.state === 'checking') setStoredStateV40_('slow'); }, STORED_VIEW_SLOW_MS_V40);
  renderStoredBannerV40_();
  loadDashboard(m);
  // 부트스트랩이 실패해 월 목록이 아직 한 개뿐이면 월 목록도 다시 가져온다.
  try{
    const selR = document.getElementById('monthSelect');
    if(selR && selR.options.length <= 1){
      google.script.run.withSuccessHandler(r => {
        if(r && r.status === 'success' && r.months && r.months.length){
          const s2 = document.getElementById('monthSelect');
          if(s2) populateMonthSelect_(r.months, s2.value || m);
        }
      }).withFailureHandler(() => {}).appGetMonths();
    }
  }catch(_){ }
}

function nowPatchLoadingV49_(){
  const ins = document.getElementById('insight');
  const fc = nowForecastElV49_();
  if(fc) fc.innerHTML = '<div class="section-head"><div><div class="section-title">판매 흐름</div><div class="section-sub">불러오는 중</div></div></div>';
  if(ins) ins.innerHTML = '<div class="insight-head"><div class="insight-title">지금 할 일</div></div><div class="check-list"><div class="check short"><span class="bullet gray"></span><span>불러오는 중</span></div></div>';
}

function nowFetchV49_(month){
  if(NOW_V49.inFlight) return;
  NOW_V49.inFlight = true;
  google.script.run.withSuccessHandler(res => {
    NOW_V49.inFlight = false;
    if(!res || res.status !== 'success'){ if(!NOW_V49.cache[month]) nowRestoreV49_(); return; }
    NOW_V49.cache[month] = { at: Date.now(), res: res };
    if(currentData && currentData.month === month && document.getElementById('board')) nowPatchV49_(currentData, res);
  }).withFailureHandler(() => { NOW_V49.inFlight = false; if(!NOW_V49.cache[month]) nowRestoreV49_(); }).appGetNowAnalysisV49(month);
}

function applyPendingFreshV48_(month, source){
  const p = FRESH_V48.pending;
  if(!p || p.month !== month) return false;
  if(isInputSheetOpen_() || isInputSaving || isMonthCloseRunning){ watchPendingFreshV48_(); return false; }
  FRESH_V48.pending = null;
  if(FRESH_V48.mutationAt && (p.sentAt || 0) < FRESH_V48.mutationAt){
    // 보관 중에 저장·마감이 성공했다: 보관 결과는 버리고 저장 후 화면 기준으로 새로 확인한다.
    perfMarkV37_('fg_discard', {w: 'pending_after_mutation'});
    delete FRESH_V48.lastSuccessAt[month];
    scheduleForegroundFreshnessCheckV35_(month, 1500, 'after_mutation');
    return false;
  }
  if(applyBundledDashboardV38_(month, p.res, source, bundleGuardOkV38_(p.guard))){ markFreshOkV48_(month); return true; }
  // 적용하지 못했으면 다시 최신화한다(보관 결과는 버린다).
  delete FRESH_V48.lastSuccessAt[month];
  scheduleForegroundFreshnessCheckV35_(month, 300, 'pending_retry');
  return false;
}

function isDashboardDayStaleV37_(d){
  if(!d || !d.month || d.month !== seoulCurrentMonthKeyV35_()) return false;
  const basis = Number(d.dailyBasisDays);
  return !(basis > 0) || basis !== seoulDayOfMonthV37_();
}

function perfDashExtraV37_(d){
  try{
    d = d || {};
    const g = d.diagV37 || {};
    return { m: d.month || '', b: d.dailyBasisDays, rb: d.dailyBasisRowDays, rf: d.dailyBasisRefreshed ? 1 : 0, c: g.cache, ms: g.serverMs };
  }catch(_){ return {}; }
}

function setStoredStateV40_(state){
  if(!storedViewV40) return;
  storedViewV40.state = state;
  renderStoredBannerV40_();
}

function populateMonthSelect_(months, selected){
  const sel = document.getElementById('monthSelect');
  months = months || [];
  sel.innerHTML = months.map(m => `<option value="${escapeAttr(m)}">${escapeHtml(m)}</option>`).join('');
  if(selected) sel.value = selected;
}

function nowRestoreV49_(){
  // 분석을 받지 못하면 기존 화면으로 되돌린다.
  try{ if(currentData) renderDashboardBaseV49_(currentData); }catch(_){ }
}

function seoulDayOfMonthV37_(){
  try{
    const p = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Seoul', day:'numeric'}).formatToParts(new Date());
    return Number((p.find(x => x.type === 'day') || {}).value) || 0;
  }catch(_){ return new Date().getDate(); }
}
    /* ===== 발췌 끝 ===== */
    return {
      render(d){ currentData = d; renderDashboardBaseV49_(d); try { costSimpleV49_(d); } catch (_) {} },
      patchNow(d, a){ nowPatchV49_(d, a); },
      openMore(t){ openMore(t); },
      highStock(){ return highPriceStockV57_(); },
      renderUsed(d){ currentData = d; renderUsedDashboard(d); },
      renderProfit(d){ currentData = d; renderProfitDashboard(d); },
      closeMore
    };
  })();
  return { server, client };
};
