/* 고객관리 (#/customers) — 2026-12-29 종훈 님 요청 (#634 제로노트 백업·조회) · 2026-12-30 실자료 전환
   ▶ 제로노트 2026-12-30 병합 백업(2024-07-01 ~ 2026-12-22)을 Supabase xeronote_* 표에서 읽는다.
     · xeronote_customers(942) → 고객 조회 · xeronote_sales_profit(985) → 판매수익 · xeronote_settlement_list(988) → 거래처별정산
     · 표마다 RLS 로 종훈 계정(auth.uid)만 SELECT 할 수 있다. 로그인 세션이 없으면 한 건도 못 읽는다.
     · 표 이름은 app.js 가 넘기는 opts.load() 안에서만 쓴다.
   ▶ 세 화면: 고객 조회(검색 → 선택 → 상세·자동 계산) · 판매수익(월별) · 거래처별정산(월별 묶음)
   ▶ 판매자 구분은 seller_group(이종훈 / 명국 / 정재완 / 미지정)으로 거르고 기본은 이종훈. 원본 seller_raw 는 그대로 보존한다.
   ▶ 계산은 전부 '참고용'. 통신사별 위약금·반환금 산식은 실제 전산과 다를 수 있다.
   ▶ 제로노트 01 에 없는 값(약정기간·할부 이율·상태)은 화면에서만 가정한다 — 약정 24개월 · 연 5.9% · 정상. */
(function () {
  'use strict';

  const BACKUP_DAY = '2026-12-30';   // 제로노트 병합 백업 기준일 — 자료의 source_snapshot 을 못 읽었을 때만 쓰는 기본값(폴백)
  const BACKUP_FROM = '2024-07-01';  // 백업 첫 개통일
  const SELLERS = ['전체', '이종훈', '명국', '정재완', '미지정'];
  const DEFAULT_SELLER = '이종훈';
  const ASSUMED_MONTHS = 24;         // 01 고객관리에 약정기간 컬럼이 없다 → 24개월로 가정(상세에서 바꿀 수 있음)
  const ASSUMED_RATE = 5.9;          // 01 에 할부 이율이 없다 → 연 5.9%로 가정(상세에서 바꿀 수 있음)

  const num0 = (v) => (v == null || v === '' ? 0 : Number(v) || 0);
  const str0 = (v) => (v == null ? '' : String(v));
  function ymd(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  /* 2026-12-31 종훈 '4.해줘': 백업 기준일을 코드에 박지 않고 실제로 읽은 행의 최신 source_snapshot(YYYY-MM-DD)에서 뽑는다.
     표마다 값이 다를 수 있어(증분 적재분만 새 날짜) 이미 불러온 고객·판매수익·정산·거래처 행을 모두 본다. 읽을 값이 없거나 날짜 꼴이 아니면 BACKUP_DAY 폴백. */
  function snapDate(v) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(str0(v).trim());
    if (!m) return '';
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? `${m[1]}-${m[2]}-${m[3]}` : '';
  }
  function latestSnapshot(...groups) {
    let max = '';
    for (const rows of groups) {
      if (!Array.isArray(rows)) continue;
      for (const r of rows) {
        const s = r ? snapDate(r.source_snapshot) : '';
        if (s > max) max = s;
      }
    }
    return max || BACKUP_DAY;
  }
  window.YesLatestSnapshot = latestSnapshot; /* 테스트용 */
  /* 2026-12-31 뮤즈 #676(종훈 '둘 다 반영'): 날짜 칸이 브라우저 언어 따라 12/31/2026 처럼 보임 →
     달력 칸은 그대로 두고, 보이는 글자만 늘 연-월-일(2026-12-31)로 겹쳐 쓴다. */
  const dateBox = (input, value) => `<span class="cu-ymd" data-ymd="${String(value == null ? '' : value).replace(/[^0-9-]/g, '')}">${input}</span>`;
  function syncYmd(inp) { const b = inp && inp.parentElement; if (b && b.classList && b.classList.contains('cu-ymd')) b.dataset.ymd = inp.value || ''; }
  if (typeof document !== 'undefined' && document.addEventListener) {
    ['input', 'change'].forEach((t) => document.addEventListener(t, (e) => { if (e.target && e.target.type === 'date') syncYmd(e.target); }, true));
  }

  /* ---------- 제로노트 실자료 → 화면 모양 ----------
     표 컬럼(2026-12-30 병합 백업 그대로)을 화면이 쓰는 이름으로 옮겨 담는다. 값은 손대지 않는다. */
  /* 2026-12-30 요금제 이름 → 월정액(원, VAT 포함). 제로노트 내보내기는 월정액 칸에 할부원금을 넣어서(942건 중 맞는 값 0건)
     요금제 이름으로 채운다 — 종훈 요청. 값은 통신사 상품 페이지·요금표 정리 글에서 확인한 것만 넣었다(12-30).
     공식 값을 못 찾은 요금제는 점주(종훈)가 알려 준 값으로 채웠다. 선택약정 235건 모두 채움.
     검증: 제로노트 상세 화면 ZEM플랜 베스트 = 26,000 과 같음. */
  const PLAN_FEE = {
    SKT: { '컴팩트': 39000, '컴팩트 플러스': 45000, 'T플랜 세이브': 33000, 'T플랜 세이브(시니어 혜택)': 33000, 'T플랜 맥스': 100000,
      'T플랜 시니어 안심2.8G': 43000, 'T끼리 어르신': 19800, '5GX 프리미엄(T 우주)': 109000, '5GX 프라임 플러스(T 우주)': 99000,
      '5GX 플래티넘(T 우주)': 125000, '5GX 레귤러': 69000, '5G 슬림': 55000, '5G 베이직': 49000, '5G 베이직 플러스': 59000,
      '5G 베이직플러스 13GB 업': 62000, '5G 베이직플러스 30GB 업': 64000, '5G 시니어 A형': 45000, '5G 시니어 B형': 44000, '5G 시니어 C형': 42000,
      '0틴 5G': 45000, '0틴플랜 스몰': 33000, '0 청년 59': 59000, '0 청년 109(T 우주)': 109000,
      'ZEM플랜 스마트': 19800, 'ZEM플랜 베스트': 26000, 'ZEM플랜 퍼펙트': 36000,
      '라이트 39': 39000, '라이트 39(청소년)': 39000, '라이트 45': 45000, '라이트 45(시니어)': 45000, '라이트 79': 79000,
      '베스트 109(넷플릭스)': 109000, '베스트 109(T 우주)': 109000,
      /* 점주(종훈) 확인 12-30 */ 'T플랜 안심4G': 43000, 'T플랜 에센스': 69000 },
    KT: { '5G 심플 110GB': 69000, '5G 심플 30GB': 61000, '5G 시니어 베이직': 49000, '5G 시니어 A형': 44000, '5G 베이직': 80000, '5G 스페셜': 100000,
      '5G 슬림 4GB': 37000, '베이직 4GB': 37000, '베이직 4GB(65+덤)': 37000, '베이직 10GB': 50000, '베이직 14GB(이월)(65+덤)': 55000,
      '베이직 21GB(65+덤)': 58000, '베이직 30GB': 61000, '베이직 110GB': 69000,
      '초이스110 유튜브 프리미엄': 110000, '초이스110 넷플릭스': 110000, '초이스110 폰케어': 110000,
      /* 점주(종훈) 확인 12-30 */ '5G 초이스 스페셜(티빙/지니/밀리)': 110000, '5G 초이스 스페셜(디즈니+)': 110000,
      '5G 넷플릭스 초이스 스페셜': 110000, '5G 초이스 스페셜 (폰케어)': 110000, 'LTE 순 골든 20': 20000, '5G Y 스페셜': 47000, '5G 웰컴 5': 59000 },
    'LG U+': { '플러스플랜115': 115000, '데이터플랜5GB': 37000, '데이터플랜125GB': 70000,
      /* 점주(종훈) 확인 12-30 */ '데이터플랜MAX': 85000, 'LTE 데이터 33': 33000, '티빙 플러스플랜115': 115000, '넷플릭스 플러스플랜115': 115000,
      '디즈니+ 플러스플랜105': 105000, '넷플릭스 플러스플랜105': 105000, '유튜브 프리미엄 플러스플랜105': 105000,
      '5G 스탠다드': 75000, '5G 미니': 37000, 'LTE 시니어 16.5': 16500, '5G 시니어 B형': 43000, '5G 시니어 C형': 39000, '5G 프리미어 레귤러': 63000 },
    /* 알뜰폰(무약정): 12월 알뜰 정책표의 월요금(납부금액) 기준 — 12월 현재 값이라 예전 개통 건과 다를 수 있다(점주 자료, 12-30).
       이름이 조금 다른 건 데이터·통화 사양이 같은 것만 맞췄다(U+유모바일 'LTE USIM (…)' = 'LTE (…)', SK7 'LTE 알뜰(…)' 같은 사양) */
    'KT M mobile': { 'M 프리미엄 11GB(밀리의서재)': 34000, 'M 프리미엄 11GB': 33500, 'M 스페셜 15GB(밀리의서재)': 22900,
      'M 스페셜 10GB(밀리의서재)': 20900, 'M 스페셜 7GB(밀리의서재)': 18400, 'M 스페셜 7GB 플러스': 17900, 'M 알뜰 안심 2.5GB': 9500,
      'M 알뜰 안심': 7500, 'M 프리미엄 100GB': 39400, 'M 프리미엄 100GB(밀리의서재)': 39900, 'M 프리미엄 15GB 100분': 25900 },
    'U+유모바일': { 'LTE USIM (7GB+/통화기본)': 18600, 'LTE USIM (7GB+/통화기본) [약정형]': 17600, 'LTE USIM (1GB+/통화기본)': 13400,
      'LTE 스페셜': 34900, 'LTE USIM (2.5GB/200분)': 6900, 'LTE USIM(1GB+/100분)': 9900, 'LTE USIM (15GB+/100분)': 27200,
      'LTE USIM (6GB+/통화기본)': 17600, 'LTE USIM (10GB+/통화기본)': 22900, 'LTE USIM (5GB+/200분)': 14900 },
    'SK 7 모바일': { 'LTE 알뜰(2GB/2000분)': 6820, 'LTE 알뜰(100GB+/통화맘껏)': 42790, 'LTE 알뜰(11GB+/통화맘껏)': 36140, 'LTE 알뜰(7GB+/통화맘껏)': 19140,
      'LTE 알뜰(10GB+/통화맘껏)': 19640, 'LTE 알뜰(1GB+/통화맘껏)': 13340, 'LTE 알뜰(15GB/200분)': 15750, 'LTE 알뜰(4GB/2000분)': 10340 },
    'LG 헬로비전 LGU+': { 'DATA 걱정없는 유심 5GB': 17500, 'DATA 걱정없는 유심 7GB': 18500 }
  };
  const planFee = (telco, plan) => (PLAN_FEE[telco] || {})[plan] || 0;
  /* 2026-12-30 종훈: 모델번호(SM-S948N256) 대신 매장에서 부르는 이름 + 용량(S26울트라 256GB). 화면만 바꾸고 원본 값은 그대로.
     매장 이름은 예스스탁 used2-stats.js 표(A136 와이드6, A156 버디3, A166 버디4, M156 와이드7, M446 점프3)와 같게.
     확실하지 않은 번호는 원래 번호 그대로 둔다(종훈이 이름 정해 주면 여기에 추가) */
  const MODEL_NICK = {
    A136:'와이드6', A156:'버디3', A166:'버디4', A176:'버디5', M156:'와이드7', M166:'와이드8', M176:'와이드9', M446:'점프3', M366:'점프4',
    A155:'A15', A165:'A16', A175:'A17', A245:'A24', A256:'A25', A356:'A35', A366:'A36', A546:'A54', A556:'퀀텀5', A576:'퀀텀7', A185:'A18', A276:'A27',
    S721:'S24FE', S921:'S24', S926:'S24플러스', S928:'S24울트라',
    S731:'S25FE', S931:'S25', S936:'S25플러스', S937:'S25엣지', S938:'S25울트라',
    S741:'S26FE', S942:'S26', S947:'S26플러스', S948:'S26울트라',
    F741:'플립6', F956:'폴드6', F766:'플립7', F966:'폴드7', F776:'플립8', F971:'폴드8', F976:'폴드8울트라'
  };
  const IPHONE_KIND = { '':'', P:'프로', PR:'프로', PM:'프로맥스' };
  function modelNick(code) {
    const raw = str0(code).trim();
    if (!raw || raw === '유심개통') return raw;
    if (/^USEDPHONE\((5G|LTE)\)$/i.test(raw)) return '중고폰 ' + raw.match(/\((5G|LTE)\)/i)[1].toUpperCase();
    const capOf = (s) => { const m = String(s).match(/(?:^|[^0-9])(128|256|512|1T)(?:GB?|G)?(?:[-_][A-Z0-9]+)?$/i); return m ? (m[1].toUpperCase() === '1T' ? '1TB' : m[1] + 'GB') : ''; };
    const sam = raw.match(/^SM[-_]([ASMF]\d{3})[A-Z]{0,2}/i);
    if (sam) {
      const name = MODEL_NICK[sam[1].toUpperCase()];
      if (!name) return raw;
      const cap = capOf(raw.slice(sam[0].length));
      return cap ? name + ' ' + cap : name;
    }
    /* 2026-12-30 종훈 답: F971 폴드8, A176 버디5, AT-M140 스타일폴더2, M366 점프4, IPP16 아이폰16프로, A185 A18, A276 A27, A576 퀀텀7, S741 S26FE.
       IPPL16은 출고가 1,496,000(2024-09)이라 16플러스. 애플 A번호는 애플 공식 'iPhone 모델 식별' 표로 확인 */
    if (/^AT-M140[SL]$/i.test(raw)) return '스타일폴더2';
    if (/^AT-M120[SL]$/i.test(raw)) return '스타일폴더1';
    const air = raw.match(/^IPA_(\d+)G?B?$/i);   /* 종훈: IPA = 아이폰에어. Z2339K는 번호 그대로 */
    if (air) return '아이폰에어 ' + air[1] + 'GB';
    const ipp = raw.match(/^IPP(L)?(\d\d)_(\d+)/i);
    if (ipp) return '아이폰' + ipp[2] + (ipp[1] ? '플러스' : '프로') + ' ' + ipp[3] + 'GB';
    const APPLE_NO = { A3102:'아이폰15프로', A2633:'아이폰13', A2643:'아이폰13프로맥스', A2411:'아이폰12프로맥스' };
    const ano = raw.match(/^(A\d{4})-(\d+)$/);
    if (ano && APPLE_NO[ano[1]]) return APPLE_NO[ano[1]] + ' ' + ano[2] + 'GB';
    /* 아이폰: KT AIP / LG U+ UIP / SKT IP · iPhone_13_128GB */
    const ip = raw.match(/^(?:A|U)?IP(\d\d)(PM|PR|P)?[-_](\d+)/i) || raw.match(/^iPhone_(\d\d)()_(\d+)/i);
    if (ip) {
      const cap = ip[3] === '1' ? '1TB' : ip[3].replace(/GB?$/i, '') + 'GB';
      return '아이폰' + ip[1] + IPHONE_KIND[(ip[2] || '').toUpperCase()] + ' ' + cap;
    }
    return raw;
  }
  function adaptCustomer(r) {
    /* 2026-12-30 종훈: 제로노트 '비구매'(단말 없이 개통, 186건 모두 출고가·할부 0)는 '유심개통'으로 보여 준다 */
    const model = str0(r['개통모델']) === '비구매' ? '유심개통' : str0(r['개통모델']);
    const raw = str0(r.seller_raw), group = str0(r.seller_group) || '미지정';
    const badFee = num0(r['월정액']) <= 0 || num0(r['월정액']) === num0(r['할부원금']);
    const tableFee = badFee ? planFee(str0(r['통신사']), str0(r['요금제'])) : 0;
    return {
      id: String(r.id),
      고객명: str0(r['고객명']),
      연락처: str0(r.phone),
      고객번호: str0(r.customer_no),
      개통일: str0(r['개통일']),
      통신사: str0(r['통신사']),
      구분: '무선',
      상품구분: str0(r['상품구분']),
      가입유형: str0(r['가입유형']),
      개통모델: model,
      모델명: modelNick(model),            // 01 에 모델명 컬럼이 없어 개통모델(단말 코드)을 매장 이름 + 용량으로 보여 준다
      출고가: num0(r['출고가']),
      공시지원금: num0(r['공시지원금']),
      할인유형: str0(r['할인유형']),
      할부원금: num0(r['할부원금']),
      할부개월: num0(r['할부개월']),
      약정기간: ASSUMED_MONTHS,
      할부연율: ASSUMED_RATE,
      요금제: str0(r['요금제']),
      /* 2026-12-30 제로노트 내보내기부터 월정액 칸에 할부원금 값이 들어 있다(0 아닌 건 전부). 같으면 모르는 값으로 둔다 — 종훈 선택 */
      월정액: tableFee || (num0(r['월정액']) > 0 && num0(r['월정액']) === num0(r['할부원금']) ? 0 : num0(r['월정액'])),
      월정액출처: tableFee ? '요금제표' : '',
      /* 백업의 월정액 칸은 0 이거나 할부원금 복사값뿐이다(942건 중 맞는 값 0건, 12-30 확인) → 둘 다 '확인 필요' */
      월정액확인: badFee && !tableFee,
      월약정할인: num0(r['월약정할인']),
      변경요금제: str0(r['변경요금제']),
      변경등록일: str0(r['변경등록일']),
      복지할인: str0(r['복지할인']),
      선할인카드: str0(r['선할인카드']),
      청구할인카드: str0(r['청구할인카드']),
      결합유형: str0(r['결합유형']),
      휴대폰보험: str0(r['휴대폰보험']),
      부가서비스: str0(r['부가서비스']),
      거래처: str0(r['거래처']),
      판매자: raw ? (group !== raw ? `${raw} (${group})` : raw) : '미지정',
      seller_raw: raw,
      seller_group: group,
      일련번호: str0(r['일련번호']),
      기본리베이트: num0(r['기본리베이트']),
      추가정책: num0(r['추가정책']),
      중고폰회수: num0(r['중고폰회수']),
      차감정책: num0(r['차감정책']),
      번호이동수수료: num0(r['번호이동수수료']),
      기타추가: num0(r['기타추가']),
      가입비지원: num0(r['가입비지원']),
      usim지원: num0(r['usim지원']),
      위약금수납: num0(r['위약금수납']),
      추가공시지원: num0(r['추가공시지원']),
      추가지원금기록: str0(r['추가공시지원']).trim() !== '' && Number.isFinite(Number(r['추가공시지원'])),
      할부수납: num0(r['할부수납']),
      단말할부지원: num0(r['단말할부지원']),
      고객에게받은돈: num0(r['고객에게받은돈']),
      현금지원: num0(r['현금지원']),
      현금지원약속일: str0(r['현금지원약속일']),
      현금지원계좌: str0(r['현금지원계좌']),
      상담메모: str0(r['상담메모']),
      판매메모: str0(r['판매메모']),
      상태: '정상',
      선납금: 0
    };
  }
  function adaptSale(r) {
    const raw = str0(r.seller_raw), group = str0(r.seller_group) || '미지정';
    return {
      id: 's' + r['NO'],
      NO: num0(r['NO']),
      개통일: str0(r['개통일']),
      고객명: str0(r['고객명']),
      연락처: str0(r.phone),
      customer_no: str0(r.customer_no),
      상품: str0(r['상품']),
      통신사: str0(r['통신사']),
      거래처: str0(r['거래처']),
      모델명: str0(r['모델명']) === '비구매' ? '유심개통' : modelNick(r['모델명']),
      모델코드: str0(r['모델명']),
      가입유형: str0(r['가입유형']),
      할인유형: str0(r['할인유형']),
      신품여부: str0(r['신품여부']),
      상태: str0(r['상태']) || '정상',
      총수익: num0(r['총수익']), 리베이트SUM: num0(r['리베이트SUM']),
      고객지원: num0(r['고객지원']), VAT: num0(r['VAT']), 순이익: num0(r['순이익']),
      기본리베이트: num0(r['기본리베이트']), 추가정책: num0(r['추가정책']), 차감정책: num0(r['차감정책']),
      기타추가: num0(r['기타추가']), 번호이동수수료: num0(r['번호이동수수료']), 중고폰회수: num0(r['중고폰회수']),
      현금지원: num0(r['현금지원']), 고객에게받은돈: num0(r['고객에게받은돈']),
      seller_raw: raw, seller_group: group,
      판매자: raw ? (group !== raw ? `${group}` : raw) : '미지정',
      상담메모: str0(r['상담메모']), 판매메모: str0(r['판매메모'])
    };
  }
  /* 2026-12-30 유선(인터넷·TV) 판매는 01 고객관리(무선 가망고객)에 없고 02 판매수익에만 있다 → 고객 조회에 같이 넣는다 (종훈 요청) */
  function adaptWired(s) {
    const c = adaptCustomer({ ...s, '개통모델': s['모델명'], '요금제': s['개통요금제'] || '', '상품구분': '유선',
      '출고가': 0, '공시지원금': 0, '할부원금': 0, '할부개월': 0, '월정액': 0, '월약정할인': 0 });
    /* 상세에 보일 판매 내역(02 판매수익 칸 그대로). 순이익 = 총수익 − 고객지원 − VAT (제로노트 원본 45건 모두 맞음) */
    const sale = { 총수익: num0(s['총수익']), 리베이트SUM: num0(s['리베이트SUM']), 고객지원: num0(s['고객지원']),
      현금지원: num0(s['현금지원']), VAT: num0(s['VAT']), 순이익: num0(s['순이익']) };
    return { ...c, id: 'w' + s['NO'], 구분: '유선', 모델명: str0(s['모델명']), 상태: str0(s['상태']) || '정상', sale };
  }
  function adaptSettle(r) {
    return {
      id: 't' + r['NO'],
      NO: num0(r['NO']),
      거래처: str0(r['거래처']),
      hint: str0(r.vendor_owner_hint),
      통신사: str0(r['통신사']),
      개통일: str0(r['개통일']),
      고객명: str0(r['고객']),
      연락처: str0(r.phone),
      개통모델: str0(r['개통모델']),
      가입유형: str0(r['가입유형']),
      리베이트SUM: num0(r['리베이트SUM']),
      단말할부지원: num0(r['단말할부지원']),
      /* 2026-12-30 거래처 정산에서 빼는 선납 = 제로노트 '총선납금액'의 항목 합.
         유선(인터넷) 건은 백업의 총선납금액에 항목 없는 금액(매장이 내는 사은품 등)이 들어 있어
         그 칸을 그대로 쓰면 원본 거래처별정산보다 더 빠진다(12월 GS 유선 670,000). 항목 합은 원본 화면과 같다. */
      총선납: num0(r['가입비지원']) + num0(r['usim지원']) + num0(r['택배지원']) + num0(r['퀵비지원']) + num0(r['악세서리지원'])
        + num0(r['추가공시지원']) + num0(r['단말할부지원'])
        + (str0(r['위약금_정산반영']) === '반영' ? num0(r['위약금수납']) : 0)
        + (str0(r['할부수납_정산반영']) === '반영' ? num0(r['할부수납']) : 0)
        + (str0(r['선입금_정산반영']) === '반영' ? num0(r['거래처로선입금']) : 0),
      번이수수료: num0(r['번이수수료']),
      정산금액: num0(r['정산금액']),
      유선: false,
      상태: '정상'
    };
  }

  /* ---------- 실자료 도우미 ---------- */
  /* 거래처관리(10)의 부가세 산정기준 → 13.3(소득세) / 10(VAT). 고객 상세의 참고 순이익에만 쓴다 */
  function buildVendorVat(vendors) {
    const m = new Map();
    vendors.forEach((v) => {
      const rate = str0(v['부가세 산정기준']).includes('13.3') ? 133 : 10;
      m.set(str0(v['거래처']) + '|' + str0(v['통신사']), rate);
    });
    return m;
  }
  function friendlyError(err) {
    const code = err && (err.code || err.status);
    const msg = (err && err.message) || '';
    if (code === '42501' || code === 401 || code === 403 || /permission denied|JWT|not authorized/i.test(msg))
      return '종훈 계정 로그인 세션이 없거나 권한이 없어요. 다시 로그인해 주세요.';
    if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) return '서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.';
    return msg || '알 수 없는 오류';
  }
  /* ---------- 계산 ---------- */
  const won = (n) => (Number(n) || 0).toLocaleString('ko-KR') + '원';
  const num = (n) => (Number(n) || 0).toLocaleString('ko-KR');
  const digits = (s) => String(s || '').replace(/\D/g, '');

  const calc = window.YesCustomerBalance;
  function eligible(r) {
    return r.상태 === '정상' && r.구분 === '무선' && ['SKT','KT','LG U+'].includes(r.통신사)
      && ['공시지원금','공통지원금','선택약정'].includes(r.할인유형);
  }
  /* 선택약정인데 월정액을 모르면(월약정할인도 0) 반환금을 추정할 수 없다 */
  function needFee(r) {
    return r.할인유형 === '선택약정' && !!r.월정액확인 && !(r.월약정할인 > 0) && r.선약월할인 == null;
  }
  const feeText = (r) => r.월정액확인 ? '확인 필요' : won(r.월정액);
  function contract(r, today) {
    return (eligible(r) && calc && calc.term(r.개통일, r.약정기간, today)) || {left: Infinity};
  }

  /* 2026-12-30 개통일부터 기준일까지 쓴 날 (계산 칸 '사용일수'와 같은 셈: 기준일 당일은 빼고 센다) */
  function usedLabel(start, asOf) {
    const p = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') ? Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) : NaN;
    const d = Math.round((p(asOf) - p(start)) / 864e5);
    return !Number.isFinite(d) ? '' : d < 0 ? '개통 전' : d + '일 사용';
  }
  function contractInputs(r) {
    const plan = r.할인유형 === '선택약정';
    return {type:plan?'선택약정':'지원금', start:r.개통일, months:r.약정기간,
      carrier:plan?0:r.공시지원금, network:r.추가공시지원, principal:r.할부원금,
      rate:r.할부연율,count:r.할부개월,monthly:r.선약월할인 ?? (r.월약정할인>0?r.월약정할인:needFee(r)?null:Math.round(r.월정액*0.25))};
  }
  /* 2026-12-30 유선 상품 → 3년 약정 월 할인액(원, VAT 포함) = 무약정 월 요금 − 3년 약정 월 요금 (+ KT는 모뎀 임대료 무약정 4,400 − 3년 무료).
     약정할인만 넣었다(결합할인 제외). 상품명 끝의 '+'(TV 같이 가입)는 TV 요금제가 기록에 없어 인터넷 몫만 계산 — 종훈 요청('인터넷 뒤지면 원 요금 다 나와').
     출처(12-30 확인, 지금 요금이라 개통 때와 다를 수 있음): KT 상품 안내(product.kt.com 인터넷·와이드·와이파이), SK브로드밴드 T world 상품 페이지(공식),
     LG U+ 와이파이기본은 공식 페이지에 3년 요금만 있어 무약정은 요금 비교 글(LG 공식 기준 옮긴 것). 못 찾은 상품은 비워 둔다(직접 입력). */
  const WIRED_FEE = {
    KT: { '인터넷 베이직': 17600, '인터넷 베이직 와이드': 32450, '인터넷 베이직 와이파이': 25300, '인터넷 슬림 와이파이': 29700 },
    SKT: { '광랜인터넷 와이파이': 23100, '기가라이트인터넷 와이파이': 25300, '기가인터넷 와이파이': 25300 },
    'LG U+': { '와이파이기본 광랜 안심 100M': 20900, '와이파이기본 기가Slim안심 500M': 23100, '와이파이기본_기가 안심 1G': 26400 }
  };
  const wiredFee = (telco, model) => {
    const t = telco === 'SK브로드밴드' || telco === 'SKB' ? 'SKT' : telco;
    return (WIRED_FEE[t] || {})[str0(model).replace(/\s*\+\s*$/, '').trim()] || null;
  };
  window.YesWiredFee = wiredFee; /* 테스트용 */
  /* 2026-12-30 유선 해지 예상액 — 지원한 금액은 판매수익(02)의 고객지원(종훈 '배포'), 3년 약정 가정 */
  function wiredCalc(r, date, over) {
    return calc && calc.wired && calc.wired({telco:r.통신사, start:r.개통일, years:3, monthly:wiredFee(r.통신사, r.모델명), gift:(r.sale && r.sale.고객지원) || r.현금지원, ...(over||{})}, date);
  }
  function mountWired(box, r, today, esc, field, options) {
    box.innerHTML = `<div class="cb-head"><h3>예상 해지 비용</h3></div>
      <div data-output aria-live="polite"></div>
      <div class="cb-bar"><label>기준일 ${dateBox(`<input type="date" name="asOf" aria-label="계산 기준일" value="${esc(options.date)}">`, options.date)}</label></div>
      <details class="cb-edit" open><summary>계산 조건</summary>
        <div class="cb-inputs">
          <label>약정기간<select name="years"><option value="3">3년</option><option value="2">2년</option><option value="1">1년</option></select></label>
          <label>월 할인액 (요금+장비, 원)<input type="number" name="monthly" min="0" max="999999" value="${esc(wiredFee(r.통신사, r.모델명) ?? '')}" placeholder="모르면 비워 두기" inputmode="numeric"></label>
          <label>지원한 금액 (원)<input type="number" name="gift" min="0" max="999999999" value="${esc((r.sale && r.sale.고객지원) || r.현금지원)}" inputmode="numeric"></label>
        </div>
      </details>
      <details><summary>계산 기준 · 출처</summary>
        <p><b>할인반환금</b> = 지금까지 받은 할인 총액 × 남은 일수 ÷ (약정일수 − 기준일수). 기준일수 전에 해지하면 할인 총액 전액. KT는 180일(KT 초고속인터넷 약관 주요설명서 2023-09, 2023-09-08 이후 가입), SK브로드밴드·LG U+는 240일로 추정(공식 문서 못 찾음).</p>
        <p><b>사은품 반환</b>: KT는 1년 안에 해지하면 사은품 × (365 − 쓴 날) ÷ 365 (같은 KT 설명서). SK·LG U+는 업계 안내의 경과일 구간표(90일까지 100% → 361일부터 0%)로 추정. 계약서에 경품으로 적힌 금액일 때만 해당돼요.</p>
        <p>설치비 할인 반환·장비 미반납 변상금·결합 해지 할인반환은 빠져 있어요. 최종 금액은 통신사에서 확인하세요.</p>
      </details>`;
    const el = n => box.querySelector(`[name="${n}"]`), out = box.querySelector('[data-output]');
    function render() {
      const mv = el('monthly').value === '' ? null : el('monthly').valueAsNumber;
      const w = wiredCalc(r, el('asOf').value, {years:Number(el('years').value), monthly:mv, gift:el('gift').valueAsNumber || 0});
      if (!w) { out.textContent = '개통일 이후 날짜와 금액을 확인하세요.'; return; }
      out.innerHTML = `<div class="cb-total"><span>${el('asOf').value===today?'오늘':esc(el('asOf').value)} 예상 합계</span><b>${won(w.total)}</b></div>
        <dl class="cu-grid cb-key">
          ${field('지원한 금액',won(w.gift))}
          ${field('사은품 반환',w.giftBack==null?'기준 못 찾음':won(w.giftBack))}
          ${field('할인반환금',w.refund==null?(w.known?'월 할인액 넣으면 계산':'기준 못 찾음'):won(w.refund))}
          ${field('약정 만료',(w.left>0?'D-'+num(w.left)+' · ':'만료됨 · ')+w.end)}
        </dl>
        <p>${num(Math.min(w.used,w.days))}일 사용${w.discount!=null?' · ':''}${w.discount!=null?'받은 할인 '+won(w.discount):''}</p>`;
    }
    box.addEventListener('input', render);
    render();
  }
  // 추가지원금은 원금과 예상 위약금을 구분하고, 합계 포함 여부와 무관하게 표시한다.
  function supportNote(amount, estimate, include) {
    const known = Number.isSafeInteger(amount) && amount >= 0;
    const calculated = known && Number.isSafeInteger(estimate) && estimate >= 0;
    const value = !calculated ? '확인 필요' : amount ? '추정 ' + won(estimate) : '0원';
    const info = [known ? '지원금 ' + won(amount) : '지원금 미기재',
      amount > 0 ? '산식 미확정' : '', calculated ? (include ? '합계 포함' : '합계 제외') : ''].filter(Boolean);
    /* 2026-12-30 종훈: 금액이 커서 눈에 띄게 — 추정액이 있으면 테두리 상자·큰 글씨(합계 포함 여부는 그대로)
       뮤즈 #673(종훈 '다 해'): 큰 숫자가 합계에 든 걸로 오해하지 않게 '합계 제외/포함'은 제목 옆 배지로, 숫자 앞 '추정'은 따로 또렷하게 */
    const strong = calculated && amount > 0 && estimate > 0;
    if (strong) return `<div class="cu-support-note is-strong"><span>추가지원금 위약금 <em class="cu-sum-tag${include ? ' is-in' : ''}">${include ? '합계 포함' : '합계 제외'}</em></span>
      <span class="cu-support-info">${info.filter((t) => !/^합계/.test(t)).join(' · ')}</span><b><small>추정</small>${won(estimate)}</b></div>`;
    return `<div class="cu-support-note"><span>추가지원금 위약금</span>
      <span class="cu-support-info">${info.join(' · ')}</span><b>${value}</b></div>`;
  }
  function mountBalance(box, r, today, esc, field, options) {
    if (r.구분 === '유선') return mountWired(box, r, today, esc, field, options);
    if (!eligible(r) || !calc || !calc.term(r.개통일, r.약정기간, today)) {
      /* 2026-12-30 종훈: 위약금 없는 알뜰폰은 '계산 제외'·추가지원금 줄 없이 빈칸 */
      box.textContent = !eligible(r) ? '' : ![12,24].includes(r.약정기간) ? '약정기간 확인 필요' : '계산 제외';
      if (eligible(r) || r.추가공시지원 > 0) box.insertAdjacentHTML('beforeend',supportNote(r.추가지원금기록 ? r.추가공시지원 : null));
      return;
    }
    const plan = r.할인유형 === '선택약정';
    const input = (name,label,value,max=999999999,step=1) =>
      `<label>${label}<input type="number" name="${name}" value="${esc(value ?? '')}" min="0" max="${max}" step="${step}" placeholder="자동" inputmode="${step===1?'numeric':'decimal'}"></label>`;
    box.innerHTML = `<div class="cb-head"><h3>예상 교체 비용</h3></div>
      <div data-output aria-live="polite"></div>
      <div class="cb-bar">
        <label>기준일 ${dateBox(`<input type="date" name="asOf" aria-label="계산 기준일" value="${esc(options.date)}">`, options.date)}</label>
        <button type="button" data-jump="today">오늘</button>
        <button type="button" data-jump="first">반환율 감소일</button>
        <button type="button" data-jump="end">약정 만료</button>
      </div>
      <div data-more></div>
      <details class="cb-edit"><summary>계산 조건 바꿔 보기</summary>
        <div class="cb-inputs">
          <label>개통일${dateBox(`<input name="start" type="date" value="${esc(r.개통일)}">`, r.개통일)}</label>
          <label>약정 종류<select name="kind"><option>지원금</option><option ${plan?'selected':''}>선택약정</option></select></label>
          <label>약정기간<select name="months"><option value="24">24개월 · 730일</option><option value="12" ${r.약정기간===12?'selected':''}>12개월 · 365일</option></select></label>
          ${input('carrier','이통사 지원금 (원)',r.공시지원금)}
          ${input('network','추가지원금 (원)',r.추가공시지원)}
          ${input('fee','월정액 (원)',r.월정액확인?'':r.월정액)}
          ${input('monthly','선약 월 할인액 (원)',contractInputs(r).monthly)}
          ${input('principal','할부원금 (원)',r.할부원금)}
          ${input('count','할부개월 (일시불 0)',r.할부개월,60)}
          ${input('rate','연 할부율 (%)',r.할부연율,30,0.01)}
          ${input('paid','납부한 회차 (선택)','',60)}
          ${input('accrued','선약 누적 할인액 (원, 선택)','')}
        </div>
        <label class="cb-check"><input type="checkbox" name="include" ${options.include?'checked':''}> 추가지원금 위약금 합계에 포함</label>
        <button type="button" data-reset>처음 조건으로 초기화</button>
      </details>
      <details class="cb-schedule"><summary>월별 잔액 · 위약금 표</summary><div data-schedule></div></details>
      <details><summary>계산 기준 · 주의사항</summary>
        <p>이통사 지원금은 180일까지 전액, 이후에는 지원금 × 잔여일수 ÷ (전체 약정일수 − 180)으로 계산해요. 추가지원금 위약금은 산식이 확정되지 않아 같은 방식으로 추정해요. 기본 합계에서는 제외하고, ‘합계에 포함’을 선택하면 추정액을 더해요.</p>
        <p>선택약정은 24개월이면 180일, 12개월이면 90일까지 누적 할인액 전액이에요. 이후 누적액에 잔여일수 ÷ (약정일수 − 해당 기준일수)를 곱해요. 누적 할인액은 초기에 늘 수 있어요.</p>
        <p>선약 월 할인액 기본값은 월정액의 25%예요. ${options.method==='cycle'?'개통일 기준으로 지난 개월 수에 남은 구간의 일수 비율을 더해요. 월말은 해당 월 마지막 날로 보정해요.':'달력 월별로 사용일수를 해당 월 일수로 나눠 합쳐요.'} 실제 할인 누계가 있으면 직접 입력하세요. 요금제 변경, 정지, 유예, 특약은 자동 반영되지 않아요.</p>
        <p>할부는 개통 다음 달 같은 날(없으면 월말)부터 원리금 균등 납부로 가정해요. 무이자는 연 0%를 입력하세요. 잔액은 미래 이자를 뺀 원금이에요. 실제 납부일과 반올림 방식에 따라 다를 수 있어요.</p>
        <p>제로노트 고객관리(01)에는 약정기간·할부 이율이 없어 <b>24개월·연 5.9%</b>로 가정했어요. 다르면 '계산 조건 바꿔 보기'에서 바꿔 주세요.</p>\n        <p>일반 무선 해지 기준이며 요금제 변경 차액정산은 제외해요. 최종 금액은 통신사에서 확인하세요.</p>
      </details>`;
    if (needFee(r)) {
      box.querySelector('.cb-head').insertAdjacentHTML('afterend', '<p class="cb-warn">월정액 확인 필요 · 아래 계산 조건에 입력</p>');
      box.querySelector('.cb-edit').open = true;
    }
    const el = name => box.querySelector(`[name="${name}"]`);
    const out = box.querySelector('[data-output]');
    const more = box.querySelector('[data-more]');
    const schedule = box.querySelector('[data-schedule]');
    const detail = box.querySelector('.cb-schedule');
    const optional = k => el(k).value === '' && !el(k).validity.badInput ? undefined : el(k).valueAsNumber;
    let params;
    let supportEntered = r.추가지원금기록;
    function showSchedule() {
      if (!detail.open || !params) return;
      const p = params;
      const rows = new Set([p.start,calc.plus(p.start,p.months===12?90:180),calc.plus(p.start,p.months===12?91:181),calc.plus(p.start,p.months===12?365:730)]);
      for(let i=1;i<=Math.max(p.months,p.count);i++) rows.add(calc.anniversary(p.start,i));
      schedule.innerHTML = `<p>개통일 기준 자동 계산 · 직접 입력한 납부 회차와 누적 할인액은 제외 (원)</p>
        <div class="cb-scroll"><table><thead><tr><th>기준일</th><th>납부</th><th>잔여원금</th><th>반환금</th><th>합계</th></tr></thead>
        <tbody>${[...rows].sort().map(d=>{
          const c = calc.calculate(p,d);
          return `<tr><td><button type="button" data-jump="${d}">${d.slice(2).replaceAll('-','.')}</button></td><td>${c.installment.paid}회</td><td>${num(c.installment.balance)}</td><td>${num(c.total-c.installment.balance)}</td><td>${num(c.total)}</td></tr>`;
        }).join('')}</tbody></table></div>`;
    }
    function render() {
      const isPlan = el('kind').value === '선택약정';
      el('months').disabled = !isPlan;
      if (!isPlan) el('months').value = '24';
      el('fee').parentElement.hidden = !isPlan;
      for (const k of ['accrued','monthly','carrier']) {
        el(k).disabled = k==='carrier' ? isPlan : !isPlan;
        el(k).parentElement.hidden = el(k).disabled;
      }
      const n = k => el(k).valueAsNumber;
      const p = {type:el('kind').value, start:el('start').value, months:Number(el('months').value),
        principal:n('principal'), count:n('count'), rate:n('rate'), carrier:isPlan?0:n('carrier'),
        monthly:isPlan?n('monthly'):0, network:n('network'), includeNetwork:el('include').checked, method:options.method};
      const amount = supportEntered || p.network !== 0 ? p.network : null;
      const date = el('asOf').value;
      const c = calc.calculate(p,date,{paid:optional('paid'),accrued:isPlan?optional('accrued'):undefined});
      params = c ? p : null;
      schedule.textContent = '';
      /* 지금 어느 날짜로 보고 있는지 버튼에 표시 */
      const at = calc.term(p.start, p.months, date);
      const marks = {today, first: at && calc.plus(p.start, at.hold+1), end: at && at.end};
      box.querySelectorAll('.cb-bar [data-jump]').forEach(b=>b.setAttribute('aria-pressed',String(marks[b.dataset.jump]===date)));
      if (!c) {
        more.textContent = '';
        out.textContent = date < p.start ? '개통일 이후 날짜를 선택하세요.' : '날짜·금액·할부개월과 납부 회차를 확인하세요. 할부원금이 있으면 할부개월이 필요해요.';
        out.insertAdjacentHTML('beforeend',supportNote(amount));
        return;
      }
      const a = c.installment;
      const first = calc.plus(p.start,c.hold+1);
      const phase = c.left <= 0 ? '약정 만료' : c.used<=c.hold ?
        (isPlan?'누적 할인액 전액':'이통사 지원금 전액') + ' · '+first+'부터 반환율 감소' :
        '잔여 비율 '+(100*c.left/(c.days-c.hold)).toFixed(1)+'% 적용';
      const moreOpen = !!more.querySelector('details')?.open;   // 기준일을 바꿔도 펼친 상태 유지
      const back = isPlan ? '선택약정 반환금' : '공시지원금 위약금';
      out.innerHTML = `<div class="cb-total"><span>${date===today?'오늘':esc(date)} 예상 합계</span><b>${won(c.total)}</b></div>
        ${supportNote(amount,c.network,p.includeNetwork)}
        <dl class="cu-grid cb-key">
          ${field('잔여 할부금',won(a.balance))}
          ${field(back,won(c.carrier+c.refund))}
          ${field('약정 만료',(c.left>0?'D-'+num(c.left)+' · ':'만료됨 · ')+c.end)}
        </dl>
        <p>${p.type} ${p.months}개월 · ${phase}</p>`;
      more.innerHTML = `<details${moreOpen?' open':''}><summary>납부 회차 · 사용일수</summary><dl class="cu-grid">
          ${field('사용일수',num(c.used)+'일')}
          ${field('잔여일수',num(Math.max(0,c.left))+'일')}
          ${field('납부 / 전체',p.principal ? a.paid+' / '+p.count+'회' : '할부 없음')}
          ${field('월 납부액 (이자 포함)',won(a.remaining?a.payment:0))}
          ${field(back,won(c.carrier+c.refund))}
          ${field(isPlan?'선약 누적 할인액':'이통사 지원금',won(isPlan?c.accrued:p.carrier))}
        </dl>
        <p>${p.principal?'연 '+p.rate+'% · '+a.remaining+'회 남음 · ':''}${optional('paid')!=null||(isPlan&&optional('accrued')!=null)?'직접 입력 반영':'자동 추정'}${isPlan?(options.method==='cycle'?' · 개통일 기준 추정':' · 달력 월 기준 추정'):''}</p></details>`;
      showSchedule();
    }
    function resetActual() { el('paid').value = ''; el('accrued').value = ''; }
    box.addEventListener('input', e=>{
      if (e.target.name === 'network') supportEntered = true;
      if (e.target.name === 'fee' && el('fee').value !== '' && !el('fee').validity.badInput) el('monthly').value = Math.round(el('fee').valueAsNumber * 0.25);
      if (!['paid','accrued','include'].includes(e.target.name)) resetActual();
      render();
    });
    detail.addEventListener('toggle',showSchedule);
    box.onclick = e=>{
      if (e.target.closest('[data-reset]')) {
        const context = box.querySelectorAll('.cu-memo,.cu-history');
        const fresh = box.cloneNode(false);
        box.replaceWith(fresh);
        mountBalance(fresh,r,today,esc,field,options);
        fresh.querySelector('[data-output]')?.after(...context);
        return;
      }
      const b = e.target.closest('[data-jump]');
      if(!b) return;
      const j = b.dataset.jump;
      const t = calc.term(el('start').value, Number(el('months').value),today);
      if (!t) return;
      el('asOf').value = j==='today'?today:j==='first'?calc.plus(el('start').value,t.hold+1):j==='end'?t.end:j;
      syncYmd(el('asOf'));
      resetActual();
      if (detail.contains(b)) detail.open=false;
      render();
      if (j!=='today') box.scrollIntoView({block:'nearest'});
    };
    render();
  }

  /* ---------- 화면 ---------- */
  function create(opts) {
    const host = opts.host, row = opts.row;
    const esc = opts.esc || ((s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
    let today = opts.today ? opts.today() : ymd(new Date());
    const st = { tab: 'find', q: '', soon: false, month: '', seller: DEFAULT_SELLER, settleSeller: '전체', telco: '', vendor: '', openId: '', more: false };

    /* 실자료 상태 — 화면 인스턴스마다 따로 가진다 */
    const data = { customers: [], sales: [], settle: [], vendors: [] };
    let vendorVat = new Map();
    let loadState = 'idle';   // idle · loading · ready · error
    let loadError = '';
    let backupDay = BACKUP_DAY;   // 불러온 행의 최신 source_snapshot (없으면 BACKUP_DAY)
    const vatRate = (r) => vendorVat.get(str0(r.거래처) + '|' + str0(r.통신사)) ?? 10;
    function latestMonth() {
      let m = '';
      for (const r of data.sales) if (r.개통일 && r.개통일.slice(0, 7) > m) m = r.개통일.slice(0, 7);
      if (!m) for (const r of data.settle) if (r.개통일 && r.개통일.slice(0, 7) > m) m = r.개통일.slice(0, 7);
      return m || backupDay.slice(0, 7);
    }
    function latestOpened() {
      let d = '';
      for (const r of data.customers) if (r.개통일 > d) d = r.개통일;
      return d;
    }
    function money(r) {
      const rebate = r.기본리베이트 + r.추가정책 + r.중고폰회수 + r.차감정책 + r.기타추가;
      const support = r.가입비지원 + r.usim지원 + r.위약금수납 + r.추가공시지원 + r.할부수납 + r.단말할부지원 + r.현금지원 - r.고객에게받은돈;
      const margin = rebate - support;
      const v = vatRate(r);
      const vat = Math.max(0, Math.round(v === 133 ? margin * 0.133 : margin / 11));
      return { rebate, support, margin, vat, net: margin - vat, port: Math.abs(r.번호이동수수료), prepaid: Math.abs(r.선납금) };
    }

    const filters = {date:today,metric:'total',limit:'',include:false,method:'cycle'};
    const deposits = new Map();
    let loadEpoch = 0, ledgerFilter = 'all', draftAvailable = false;
    // 고객 원장·연락처는 저장하지 않는다. 같은 계정, 같은 탭에서만 정산 입력 복원.
    function restoreDraft() {
      const account = opts.account?.();
      if (!account || !opts.draftKey) return;
      try {
        const raw = window.sessionStorage.getItem(opts.draftKey);
        draftAvailable = true;
        if (!raw) return;
        const draft = JSON.parse(raw);
        if (draft?.account !== account || !Array.isArray(draft.rows)) {
          window.sessionStorage.removeItem(opts.draftKey);
          return;
        }
        for (const item of draft.rows) {
          if (!Array.isArray(item)) continue;
          const [key, v] = item;
          if (typeof key === 'string' && typeof v?.gr === 'string' && typeof v.received === 'string')
            deposits.set(key, {gr:v.gr, received:v.received});
        }
        if (deposits.size && /^\d{4}-(0[1-9]|1[0-2])$/.test(draft.month) && SELLERS.includes(draft.seller)) {
          st.month = draft.month;
          st.settleSeller = draft.seller;
          if (SELLERS.includes(draft.salesSeller)) st.seller = draft.salesSeller;
        }
      } catch (_) { draftAvailable = false; }
    }
    function saveDeposit(key, record) {
      if (record.gr.trim() || record.received.trim()) deposits.set(key,record);
      else deposits.delete(key);
      persistDraft();
    }
    function persistDraft() {
      const account = opts.account?.();
      if (!account || !opts.draftKey) return;
      try {
        if (!deposits.size) window.sessionStorage.removeItem(opts.draftKey);
        else window.sessionStorage.setItem(opts.draftKey,JSON.stringify({
          account, month:st.month, seller:st.settleSeller, salesSeller:st.seller, rows:[...deposits]
        }));
        draftAvailable = true;
      } catch (_) {
        draftAvailable = false;
        try { window.sessionStorage.removeItem(opts.draftKey); } catch (_) {}
      }
    }
    /* 2026-12-30 뮤즈 #634: 탭 숫자가 무엇을 세는지 — 판매수익·정산은 고른 달 기준이라 달을 붙인다 */
    const mon = () => st.month ? Number(st.month.slice(5, 7)) + '월' : '';
    function paintRow() {
      const ready = loadState === 'ready';
      const tabs = [
        { k: 'find', l: '고객 조회', n: ready ? data.customers.length + '건' : '…', t: '전체 개통 기록 (무선 고객관리 + 유선 판매)' },
        { k: 'sales', l: '판매수익', n: ready ? mon() + ' ' + monthRows().length + '건' : '…', t: '고른 달·판매자의 판매 건수' },
        { k: 'settle', l: '거래처별정산', n: ready ? mon() + ' ' + settleGroups().length + '곳' : '…', t: '고른 달의 거래처·통신사 묶음 수' }
      ];
      row.innerHTML = `<div class="ln-filters cu-tabs" role="tablist" aria-label="고객관리">${tabs.map((t) =>
        `<button type="button" class="ln-filter${st.tab === t.k ? ' active' : ''}" data-cu-tab="${t.k}" role="tab" aria-selected="${st.tab === t.k}" title="${esc(t.t)}">${esc(t.l)}</button>`).join('')}</div>`;
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(stickNav);
    }

    /* 2026-12-30 뮤즈 #666: 스크롤하면 고객 조회·판매수익·거래처별정산 탭 줄이 상단바 밑에 반쯤 가려졌다.
       메뉴 묶음(#tabs)을 음수 top 으로 붙여 메뉴 그리드는 위로 지나가고 탭 줄만 상단바 바로 밑에 남게 한다(CSS :has 와 짝).
       검색칸은 그 탭 줄 바로 밑에 붙는다 — 높이가 폰·PC 가 달라서 재서 넣는다 */
    function stickNav() {
      const bar = document.querySelector('.topbar');
      const nav = row && row.closest ? row.closest('#tabs') : null;
      const tb = bar ? bar.offsetHeight : 0;
      if (!nav || !row || row.hidden || !row.getBoundingClientRect) {
        if (host.style) host.style.setProperty('--cu-top', tb + 'px');
        return;
      }
      const n = nav.getBoundingClientRect(), r = row.getBoundingClientRect();
      nav.style.setProperty('--cu-nav-top', Math.round(tb - (r.top - n.top)) + 'px');
      if (host.style) host.style.setProperty('--cu-top', Math.round(tb + (n.bottom - r.top)) + 'px');
    }
    if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('resize', () => stickNav());
    /* 제로노트 실자료 머리말 — 무엇을 보고 있는지(백업 기준일) 한 줄 */
    function banner(kind) {
      const n = kind === 'sales' ? data.sales.length : kind === 'settle' ? data.settle.length : data.customers.length;
      const label = kind === 'sales' ? '판매수익' : kind === 'settle' ? '판매정산' : '고객';
      const extra = !kind || kind === 'find' ? (data.wired ? ` (유선 ${data.wired}건 포함)` : '') : '';
      const last = latestOpened();
      /* 2026-12-30 종훈 "쓸데없는 멘트 빼줘 · 심플하게": 머리말 줄은 안 보인다(건수는 탭에 있음) */
      void n; void label; void extra; void last;
      return '';
    }

    /* 불러오기 전·실패 화면 (세션이 없거나 RLS 에 막히면 여기서 멈춘다) */
    function stateHtml() {
      if (!opts.load) return '<p class="cu-empty">체험 화면에서는 제로노트 실자료를 열 수 없어요. 로그인한 실제 게시판에서 열어 주세요.</p>';
      if (loadState === 'idle' || loadState === 'loading') return '<p class="cu-empty cu-loading">제로노트 실자료를 불러오는 중…</p>';
      if (loadState === 'error') return `<p class="cu-empty cu-load-error">제로노트 실자료를 불러오지 못했어요.<br><span class="cu-sub">${esc(loadError)}</span><br><button type="button" class="ln-btn" data-cu-retry>다시 시도</button></p>`;
      return '';
    }
    function ensureLoad() {
      if (loadState !== 'idle' || !opts.load) return;
      const epoch = loadEpoch;
      loadState = 'loading'; loadError = '';
      Promise.resolve().then(() => opts.load()).then((raw) => {
        if (epoch !== loadEpoch) return;
        restoreDraft();
        backupDay = latestSnapshot(raw && raw.customers, raw && raw.sales, raw && raw.settle, raw && raw.vendors);
        const wiredRows = ((raw && raw.sales) || []).filter((x) => str0(x['상품']) === '유선').map(adaptWired);
        data.wired = wiredRows.length;
        data.customers = ((raw && raw.customers) || []).map(adaptCustomer).concat(wiredRows);
        markReopen(data.customers);
        data.sales = ((raw && raw.sales) || []).map(adaptSale);
        data.settle = ((raw && raw.settle) || []).map(adaptSettle);
        /* 정산리스트(03)에는 유선/무선 칸이 없다 → 판매수익(02)의 유선 상품 모델명으로 가른다(겹치는 모델명 없음) */
        const wired = new Set(data.sales.filter((r) => r.상품 === '유선').map((r) => r.모델코드 || r.모델명).filter(Boolean));
        data.settle.forEach((r) => { r.유선 = wired.has(r.개통모델); });
        /* 2026-12-30 종훈: 판매자 = 실제 판 사람(판매수익 02의 판매자). 'PSM(명국)' 거래처는 종훈이 명국 쪽 거래처로 판 것이라
           거래처 이름으로 판매자를 정하면 안 된다. 거래처·개통일·고객명이 같은 판매수익 건의 판매자를 붙이고,
           짝이 없거나 판매자가 둘 이상이면 거래처 기준(정재완 거래처만 정재완, 나머지는 이종훈)으로 둔다. */
        const sellerOf = new Map();
        for (const r of data.sales) {
          const k = r.거래처 + '|' + r.개통일 + '|' + r.고객명;
          const g = r.seller_group || '미지정';
          sellerOf.set(k, sellerOf.has(k) && sellerOf.get(k) !== g ? '' : g);
        }
        data.settle.forEach((r) => {
          const g = sellerOf.get(r.거래처 + '|' + r.개통일 + '|' + r.고객명);
          r.판매자매칭 = !!g;
          r.판매자 = g || (r.hint === '정재완' ? '정재완' : '이종훈');
        });
        data.vendors = (raw && raw.vendors) || [];
        vendorVat = buildVendorVat(data.vendors);
        loadState = 'ready';
        render();
      }).catch((err) => { if (epoch !== loadEpoch) return; loadState = 'error'; loadError = friendlyError(err); render(); });
    }

    /* --- 고객 조회 --- */
    /* 2026-12-29 검색 고침: 띄어쓰기로 나눈 낱말이 모두 맞아야 나오고(순서 상관없음), 띄어쓰기·하이픈은 무시한다.
       숫자 3자리 이상은 연락처·고객번호도 본다 — '1074'·'0000-1074'·'01000001074' 다 같은 번호. */
    const squash = (t) => String(t || '').toLowerCase().replace(/[\s\-_.()·]/g, '');
    /* 2026-12-30 판매자 칸은 검색에서 뺐다 — 실자료는 판매자가 거의 다 이종훈이라 '이종훈' 검색에 고객 대부분이 걸렸다. */
    /* 2026-12-30 초성 검색: 'ㅇㅈㅎ' 처럼 자음만 쳐도, 한글 자판으로 치는 중('이ㅈ')에도 이름이 걸린다 */
    const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
    const choOf = (ch) => { const c = ch.charCodeAt(0) - 0xAC00; return c >= 0 && c < 11172 ? CHO[Math.floor(c / 588)] : ch; };
    function jamoMatch(name, q) {
      if (!/[ㄱ-ㅎ]/.test(q) || q.length > name.length) return false;
      for (let i = 0; i + q.length <= name.length; i++) {
        let ok = true;
        for (let j = 0; j < q.length && ok; j++) {
          const a = name[i + j], b = q[j];
          ok = /[ㄱ-ㅎ]/.test(b) ? choOf(a) === b : a === b;
        }
        if (ok) return true;
      }
      return false;
    }
    /* 2027-01-01 종훈 '1~4번만'(3,507건으로 느려짐) 4번: 검색에 쓰는 글자는 줄마다 한 번만 만들어 둔다 — 한 글자 칠 때마다 전체를 다시 정리하지 않게 */
    const searchIdx = new WeakMap();
    function searchOf(r) {
      let x = searchIdx.get(r);
      if (x) return x;
      /* 2026-12-31 종훈 '4.해줘': 개통일·상담메모·판매메모·상품구분도 검색 대상에 넣는다.
         개통일은 '2026-12-31'·'20261231'·'12-31' 모두 squash 뒤 같은 글자라 다 걸린다. */
      const rawNo = digits(r['고객번호']);
      x = { text: squash([r.고객명, r.구분, r.통신사, r.개통모델, r.모델명, r.요금제, r.변경요금제, r.거래처, r.가입유형, r.상태,
        r.상품구분, r.개통일, r.상담메모, r.판매메모].join(' ')), name: squash(r.고객명), tel: digits(r.연락처), rawNo,
        customerNo: rawNo.length === 5 ? '0' + rawNo : rawNo };   // 원본에서 앞자리 0이 빠진 5자리 번호
      searchIdx.set(r, x);
      return x;
    }
    function rowMatches(r, tokens) {
      const { text, name, tel, rawNo, customerNo } = searchOf(r);
      return tokens.every((tk) => {
        const q = squash(tk);
        if (text.includes(q) || jamoMatch(name, q)) return true;
        const d = digits(tk);
        return d.length >= 3 && d.length === tk.replace(/[\s\-]/g, '').length && (tel.includes(d) || customerNo.startsWith(d) || rawNo.startsWith(d));
      });
    }
    function findRows(all) {
      const tokens = st.q.trim().split(/\s+/).filter(Boolean);
      let list = data.customers.slice();
      if (tokens.length) {
        const whole = squash(st.q);
        list = list.filter((r) => rowMatches(r, tokens) || (tokens.length > 1 && rowMatches(r, [whole])));
      }
      if (st.soon && !all) list = list.filter(isSoon);
      return list.sort((a, b) => (a.개통일 < b.개통일 ? 1 : a.개통일 > b.개통일 ? -1 : 0));
    }
    /* 검색칸은 한 번만 만들고 결과 부분만 다시 그린다.
       (예전엔 글자 칠 때마다 검색칸까지 새로 만들어서, 폰 한글 자판에서 조합 중인 글자가 끊기고 검색이 안 됐다) */
    /* 개통 기록별로 선택한다. 동명이인, 같은 번호의 이전 개통, 고객번호 누락 모두 구별. */
    const desktop = window.matchMedia?.('(min-width: 901px)');
    let selectedId = '', tableView = false;
    desktop?.addEventListener('change', () => {
      if (st.tab === 'find' && host.querySelector('#cu-q')) renderFind();
    });

    /* 2026-12-30 종훈: 같은 이름 + 같은 번호로 새로 개통한 기록이 있으면 예전 기록에 '재개통 · 새 개통일' 표시.
       번호만으로 묶으면 가족·명의 변경(5묶음)까지 섞여서 이름+번호로 본다. 무선·유선은 따로(유선이 무선을 덮지 않게).
       같은 날 두 건이면 순서를 몰라 표시하지 않는다. 예전 기록은 약정 만료 60일 목록에서 빼고 금액은 흐리게(참고). */
    function markReopen(rows) {
      const groups = new Map();
      for (const r of rows) {
        const tel = digits(r.연락처);
        if (!tel || !r.고객명 || !r.개통일) continue;
        const key = r.구분 + '|' + r.고객명.replace(/\s+/g, '') + '|' + tel;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(r);
      }
      for (const list of groups.values()) {
        if (list.length < 2) continue;
        list.sort((a, b) => a.개통일 < b.개통일 ? -1 : a.개통일 > b.개통일 ? 1 : 0);
        list.forEach((r, i) => {
          const next = list.slice(i + 1).find((x) => x.개통일 > r.개통일);
          if (next) { r.재개통 = next.개통일; r.새개통 = next.id; }
        });
      }
    }
    /* 2026-12-30 종훈 A안: '재개통' → '지난 개통'. 목록은 빗금·흐리게 + 테두리 꼬리표, 상세 맨 위에 어두운 안내 줄 + 새 개통 보기 */
    const reTag = (r) => r.재개통 ? `<span class="cu-re" title="같은 이름·번호로 ${esc(r.재개통)}에 새로 개통한 기록이 있어요">지난 개통</span>` : '';
    const oldBar = (r) => r.재개통 ? `<p class="cu-old-bar"><span>지난 개통 · 지금 쓰는 회선 아님 (${esc(r.재개통.slice(2))} 새로 개통)</span>${r.새개통?`<button type="button" class="cu-link" data-cu-open="${esc(r.새개통)}">새 개통 보기 <span aria-hidden="true">›</span></button>`:''}</p>` : '';
    function statusTag(r) {
      return (r.상태 === '정상' ? '' :
        `<span class="cu-st is-${r.상태 === '취소' ? 'cancel' : 'back'}">${esc(r.상태)}</span>`) + reTag(r);
    }
    function unavailable(r) {
      /* 2026-12-30 종훈: 알뜰폰 무약정처럼 위약금이 없는 건은 '계산 제외' 대신 빈칸 */
      if (!eligible(r)) return r.구분 === '유선' ? '계산 제외' : '';
      if (needFee(r)) return '월정액 확인 필요';
      if (![12,24].includes(r.약정기간)) return '약정기간 확인 필요';
      return r.개통일 > filters.date ? '개통 전' : '조건 확인';
    }
    /* 2026-12-30 유선 판매 상세(종훈 요청): 상품·거래처·지원 금액. 위약금은 아직 계산 제외(유선 계산식은 따로 얹을 자리) */
    function profile(r) {
      const wired = r.구분 === '유선';
      return `<div class="cu-profile">
        <div>
          <h3>${esc(r.고객명)}${statusTag(r)} <span class="cu-carrier">${esc(r.통신사)}</span></h3>
          <div class="cu-phone">${esc(r.연락처 || '연락처 없음')}<span>고객번호 <b>${esc(r.고객번호 || '—')}</b></span></div>
        </div>
        <div class="cu-record-actions">
          ${digits(r.연락처)?`<button type="button" class="ln-btn" data-cu-copy="${esc(r.연락처)}">번호 복사</button>`:''}
          <button type="button" class="ln-btn" data-cu-open="${esc(r.id)}">${eligible(r)||wired?'상세 · 계산':'상세 보기'}</button>
        </div>
        <div class="cu-model">${esc(r.모델명)}${wired ? ' · 유선' : ''}</div>
      </div>`;
    }

    function notes(r) {
      const entries = [['상담 메모',r.상담메모],['판매 메모',r.판매메모]].filter(([,v])=>v);
      return entries.length ? `<div class="cu-memo">${entries.map(([k,v])=>`<p><b>${k}</b>${esc(v)}</p>`).join('')}</div>` : '';
    }
    // 이름·번호가 모두 일치한 개통 건만 같은 이력에 놓는다. 공란끼리는 일치로 보지 않는다.
    function related(r) {
      const name = r.고객명.replace(/\s+/g,''), tel = digits(r.연락처);
      const same = [], names = [], phones = [];
      for (const o of data.customers) {
        if (o.id === r.id) continue;
        const byName = name && name === o.고객명.replace(/\s+/g,'');
        const byTel = tel && tel === digits(o.연락처);
        if (byName && byTel) same.push(o);
        else if (byName) names.push(o);
        else if (byTel) phones.push(o);
      }
      const group = (label, rows, open=false, who=!open) => {
        if (!rows.length) return '';
        rows.sort((a,b)=>b.개통일.localeCompare(a.개통일));
        return `<details class="cu-history cu-private"${open?' open':''}><summary>${label} · ${rows.length}건</summary>
          <ul class="cu-others">${rows.map(o=>`<li><button type="button" class="cu-link" data-cu-open="${esc(o.id)}">
            <b>${esc(o.개통일)} · ${esc(o.통신사)} ${esc(o.모델명)}</b>
            <span class="cu-sub">${who ? esc(o.고객명)+' · '+esc(o.연락처 || '번호 없음') : esc(o.구분)}${o.재개통?' · 지난 개통':''}</span>
          </button></li>`).join('')}</ul></details>`;
      };
      // 2026-12-30 종훈: 묶는 기준은 번호. 같은 번호 이력은 이름이 달라도 처음부터 펼친다(이름만 같은 건 접어 둠)
      return group('같은 이름·번호 개통 이력',same,true) + group('같은 번호 · 다른 이름',phones,true,true) + group('같은 이름 · 번호 확인',names);
    }
    function wiredRecord(r) {
      const w = r.sale || {};
      const pair = (key, value) => `<div><dt>${key}</dt><dd>${esc(value || '—')}</dd></div>`;
      const used = r.개통일 ? r.개통일 + (usedLabel(r.개통일, filters.date) ? ' · ' + usedLabel(r.개통일, filters.date) : '') : '';
      const wc = wiredCalc(r, filters.date);
      return `${oldBar(r)}${profile(r)}
      <dl class="cu-facts">
        ${pair('개통일',used)}${pair('가입유형','유선 · '+r.가입유형)}
        ${pair('상품',r.모델명)}${pair('통신사',r.통신사)}
        ${pair('거래처',r.거래처)}${pair('판매자',r.판매자)}
      </dl>
      <dl class="cu-cost is-wired is-4">
        ${pair('고객 지원',won(w.고객지원))}${pair('위약금 대납',r.위약금수납?won(r.위약금수납):'따로 기록 없음')}${pair('사은품 반환',!wc||wc.giftBack==null?'기준 못 찾음':won(wc.giftBack))}${pair('할인반환금',!wc||wc.refund==null?'월 할인액 필요':won(wc.refund))}
      </dl>
      ${notes(r)}${related(r)}
      <details class="cu-private cu-wired-private"><summary>정산 · 순이익</summary>
        <dl class="cu-facts">${pair('순이익',won(w.순이익))}${pair('총수익',won(w.총수익))}
          ${pair('기본리베이트',won(r.기본리베이트))}${pair('추가정책',won(r.추가정책))}
          ${r.차감정책?pair('차감정책',won(r.차감정책)):''}${pair('VAT',won(w.VAT))}</dl>
      </details>`;
    }
    /* 2026-12-30 종훈: 할부 있으면 한 달에 청구되는 할부금(원금 + 할부수수료)을 같이.
       제로노트엔 수수료·월 납부액 칸이 없다 → 연 5.9% 원리금 균등으로 계산(통신 3사 방식). 달마다 내는 돈은 같고,
       그 안의 원금·수수료 비율만 달라져서 이번 달(개통일 기준 다음 회차) 몫으로 나눠 보여 준다 */
    /* 2026-12-31 종훈: 강조 상자 말고 가입유형·할부원금 칸들 밑에 같은 칸 모양으로 */
    function monthBill(r, a) {
      if (!(r.할부원금 > 0)) return '';
      const cell = (key, value, wide) => `<div${wide?' class="cu-wide"':''}><dt>${key}</dt><dd>${value}</dd></div>`;
      if (!(r.할부개월 > 0) || !calc) return cell('월 할부금','<span class="cu-warn-tag">기간 확인 필요</span>');
      const inst = (a && a.installment) || calc.loan(r.할부원금, r.할부개월, r.할부연율, calc.cycles(r.개통일, filters.date, r.할부개월));
      if (!inst) return '';
      if (!inst.remaining) return cell('월 할부금','할부 끝');
      const fee = Math.round(inst.balance * r.할부연율 / 1200);
      /* 12-31 뮤즈: 월 할부금 줄 오른쪽이 비어 보임 → 금액 옆에 내역을 흐린 글씨로 같은 줄에 */
      return cell('월 할부금',esc(won(inst.payment)) +
        ` <small>${esc(`원금 ${num(inst.payment - fee)} + 수수료 ${num(fee)} · ${inst.paid + 1}/${r.할부개월}회 · 연 ${r.할부연율}%`)}</small>`, true);
    }
    function previewRecord(r, a) {
      if (r.구분 === '유선') return wiredRecord(r);
      const c = termOf(r);
      const expiry = c.end ? c.end + (c.left > 0 ? ' · D-' + c.left : ' · 만료') : '—';
      const installments = !r.할부원금 ? '할부 없음' : !r.할부개월 ? '기간 확인' :
        r.할부개월 + '개월' + (a ? ' · 잔여 ' + a.remaining + '회' : '');
      const pair = (key, value) => `<div><dt>${key}</dt><dd>${esc(value || '—')}</dd></div>`;
      const penalty = r.할인유형 === '선택약정' ? '선택약정 반환금' : '공시지원금 위약금';
      const bill = monthBill(r, a);
      return `${oldBar(r)}${profile(r)}
      <dl class="cu-facts">
        ${pair('개통일',r.개통일 ? r.개통일 + (usedLabel(r.개통일, filters.date) ? ' · ' + usedLabel(r.개통일, filters.date) : '') : '')}${pair('약정 만료',expiry)}
        ${pair('요금제',r.요금제)}${r.월정액확인?'<div><dt>월정액</dt><dd><span class="cu-warn-tag">확인 필요</span></dd></div>':pair('월정액',feeText(r))}
      </dl>
      ${a ? `<dl class="cu-cost${r.재개통?' is-old':''}">
        ${pair('잔여 할부금',won(a.principal))}${pair(penalty,won(a.base))}
        ${pair('예상 합계',won(a.total))}
      </dl>` : (eligible(r) ? `<p class="cu-no-calc">${unavailable(r)}</p>` : '')}
      ${eligible(r) || r.추가공시지원 > 0 ? supportNote(r.추가지원금기록 ? r.추가공시지원 : null, a?.extra, filters.include) : ''}
      ${notes(r)}${related(r)}
      <details class="cu-private cu-history"${r.할부원금?' open':''}><summary>가입 · 할부 조건</summary><dl class="cu-facts">
        ${pair('가입유형',r.구분+' · '+r.가입유형)}${pair('할인유형',r.할인유형)}
        ${pair('할부원금',won(r.할부원금))}${pair('할부기간',installments)}${bill}
      </dl></details>`;
    }

    /* 2026-12-30 PC A안: 분할 상자를 화면 아래 끝까지 채운다 — 상자 윗선 위치를 재서 CSS 높이 계산에 넘긴다 */
    function fitSplit() {
      const split = host.querySelector('.cu-split');
      if (!split || !host.style || !split.getBoundingClientRect) return;
      host.style.setProperty('--cu-split-top', Math.round(split.getBoundingClientRect().top + (window.scrollY || 0)) + 'px');
    }
    window.addEventListener?.('resize', () => { if (st.tab === 'find') fitSplit(); });
    const PAGE_ROWS = 100;
    let shown = PAGE_ROWS, lastViewKey = '';
    const moreRowsButton = (total) => total > shown
      ? `<button type="button" class="ln-btn cu-morerows" data-cu-morerows>더 보기 <span>${num(Math.min(PAGE_ROWS, total - shown))}건 · 남은 ${num(total - shown)}건</span></button>` : '';
    function updateMoreRows(btn, total) {
      if (total <= shown) { btn.remove(); return; }
      btn.querySelector('span').textContent = `${num(Math.min(PAGE_ROWS, total - shown))}건 · 남은 ${num(total - shown)}건`;
    }
    function paintSplit(box, list, values, limited) {
      const visible = list.slice(0, shown);
      const picked = visible.find(r=>r.id===selectedId) || visible[0];
      selectedId = picked.id;
      const pickHtml = (r,i)=>{
            const value = values.get(r);
            return `<button type="button" class="cu-pick${r.재개통?' is-old':''}" data-pick="${i}" tabindex="${r===picked?0:-1}" aria-pressed="${r===picked}" aria-controls="cu-record">
              <span class="cu-pick-line"><span><b>${esc(r.고객명)}</b>${statusTag(r)}</span><span>${esc(r.연락처)}</span></span>
              <span class="cu-pick-line"><span class="cu-pick-model">${r.구분==='유선'?'<span class="cu-kind is-wired">유선</span>':''}${esc(r.통신사)} · ${esc(r.모델명)}</span>
                <strong>${value?won(value[filters.metric]):r.구분==='유선'&&r.sale&&r.sale.고객지원?'지원 '+won(r.sale.고객지원):unavailable(r)}</strong></span>
              <span class="cu-pick-line cu-pick-day"><span>${esc(r.개통일)} · ${usedLabel(r.개통일,filters.date)}</span>${isSoon(r)?`<span class="cu-dd">만료 D-${termOf(r).left}</span>`:''}</span>
            </button>`;
      };
      box.innerHTML = `<div class="cu-split">
        <div class="cu-directory">
          <div class="cu-listhead"><b>고객 목록${st.q.trim()||st.soon||limited?` <span>${list.length}건</span>`:''}</b><small>${metricName()} · ${limited?'낮은 금액 순':st.soon?'만료 임박 순':'최신순'}</small></div>
          <div class="cu-choices" role="group" aria-label="개통 기록">
          ${visible.map(pickHtml).join('')}${moreRowsButton(list.length)}
          </div>
        </div>
        <section class="cu-record" id="cu-record" aria-label="선택한 개통 기록" aria-live="polite">${previewRecord(picked,values.get(picked))}</section>
      </div>`;
      const choices = box.querySelector('.cu-choices');
      let active = choices.querySelector('[aria-pressed="true"]');
      if (active.offsetTop + active.offsetHeight > choices.clientHeight)
        choices.scrollTop = active.offsetTop - choices.clientHeight / 2;
      choices.onclick = e => {
        const more = e.target.closest('[data-cu-morerows]');
        if (more) {
          const from = shown;
          shown = Math.min(list.length, shown + PAGE_ROWS);
          more.insertAdjacentHTML('beforebegin', list.slice(from, shown).map((r,j)=>pickHtml(r,from+j)).join(''));
          updateMoreRows(more, list.length);
          return;
        }
        const button = e.target.closest('[data-pick]');
        if (!button || active === button) return;
        const r = list[Number(button.dataset.pick)];
        selectedId = r.id;
        active.setAttribute('aria-pressed','false');
        active.tabIndex = -1;
        active = button;
        active.tabIndex = 0;
        active.setAttribute('aria-pressed','true');
        const detail = box.querySelector('#cu-record');
        detail.innerHTML = previewRecord(r,values.get(r));
        detail.scrollTop = 0;
      };
    }

    function renderFind() {
      if (!host.querySelector('#cu-q')) {
        host.innerHTML = `${banner()}
        <div class="cu-findbar"><div class="cu-stick">
          <label class="cu-search">
            <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/><path d="m13.2 13.2 3.6 3.6"/></svg>
            <input type="search" id="cu-q" placeholder="이름 · 연락처 · 고객번호 · 기종 · 요금제 · 개통일" aria-label="고객 검색" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">
          </label>
        </div>
        <div class="cu-tools">
          <button type="button" class="ln-filter" data-cu-soon aria-pressed="false">약정 만료 60일 안 <span class="ln-n" data-soon-n></span></button>
          <button type="button" class="ln-filter cu-more" data-cu-more aria-expanded="false" aria-controls="cu-limits">금액 조건 <span class="cu-caret" aria-hidden="true"></span></button>
          <button type="button" class="ln-filter cu-layout-btn" data-layout aria-controls="cu-results"></button>
        </div></div>
        <div class="cu-limits" id="cu-limits">
          <label>기준일${dateBox(`<input type="date" data-cf="date" value="${esc(filters.date)}">`, filters.date)}</label>
          <label>비교 항목<select data-cf="metric">${Object.entries(metrics).map(([k,v])=>`<option value="${k}" ${k===filters.metric?'selected':''}>${v}</option>`).join('')}</select></label>
          <label>금액 상한 (원)<input type="text" data-cf="limit" inputmode="numeric" placeholder="전체 금액" value="${esc(filters.limit)}" maxlength="15"></label>
          <label>선약 할인 추정<select data-cf="method"><option value="cycle">개통일 기준</option><option value="calendar" ${filters.method==='calendar'?'selected':''}>달력 월 기준</option></select></label>
          <label class="cu-toggle"><input type="checkbox" data-cf="include" ${filters.include?'checked':''}>추가지원금 위약금 합계에 포함</label>
          <button type="button" class="ln-filter" data-clear-find>초기화</button>
        </div>
        <div id="cu-results"></div>`;
        host.querySelector('#cu-q').value = st.q;
        /* 검색칸은 상단바 바로 밑에 붙는다 — 상단바 높이가 폰·PC 가 달라서 재서 넣는다 */
        stickNav();
      }
      const layout = host.querySelector('[data-layout]');
      layout.textContent = tableView ? '분할 보기' : '표로 보기';
      const soon = host.querySelector('[data-cu-soon]');
      if (soon) { soon.classList.toggle('active', st.soon); soon.setAttribute('aria-pressed', String(st.soon)); }
      paintMore();
      paintFind();
    }
    /* 금액 조건을 접어도 적용 여부는 표시한다. */
    function paintMore() {
      const btn = host.querySelector('[data-cu-more]'), panel = host.querySelector('#cu-limits');
      if (!btn || !panel) return;
      const used = !!filters.limit.trim() || filters.metric !== 'total' || filters.include || filters.method !== 'cycle' || filters.date !== today;
      panel.classList.toggle('is-open', st.more);
      btn.classList.toggle('active', used);
      btn.setAttribute('aria-expanded', String(st.more));
      btn.innerHTML = `금액 조건${used ? ' 적용 중' : ''} <span class="cu-caret${st.more ? ' is-up' : ''}" aria-hidden="true"></span>`;
    }
    /* 2027-01-01 종훈 '1~4번만' 3번: 약정 기간·예상 금액은 기준일·조건이 같으면 다시 계산하지 않고 기억해 둔 값을 쓴다 */
    const termCache = new WeakMap(), amtCache = new WeakMap();
    function termOf(r) {
      const k = filters.date;
      let e = termCache.get(r);
      if (!e || e.k !== k) { e = { k, v: contract(r, k) }; termCache.set(r, e); }
      return e.v;
    }
    /* 2번: 예상 금액은 화면에 그리는 줄만 계산한다(금액 조건을 켜면 거르느라 전체를 계산) */
    function amountsOf(r) {
      const k = filters.date + '|' + filters.include + '|' + filters.method;
      const e = amtCache.get(r);
      if (e && e.k === k) return e.v;
      const c = eligible(r) && !needFee(r) && calc.calculate({...contractInputs(r),includeNetwork:filters.include,method:filters.method},filters.date);
      const v = c ? {total:c.total,principal:c.installment.balance,penalty:c.total-c.installment.balance,remaining:c.installment.remaining,base:c.carrier+c.refund,extra:c.network} : null;
      amtCache.set(r, { k, v });
      return v;
    }
    const isSoon = (r) => { if (r.재개통) return false; const c = termOf(r); return c.used >= 0 && c.left >= 0 && c.left <= 60; };
    function metricName() {
      return {total:'할부 + 위약금',penalty:'예상 위약금',principal:'잔여 할부금'}[filters.metric];
    }
    function paintFind() {
      const box = host.querySelector('#cu-results');
      if (!box) return;
      paintMore();
      const soonN = host.querySelector('[data-soon-n]');
      if (soonN) soonN.textContent = String(data.customers.filter(isSoon).length);
      const limit = parseWon(filters.limit);
      if (!calc?.accruedByCycle) {
        box.textContent='계산기를 불러오지 못했어요. 새로고침해 주세요.';
        return;
      }
      if (!calc.term(backupDay,24,filters.date) || Number.isNaN(limit)) {
        box.innerHTML = '<p class="cu-empty">기준일과 금액을 확인하세요. 금액은 0 이상의 원 단위 숫자만 입력해 주세요.</p>';
        return;
      }
      const limited = limit!==null;
      const metricLabel = metrics[filters.metric];
      const values = { get: amountsOf };
      const list = findRows().filter(r=>{
        if (!limited) return true;
        const amounts = amountsOf(r);
        return !!amounts && amounts[filters.metric]<=limit;
      });
      if (limited) list.sort((a,b)=>values.get(a)[filters.metric]-values.get(b)[filters.metric]);
      /* 2026-12-30 종훈: '약정 만료 60일 안'을 켜면 만료까지 제일 적게 남은 순 */
      else if (st.soon) list.sort((a,b)=>termOf(a).left-termOf(b).left);
      /* 1번: 처음 100줄만 그리고 '더 보기'로 100줄씩. 검색어·조건이 바뀌면 다시 100줄부터 */
      const viewKey = [st.q, st.soon, filters.date, filters.metric, filters.limit, filters.include, filters.method, tableView, !!desktop?.matches].join('|');
      if (viewKey !== lastViewKey) { lastViewKey = viewKey; shown = PAGE_ROWS; }
      /* 2026-12-30 검색은 942건 전체에서 찾는다. '약정 만료 60일 안'·금액 상한이 켜져 있으면 그 안에서만 보이니, 가려진 건수를 알려 준다 */
      const hidden = st.q.trim() && (st.soon || limited) ? findRows(true).length - list.length : 0;
      const hiddenHtml = hidden > 0 ? `<p class="cu-hidden">${[st.soon ? '약정 만료 60일 안' : '', limited ? '금액 조건' : ''].filter(Boolean).join(' · ')} 때문에 검색 결과 ${hidden}건이 가려져 있어요 <button type="button" class="ln-btn" data-cu-showall>전체에서 보기</button></p>` : '';

      if (desktop?.matches && !tableView && list.length) {
        const note = [filters.date!==today?filters.date+' 기준':'',filters.include?'추가지원금 위약금 포함':'', limited?won(limit)+' 이하':''].filter(Boolean).join(' · ');
        paintSplit(box, list, values, limited);
        if (hiddenHtml) box.insertAdjacentHTML('afterbegin', hiddenHtml);
        if (note) box.insertAdjacentHTML('afterbegin', `<p class="cu-count">${esc(note)}</p>`);
        fitSplit();
        return;
      }
      const tableRow = (r) => {
        const c = termOf(r);
        const estimate = values.get(r);
        const dd = !r.재개통 && c.used>=0 && c.left >= 0 && c.left <= 60 ? `<span class="cu-dd">만료 D-${c.left}</span>` : '';
        const tag = statusTag(r);
        return `<tr data-cu-open="${esc(r.id)}" tabindex="0"${r.재개통?' class="is-old"':''}>
          <td class="cu-k">${esc(r.구분)}</td>
          <td class="cu-name"><b>${esc(r.고객명)}</b>${tag}<span class="cu-sub">${esc(r['고객번호'] || '—')}</span></td>
          <td class="cu-tel">${esc(r.연락처)}</td>
          <td>${esc(r.통신사)}</td>
          <td class="cu-dev"><span class="cu-tco">${esc(r.통신사)} · </span>${esc(r.모델명)}<span class="cu-sub">${esc(r.요금제)}</span></td>
          <td class="cu-day"><span class="cu-date">${esc(r.개통일)}</span><span class="cu-age">${usedLabel(r.개통일,filters.date)}</span>${dd}</td>
          <td class="cu-price cu-num">${estimate ? '<b data-metric="'+metricName()+'">'+won(estimate[filters.metric])+'</b>' :
            '<span class="cu-sub">'+unavailable(r)+'</span>'}</td>
          <td class="cu-go"><button type="button" class="ln-btn cu-open" data-cu-open="${esc(r.id)}">상세 <span aria-hidden="true">›</span></button></td>
        </tr>`;
      };
      const body = list.slice(0, shown).map(tableRow).join('');
      const summary = [st.q.trim()||st.soon||limited ? list.length+'건' : '', filters.date!==today ? filters.date+' 기준':'',
        limited ? metricLabel+' '+won(limit)+' 이하' : '',filters.include?'추가지원금 위약금 포함':''].filter(Boolean).join(' · ');
      box.innerHTML = hiddenHtml + `${summary?`<p class="cu-count">${esc(summary)}</p>`:''}
        ${list.length ? `<div class="cu-tablewrap"><table class="cu-table cu-find">
          <thead><tr><th>구분</th><th>고객명</th><th>연락처</th><th>통신사</th><th>단말(요금제)</th><th>개통일</th><th class="cu-price">${metricLabel}</th><th><span class="cu-vh">상세</span></th></tr></thead>
          <tbody>${body}</tbody></table></div>${moreRowsButton(list.length)}` : '<p class="cu-empty">조건에 맞는 고객이 없어요. <br><button type="button" class="ln-btn" data-clear-find>조건 모두 지우기</button></p>'}`;
      const more = box.querySelector('[data-cu-morerows]');
      if (more) more.onclick = () => {
        const from = shown;
        shown = Math.min(list.length, shown + PAGE_ROWS);
        box.querySelector('.cu-find tbody').insertAdjacentHTML('beforeend', list.slice(from, shown).map(tableRow).join(''));
        updateMoreRows(more, list.length);
      };
    }

    function field(k, v, cls) {
      const val = v == null || v === '' || v === 0 ? '—' : v;
      return `<div class="cu-f${cls ? ' ' + cls : ''}"><dt>${esc(k)}</dt><dd>${esc(val)}</dd></div>`;
    }
    function wiredSections(r, sec, grid) {
      const w = r.sale || {};
      const fee = wiredFee(r.통신사, r.모델명);
      return `${sec('유선 상품', [['상품', r.모델명], ['통신사', r.통신사], ['가입유형', '유선 · ' + r.가입유형], ['개통일', r.개통일], ['월 할인액', fee ? won(fee) + ' (요금제 기준' + (/\+\s*$/.test(r.모델명) ? '·인터넷만' : '') + ')' : '못 찾음 · 직접 입력']])}
        ${sec('기본', [['고객번호', r['고객번호'], '', true], ['구분', r.구분], ['상태', r.상태], ['거래처', r.거래처], ['판매자', r.판매자]])}
        <details class="cu-sec cu-private"><summary>정산 · 순이익</summary>
          ${grid([['순이익', won(w.순이익), 'is-sum'], ['총수익', won(w.총수익)], ['고객지원', won(w.고객지원)], ['기본리베이트', won(r.기본리베이트)], ['추가정책', won(r.추가정책)], ['차감정책', won(r.차감정책)], ['VAT', won(w.VAT)]])}
        </details>`;
    }
    function renderDetail(id, into) {
      today = opts.today ? opts.today() : ymd(new Date());
      const r = data.customers.find((x) => x.id === id);
      if (!r) return;
      const m = money(r);
      /* 빈 칸·0원은 줄을 차지하지 않게 이름만 모아 한 줄로 */
      const blank = (v) => v == null || v === '' || v === 0 || v === '0원' || v === '0개월';
      const grid = (items) => {
        const none = items.filter(([, v, , keep]) => !keep && blank(v)).map(([k]) => k);
        const show = items.filter(([, v, , keep]) => keep || !blank(v));
        return `${show.length ? `<dl class="cu-grid">${show.map(([k, v, c]) => field(k, v, c)).join('')}</dl>` : ''}${none.length ? `<p class="cu-none">없음 · ${none.map(esc).join(', ')}</p>` : ''}`;
      };
      const sec = (title, items) => `<details${title==='지원 금액'?' open':''} class="cu-sec cu-private cu-info"><summary>${esc(title)}</summary>${grid(items)}</details>`;
      const tel = digits(r.연락처);
      const sheet = document.createElement('div');
      sheet.className = 'cu-modal';
      sheet.setAttribute('role', 'dialog');
      sheet.setAttribute('aria-modal', 'true');
      sheet.setAttribute('aria-label', r.고객명 + ' 상세');
      const body = `${r.구분 === '유선' ? sec('지원 금액', [['고객 지원', won((r.sale || {}).고객지원), 'is-sum', true], ['현금지원', won((r.sale || {}).현금지원), '', true], ['위약금 대납', r.위약금수납 ? won(r.위약금수납) : '따로 기록 없음', '', true]]) : ''}
        ${!into && r.구분==='무선' ? `<div class="cu-plan">${esc(r.요금제)}${r.월정액확인 ? ' · 월정액 확인 필요' : r.월정액 ? ' · '+feeText(r) : ''}</div>` : ''}
        ${into ? '' : oldBar(r)}
        <section class="cu-calc"></section>
        ${into ? '' : notes(r)+related(r)}
        ${r.구분 === '유선' ? wiredSections(r, sec, grid) : `${sec('개통·요금', [['개통모델', r.개통모델 && r.개통모델 !== r.모델명 ? `${r.모델명} (${r.개통모델})` : r.모델명], ['가입유형', r.가입유형], ['요금제', r.요금제], ['월정액', feeText(r), r.월정액확인 ? 'is-warn' : ''], ['변경요금제', r.변경요금제], ['결합유형', r.결합유형], ['휴대폰보험', r.휴대폰보험], ['부가서비스', r.부가서비스], ['복지할인', r.복지할인], ['청구할인카드', r.청구할인카드]])}
        ${sec('할인·지원금', [['할인유형', r.할인유형], ['출고가', won(r.출고가)], ['공시지원금', won(r.공시지원금)], ['추가지원금', r.추가지원금기록 ? won(r.추가공시지원) : '미기재', '', true], ['할부원금', won(r.할부원금)], ['할부개월', r.할부개월 + '개월'], ['월약정할인', won(r.월약정할인)], ['단말할부지원', won(r.단말할부지원)], ['현금지원', won(r.현금지원)], ['현금지원약속일', r.현금지원약속일]])}
        ${sec('기본', [['고객번호', r['고객번호'], '', true], ['구분', r.구분], ['상태', r.상태], ['거래처', r.거래처], ['판매자', r.판매자]])}
        <details class="cu-sec cu-private"><summary>정산 · 순이익</summary>
          ${grid([['순이익', won(m.net), 'is-sum'], ['총수익', won(m.rebate)], ['고객지원', won(m.support)], ['기본리베이트', won(r.기본리베이트)], ['추가정책', won(r.추가정책)], ['중고폰회수', won(r.중고폰회수)], ['차감정책', won(r.차감정책)], ['선납금', won(m.prepaid)], ['번호이동수수료', won(m.port)], ['고객에게받은돈', won(r.고객에게받은돈)]])}
        </details>`}`;
      /* 2026-12-30 종훈: PC 분할 보기에서는 창을 띄우지 않고 오른쪽 칸 아래로 펼친다 */
      if (into) {
        const old = into.querySelector('.cu-inline');
        if (old) old.remove();
        const box = document.createElement('div');
        box.className = 'cu-inline';
        box.innerHTML = `<div class="cu-inline-head"><b>${esc(r.고객명)} <span>${esc(r.통신사)} · ${esc(r.개통일)}</span></b><button type="button" class="ln-btn" data-cu-fold>접기</button></div>${body}`;
        into.appendChild(box);
        mountBalance(box.querySelector('.cu-calc'), r, opts.today ? opts.today() : ymd(new Date()), esc, field, {...filters});
        const btn = into.querySelector('.cu-record-actions [data-cu-open]');
        if (btn) { btn.removeAttribute('data-cu-open'); btn.setAttribute('data-cu-fold', ''); btn.textContent = '접기'; }
        const top = box.offsetTop;
        if (into.scrollTo) into.scrollTo({ top, behavior: 'smooth' }); else into.scrollTop = top;
        return;
      }
      sheet.innerHTML = `<div class="cu-sheet">
        <div class="cu-sheet-head">
          <div><b class="cu-sheet-name">${esc(r.고객명)}</b>${statusTag(r)}
            <span class="cu-sub">${esc(r.통신사)} · ${esc(r.모델명)}<br>${esc(r.개통일)} 개통${usedLabel(r.개통일,today) ? ' · ' + esc(usedLabel(r.개통일,today)) : ''}</span></div>
          <button type="button" class="cu-x" data-cu-close aria-label="닫기"><svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg></button>
        </div>
        <div class="cu-contact">
          <b>${esc(r.연락처 || '연락처 없음')}</b>
          ${tel ? `<span class="cu-acts"><a class="ln-btn cu-call" href="tel:${tel}">전화</a><a class="ln-btn cu-call" href="sms:${tel}">문자</a><button type="button" class="ln-btn" aria-label="번호 복사" data-cu-copy="${esc(r.연락처)}">복사</button></span>` : ''}
        </div>
        ${body}
      </div>`;
      mountBalance(sheet.querySelector('.cu-calc'), r, opts.today ? opts.today() : ymd(new Date()), esc, field, st.tab==='find'?{...filters}:{...filters,date:today});
      const output = sheet.querySelector('[data-output]');
      if (output) output.after(...sheet.querySelectorAll('.cu-memo, .cu-history'));
      const from = document.querySelector('.cu-modal') ? st.from : document.activeElement;
      closeDetail(true);
      st.from = from;
      document.body.appendChild(sheet);
      /* 폰 뒤로가기 = 상세만 닫기 (게시판 밖으로 나가지 않게) */
      if (!(history.state && history.state.yesCust)) {
        try { history.pushState(Object.assign({}, history.state || {}, { yesCust: true }), ''); } catch (e) { /* 무시 */ }
      }
      document.body.classList.add('cu-lock');
      st.openId = id;
      const x = sheet.querySelector('[data-cu-close]');
      if (x) x.focus();
    }
    function closeDetail(keepHistory) {
      const old = document.querySelector('.cu-modal');
      if (old) old.remove();
      document.body.classList.remove('cu-lock');
      st.openId = '';
      if (old && st.from && st.from.isConnected && st.from.focus) st.from.focus({ preventScroll: true });
      if (old && !keepHistory && history.state && history.state.yesCust) history.back();
    }
    async function copyText(btn, text) {
      let ok = false;
      try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
        const t = document.createElement('textarea');
        t.value = text; t.style.cssText = 'position:fixed;opacity:0';
        btn.after(t); t.select();
        try { ok = document.execCommand('copy'); } catch (e2) { /* 무시 */ }
        t.remove();
      }
      const was = btn.dataset.label || (btn.dataset.label = btn.textContent);
      btn.textContent = ok ? '복사됨 ✓' : '복사 안 됨';
      setTimeout(() => { btn.textContent = was; }, 1500);
    }

    /* --- 판매수익 (xeronote_sales_profit · 02) --- */
    function monthRows() {
      if (!data.sales.length || !st.month) return [];
      return data.sales.filter((r) => r.개통일.slice(0, 7) === st.month)
        .filter((r) => st.seller === '전체' || r.seller_group === st.seller)
        .filter((r) => !st.telco || r.통신사 === st.telco)
        .filter((r) => !st.vendor || r.거래처 === st.vendor)
        .sort((a, b) => (a.개통일 < b.개통일 ? -1 : a.개통일 > b.개통일 ? 1 : a.NO - b.NO));
    }
    /* 월 이동 + 판매자(기본 이종훈) · 통신사 · 거래처 거르개. 목록은 그 표 전체에서 만든다 */
    function monthBar(all, sellerKey = 'seller') {
      const [y, m] = st.month.split('-').map(Number);
      const telcos = Array.from(new Set(all.map((r) => r.통신사).filter(Boolean)));
      const vendors = Array.from(new Set(all.map((r) => r.거래처).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'ko'));
      const otherSeller = sellerKey === 'seller' ? st.settleSeller : st.seller;
      const otherTab = sellerKey === 'seller' ? '정산' : '판매수익';
      return `<div class="cu-tools">
        <div class="cu-month">
          <button type="button" class="cu-mbtn" data-cu-month="-1" aria-label="이전 달">‹</button>
          <b>${y}년 ${m}월</b>
          <button type="button" class="cu-mbtn" data-cu-month="1" aria-label="다음 달">›</button>
        </div>
        <label class="cu-lab">판매자 <select class="ln-sel cu-seller" data-cu-sel="${sellerKey}" aria-label="판매자">${SELLERS.map((x) => `<option value="${esc(x)}"${st[sellerKey] === x ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
        <select class="ln-sel" data-cu-sel="telco" aria-label="통신사"><option value="">통신사 전체</option>${telcos.map((t) => `<option${st.telco === t ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>
        <select class="ln-sel" data-cu-sel="vendor" aria-label="거래처"><option value="">거래처 전체</option>${vendors.map((v) => `<option${st.vendor === v ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>
        ${st.seller!==st.settleSeller ? `<button type="button" class="cu-align" data-align-seller="${esc(otherSeller)}">${otherTab}과 맞추기 · ${esc(otherSeller)}</button>` : ''}
      </div>`;
    }
    function sums(list) {
      const t = { n: 0, rebate: 0, support: 0, vat: 0, net: 0, off: 0 };
      list.forEach((r) => {
        if (r.상태 !== '정상') { t.off += 1; return; }
        t.n += 1; t.rebate += r.총수익; t.support += r.고객지원; t.vat += r.VAT; t.net += r.순이익;
      });
      return t;
    }
    /* 판매수익(02) 줄에서 같은 고객의 고객관리(01) 기록을 찾는다 — 있으면 누르면 상세가 열린다 */
    function customerIdForSale(r) {
      const tel = digits(r.연락처);
      const hit = data.customers.find((c) => c.개통일 === r.개통일 && c.고객명 === r.고객명 && digits(c.연락처) === tel);
      return hit ? hit.id : '';
    }
    function renderSales() {
      const list = monthRows();
      const t = sums(list);
      const body = list.map((r, i) => {
        const off = r.상태 !== '정상';
        const cid = off ? '' : customerIdForSale(r);
        return `<tr class="${off ? 'is-off' : ''}"${cid ? ` data-cu-open="${esc(cid)}" tabindex="0"` : ''}>
          <td class="cu-no">${i + 1}</td><td class="cu-day">${esc(r.개통일.slice(5))}</td>
          <td class="cu-name"><b>${esc(r.고객명)}</b>${off ? `<span class="cu-st is-${r.상태 === '취소' ? 'cancel' : 'back'}">${esc(r.상태)}</span>` : ''}</td>
          <td>${esc(r.상품)}</td><td>${esc(r.통신사)}</td><td>${esc(r.거래처)}</td><td>${esc(r.모델명)}</td>
          <td class="cu-num">${num(r.총수익)}</td><td class="cu-num">${num(r.고객지원)}</td><td class="cu-num">${num(r.VAT)}</td>
          <td class="cu-num cu-net${r.순이익 < 0 ? ' is-loss' : ''}">${num(r.순이익)}</td><td>${esc(r.판매자)}</td>
          <td class="cu-msub">${esc(r.모델명)} · ${esc(r.통신사)} · ${esc(r.거래처)}${r.seller_group !== '이종훈' ? ` · <b>${esc(r.seller_group)}</b>` : ''}<span>수익 ${num(r.총수익)} · 지원 ${num(r.고객지원)} · 세액 ${num(r.VAT)}</span></td>
        </tr>`;
      }).join('');
      host.innerHTML = `${banner('sales')}${monthBar(data.sales)}
        <dl class="cu-sum">
          <div class="is-main${t.net < 0 ? ' is-loss' : ''}"><dt>순이익</dt><dd>${num(t.net)}</dd></div>
          <div><dt>판매</dt><dd>${t.n}건</dd></div>
          <div><dt>리베이트</dt><dd>${num(t.rebate)}</dd></div>
          <div><dt>지원금</dt><dd>${num(t.support)}</dd></div>
          <div><dt>예상 세액</dt><dd>${num(t.vat)}</dd></div>
        </dl>
        <p class="cu-count">${list.length}건${t.off ? ` · 취소·환수 ${t.off}건 제외` : ''}</p>
        ${list.length ? `<div class="cu-tablewrap"><table class="cu-table cu-sales">
          <thead><tr><th>NO</th><th>개통일</th><th>고객명</th><th>상품</th><th>통신사</th><th>거래처</th><th>모델명</th><th>총수익</th><th>고객지원</th><th>예상 세액</th><th>순이익</th><th>판매자</th></tr></thead>
          <tbody>${body}</tbody></table></div>` : '<p class="cu-empty">이 달 판매 기록이 없어요. 다른 달이나 판매자를 골라 보세요.</p>'}`;
    }

    /* --- 거래처별정산 (xeronote_settlement_list · 03) ---
       03 에는 판매자 컬럼이 없어 불러올 때 판매수익(02)의 실제 판매자를 붙인다(r.판매자). 거르개는 그 판매자 기준. */
    function sellerMatch(r, seller) {
      return seller === '전체' || r.판매자 === seller;
    }
    function settleFiltered() {
      if (!data.settle.length || !st.month) return [];
      return data.settle.filter((r) => r.개통일.slice(0, 7) === st.month)
        .filter((r) => sellerMatch(r, st.settleSeller))
        .filter((r) => !st.telco || r.통신사 === st.telco)
        .filter((r) => !st.vendor || r.거래처 === st.vendor);
    }
    function settleSums(list) {
      const t = { n: 0, off: 0, rebate: 0, support: 0, margin: 0, vat: 0, net: 0, prepaid: 0, port: 0, settle: 0 };
      list.forEach((r) => {
        t.n += 1;
        t.rebate += r.리베이트SUM;
        t.prepaid += r.총선납;
        t.port += r.번이수수료;
        t.settle += r.정산금액;
      });
      return t;
    }
    function settleGroups() {
      if (!calc?.settlement) return [];
      const map = new Map();
      for (const r of settleFiltered()) {
        /* 원본 거래처별정산처럼 거래처 · 통신사 [유선/무선] 으로 묶고 거래처 이름순(같은 통신사는 유선 먼저) */
        const kind = r.유선 ? '유선' : '무선';
        const key = JSON.stringify([st.month, st.settleSeller, r.거래처, r.통신사, kind]);
        if (!map.has(key)) map.set(key, { key, vendor: r.거래처, base: r.통신사, wired: r.유선, telco: `${r.통신사} [${kind}]`, hint: r.hint, rows: [] });
        map.get(key).rows.push(r);
      }
      const cmp = (x, y) => (x < y ? -1 : x > y ? 1 : 0);
      return [...map.values()].map((g) => ({ ...g, t: settleSums(g.rows) })).filter((g) => g.t.n > 0)
        .sort((a, b) => cmp(a.vendor, b.vendor) || cmp(a.base, b.base) || (b.wired - a.wired));
    }

    function renderSettle() {
      if (!calc?.settlement) {
        host.innerHTML = banner('settle') + '<p class="cu-empty">정산 계산기를 불러오지 못했어요. 새로고침해 주세요.</p>';
        return;
      }
      const groups = settleGroups();
      const all = settleSums(settleFiltered());
      const input = (g, k) => `<input data-deposit="${k}" type="text" inputmode="${k === 'gr' ? 'text' : 'numeric'}"
        aria-label="${esc(g.vendor)} ${esc(g.telco)} ${k === 'gr' ? '월 GR' : '실제 입금액'}" maxlength="16" autocomplete="off"
        value="${esc(deposits.get(g.key)?.[k] ?? '')}" placeholder="${k === 'gr' ? '0' : '미입력'}">`;
      const body = groups.map((g) => {
        const t = g.t;
        return `<tr data-ledger="${esc(g.key)}">
          <td class="cu-name"><b>${esc(g.vendor)}</b><span class="cu-sub">${esc(g.base)} <span class="cu-kind${g.wired?' is-wired':''}">${g.wired?'유선':'무선'}</span> ${t.n}건</span><span class="cu-mform">리베이트 ${num(t.rebate)}${t.prepaid ? ` − 총선납 ${num(t.prepaid)}` : ''}${t.port ? ` − 번이 ${num(t.port)}` : ''}</span></td>
          <td class="cu-num" data-label="리베이트">${num(t.rebate)}</td>
          <td class="cu-num" data-label="총선납금액">${num(-t.prepaid || 0)}</td>
          <td class="cu-num" data-label="번이 수수료">${num(-t.port || 0)}</td>
          <td class="cu-num" data-label="월 GR ±">${input(g, 'gr')}</td>
          <td class="cu-num cu-net" data-label="입금 예정" data-expected></td>
          <td class="cu-num cu-recv" data-label="실제 입금">${input(g, 'received')}<button type="button" class="ln-btn" data-fill title="입금 예정액을 그대로 넣기">예정대로</button></td>
          <td class="cu-num" data-label="차액" data-delta></td>
        </tr>`;
      }).join('');
      /* 2026-12-30 뮤즈 #634: PC는 합계를 표 맨 위(cu-sumtop)에, 폰은 지금처럼 맨 아래(tfoot)에 보여 준다 */
      const sumRow = (tag, cls) => `<${tag}${cls ? ' class="' + cls + '"' : ''}><tr>
          <td>합계 · ${all.n}건</td><td class="cu-num">${num(all.rebate)}</td><td class="cu-num">${num(-all.prepaid || 0)}</td>
          <td class="cu-num">${num(-all.port || 0)}</td>
          ${['gr', 'expected', 'received', 'delta'].map((k) => `<td class="cu-num" data-sum="${k}"></td>`).join('')}
          </tr></${tag}>`;
      host.innerHTML = `${banner('settle')}${monthBar(data.settle, 'settleSeller')}
        <div class="cu-recon" aria-live="polite"></div>
        ${groups.length ? `<div class="cu-ledger-filters" role="group" aria-label="입금 상태">
          ${[['all','전체'],['pending','미확인'],['short','부족'],['over','초과'],['match','일치'],['invalid','입력 오류']].map(([k,name])=>
            `<button type="button" data-ledger-filter="${k}" aria-pressed="${ledgerFilter===k}">${name} <b></b></button>`).join('')}
        </div><div class="cu-ledger-meta"><span>전체 ${groups.length}곳 · ${all.n}건 기준</span><span data-save-note></span></div>
        <p class="cu-empty" data-ledger-empty hidden>이 상태에 해당하는 거래처가 없어요.</p>` : ''}
        ${groups.length ? `<div class="cu-tablewrap"><table class="cu-table cu-settle">
          <thead><tr><th>거래처</th><th>리베이트</th><th>총선납금액</th><th>번이 수수료</th><th>월 GR ±</th><th>입금 예정</th><th>실제 입금</th><th>차액</th></tr></thead>
          ${sumRow('tbody', 'cu-sumtop')}<tbody>${body}</tbody>${sumRow('tfoot', '')}</table></div>` : '<p class="cu-empty">이 달에 조건에 맞는 정산 기록이 없어요. 다른 달이나 판매자를 골라 보세요.</p>'}
        <details class="cu-explain"><summary>계산 방식</summary>입금 예정 = 리베이트 − 총선납금액 − 번이 수수료 + 월 GR · 제로노트 거래처별정산 화면과 같은 식이에요. 총선납금액은 가입비·유심·택배·퀵·악세서리·추가지원금·단말할부지원에 '반영'으로 표시된 위약금·할부수납·선입금을 더한 값이고, 판매자 기본은 원본처럼 전체이고, 판매자는 판매수익의 실제 판매자(거래처 이름과 무관)예요. 판매수익의 고객지원·세액과 별도<br>
          차액 = 실제 입금 − 입금 예정 · 실제 입금과 차액 합계에는 입력한 건만 포함해요. 미입금은 0을 입력하세요.<br>
          월 GR과 입금액은 월·판매자·거래처·통신사·유무선별로 이 탭에서만 보관해요. 탭을 닫거나 로그아웃하면 지워져요. 입금 상태를 걸러도 합계는 선택한 월과 판매자 등 전체 조회 범위 기준이에요.</details>`;
      if (groups.length) updateLedger();
    }
    function filterLedger() {
      let visible = 0;
      for (const line of host.querySelectorAll('[data-ledger]')) {
        line.hidden = ledgerFilter !== 'all' && ledgerFilter !== line.dataset.status && !line.contains?.(document.activeElement);
        if (!line.hidden) visible++;
      }
      const empty = host.querySelector('[data-ledger-empty]');
      if (empty) empty.hidden = !!visible;
    }
    function updateLedger() {
      const groups=settleGroups();
      const totals={expected:0,gr:0,received:0,delta:0};
      let checked=0, short=0, over=0, invalid=0, badGr=false;
      const diffText=n=>n<0?num(-n)+' 부족':n>0?num(n)+' 초과':'일치';
      host.querySelectorAll('[data-ledger]').forEach((row,i)=>{
        const g=groups[i];
        const record=deposits.get(g.key)||{gr:'',received:''};
        const gr=parseWon(record.gr,true)??0;
        const actual=parseWon(record.received);
        const expected=calc.settlement(g.t,gr)?.expected;
        const result=calc.settlement(g.t,gr,actual);
        const d=row.querySelector('[data-delta]');
        row.querySelector('[data-deposit="gr"]').setAttribute('aria-invalid',String(Number.isNaN(gr)));
        row.querySelector('[data-deposit="received"]').setAttribute('aria-invalid',String(Number.isNaN(actual)));
        row.querySelector('[data-expected]').textContent=Number.isNaN(gr)?'확인 필요':num(expected);
        if (Number.isNaN(gr)) badGr=true;
        else { totals.gr+=gr; totals.expected+=expected; }
        const delta=result?.delta;
        row.dataset.status = !result ? 'invalid' : delta==null ? 'pending' : delta<0 ? 'short' : delta>0 ? 'over' : 'match';
        d.dataset.state=!result?'bad':delta==null?'pending':delta<0?'bad':delta>0?'over':'match';
        d.textContent=!result?'숫자 확인':delta==null?'대기':diffText(delta);
        row.querySelector('[data-fill]').hidden=Number.isNaN(gr)||expected<0||record.received.trim()!=='';   // 금액을 치기 시작하면 칸을 넓게
        if (!result) {invalid++;return;}
        if (delta===null) return;
        checked++;
        totals.received+=actual; totals.delta+=delta;
        if (delta<0) short++; else if (delta>0) over++;
      });
      const counts = {all:groups.length, pending:groups.length-checked-invalid, short, over, match:checked-short-over, invalid};
      for (const btn of host.querySelectorAll('[data-ledger-filter]')) {
        const key = btn.dataset.ledgerFilter;
        if (!key) continue;
        btn.querySelector('b').textContent = counts[key];
        btn.setAttribute('aria-pressed', String(key === ledgerFilter));
        btn.hidden = key === 'invalid' && !invalid && ledgerFilter !== key;
      }
      const note = host.querySelector('[data-save-note]');
      if (note) note.textContent = draftAvailable ? '탭 닫기·로그아웃 시 삭제' : '새로고침하면 입력값 삭제';
      filterLedger();
      const sum=k=>((k==='gr'||k==='expected')?badGr:invalid||!checked)?'—':num(totals[k]);
      for (const k in totals) {
        const sel = '[data-sum="'+k+'"]', v = sum(k);
        host.querySelector(sel).textContent = v;
        for (const el of host.querySelectorAll(sel) || []) el.textContent = v;
      }
      host.querySelector('.cu-recon').innerHTML=`<dl class="cu-sum">
        <div class="is-main"><dt>입금 예정</dt><dd>${sum('expected')}</dd></div>
        <div><dt>입금 확인</dt><dd>${checked} / ${groups.length}곳</dd></div>
        <div><dt>확인한 금액</dt><dd>${sum('received')}</dd></div>
        <div><dt>차액</dt><dd>${sum('delta')}</dd></div>
        <div><dt>부족 / 초과</dt><dd>${short}건 / ${over}건</dd></div></dl>
        <div class="cu-prog" aria-hidden="true"><i style="width:${groups.length?Math.round(100*checked/groups.length):0}%"></i></div>
        ${invalid?`<p class="cu-warn">숫자를 다시 봐야 할 칸이 ${invalid}곳 있어요.</p>`:''}`;
    }

    function render() {
      ensureLoad();
      if (loadState !== 'ready') { paintRow(); host.innerHTML = stateHtml(); return; }
      if (!st.month) st.month = latestMonth();
      if (deposits.size && st.tab !== 'find') persistDraft();
      paintRow();
      if (st.tab !== 'find') host.innerHTML = '';
      if (st.tab === 'sales') renderSales();
      else if (st.tab === 'settle') renderSettle();
      else renderFind();
    }

    /* --- 이벤트 --- */
    row.addEventListener('click', (e) => {
      const b = e.target.closest('[data-cu-tab]');
      if (!b) return;
      st.tab = b.dataset.cuTab;
      render();
    });
    /* 입력칸은 그대로 두고 결과만 바꾼다 — 한글 조합 중에도(input) 바로 거르고, 조합이 끝나면(compositionend) 한 번 더 */
    /* 2026-12-31 UX 점검 4번(종훈 '1~4번만'): 실자료처럼 목록이 크면 한 글자마다 통째로 다시 그리지 않고, 치는 게 0.15초 멈추면 그린다.
       지울 때(빈칸)·검색 버튼(엔터)은 바로. 작은 목록(테스트 샘플)은 예전처럼 바로 그린다. */
    let queryTimer = 0;
    const onQuery = (e) => {
      if (!e.target || e.target.id !== 'cu-q') return;
      if (st.q === e.target.value) return;
      st.q = e.target.value;
      selectedId = '';
      clearTimeout(queryTimer);
      if (data.customers.length > 300 && st.q.trim() && e.type === 'input') {
        queryTimer = setTimeout(afterQuery, 150);
        return;
      }
      afterQuery();
    };
    function afterQuery() {
      queryTimer = 0;
      paintFind();
      // 검색창이 고정된 상태로 다시 찾으면 결과의 첫 줄부터 보인다.
      const stick = host.querySelector('.cu-stick');
      if (stick?.getBoundingClientRect && window.scrollY > 0) {
        const top = host.querySelector('.cu-tools').getBoundingClientRect().top;
        const delta = top - stick.getBoundingClientRect().bottom;
        if (!desktop?.matches && delta < 0) window.scrollBy(0,delta);
      }
    }
    const metrics = {total:'할부금 + 위약금',penalty:'위약금',principal:'잔여 할부금'};
    function parseWon(raw, signed=false) {
      const v = raw.trim();
      if (!v) return null;
      if ((!signed && v.startsWith('-')) || !/^-?(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(v)) return NaN;
      const n = Number(v.replaceAll(',',''));
      return Math.abs(n) <= 99999999999 ? n : NaN;
    }
    function editFilter(e) {
      const field = e.target.dataset?.cf;
      if (!field) return;
      filters[field] = field==='include'?e.target.checked:e.target.value;
      paintFind();
    }
    host.addEventListener('input', editFilter);
    host.addEventListener('change', editFilter);
    host.addEventListener('click', e=>{
      if (!e.target.closest('[data-clear-find]')) return;
      st.q=''; st.soon=false;
      Object.assign(filters,{date:opts.today?opts.today():ymd(new Date()),metric:'total',limit:'',include:false,method:'cycle'});
      host.innerHTML='';
      renderFind();
    });
    host.addEventListener('input', e=>{
      const k = e.target.dataset?.deposit;
      if (!k) return;
      const key=e.target.closest('[data-ledger]').dataset.ledger;
      const record=deposits.get(key) || {gr:'',received:''};
      record[k]=e.target.value;
      saveDeposit(key,record);
      updateLedger();
    });
    host.addEventListener('click', e=>{
      const align = e.target.closest('[data-align-seller]');
      if (align) { st.seller=st.settleSeller=align.dataset.alignSeller; render(); return; }
      const status = e.target.closest('[data-ledger-filter]');
      if (status) { ledgerFilter=status.dataset.ledgerFilter; updateLedger(); return; }
      if (e.target.closest('[data-layout]')) { tableView=!tableView; renderFind(); return; }
      const copy = e.target.closest('[data-cu-copy]');
      if (copy) { copyText(copy, copy.dataset.cuCopy); return; }
      if (e.target.closest('[data-cu-more]')) { st.more=!st.more; paintMore(); return; }
      if (!e.target.closest('[data-fill]')) return;
      const line=e.target.closest('[data-ledger]');
      const g=settleGroups().find(x=>x.key===line.dataset.ledger);
      const record=deposits.get(g.key) || {gr:'',received:''};
      record.received=num(calc.settlement(g.t,parseWon(record.gr,true)??0).expected);
      saveDeposit(g.key,record);
      line.querySelector('[data-deposit="received"]').value=record.received;
      updateLedger();
    });
    // 편집 중에는 줄을 고정하고 입력이 끝날 때만 천 단위 구분 기호를 붙인다.
    host.addEventListener('beforeinput', e => {
      const k = e.target.dataset?.deposit;
      if (!k && e.target.dataset?.cf !== 'limit') return;
      const input = e.target;
      const value = input.value;
      if (!value.includes(',') || !Number.isFinite(parseWon(value, k === 'gr'))) return;
      if (input.selectionStart === 0 && input.selectionEnd === value.length) return;
      // 쉼표만 지우고 선택 범위를 보존해야 전체 선택 후 입력한 금액이 기존 값 뒤에 붙지 않는다.
      const position = i => value.slice(0, i).replaceAll(',', '').length;
      const start = position(input.selectionStart), end = position(input.selectionEnd);
      input.value = value.replaceAll(',', '');
      input.setSelectionRange(start, end);
    });
    host.addEventListener('focusout', e => {
      const k = e.target.dataset?.deposit, limit = e.target.dataset?.cf === 'limit';
      if (!k && !limit) return;
      const n = parseWon(e.target.value, k === 'gr');
      if (Number.isFinite(n)) {
        e.target.value = num(n);
        if (limit) filters.limit = e.target.value;
        else {
          const key = e.target.closest('[data-ledger]').dataset.ledger;
          const record = deposits.get(key);
          if (record) { record[k] = e.target.value; saveDeposit(key,record); }
        }
      }
      if (k && ledgerFilter !== 'all') requestAnimationFrame(() => { if (st.tab === 'settle') filterLedger(); });
    });
    host.addEventListener('input', onQuery);
    host.addEventListener('compositionend', onQuery);
    host.addEventListener('search', onQuery);
    host.addEventListener('change', (e) => {
      const s = e.target.closest('[data-cu-sel]');
      if (!s) return;
      if (['seller','settleSeller'].includes(s.dataset.cuSel)) st.seller = st.settleSeller = s.value;
      else st[s.dataset.cuSel] = s.value;
      render();
    });
    host.addEventListener('click', (e) => {
      const fold = e.target.closest('[data-cu-fold]');
      if (fold) {
        const rec = fold.closest('#cu-record'), box = rec && rec.querySelector('.cu-inline');
        if (box) box.remove();
        const main = rec ? rec.querySelector('.cu-record-actions [data-cu-fold]') : fold;
        if (main) { main.removeAttribute('data-cu-fold'); main.setAttribute('data-cu-open', selectedId); main.textContent = main.dataset.label || '상세 보기'; }
        if (main && !fold.isConnected) main.focus({preventScroll:true});
        if (rec) rec.scrollTo ? rec.scrollTo({ top: 0, behavior: 'smooth' }) : (rec.scrollTop = 0);
        return;
      }
      const open = e.target.closest('[data-cu-open]');
      if (open) {
        const rec = open.closest('.cu-record-actions') && open.closest('#cu-record');
        if (rec) open.dataset.label = open.textContent;
        renderDetail(open.dataset.cuOpen, rec || undefined); return;
      }
      if (e.target.closest('[data-cu-soon]')) { st.soon = !st.soon; renderFind(); return; }
      if (e.target.closest('[data-cu-showall]')) {
        st.soon = false; filters.limit = '';
        const lim = host.querySelector('[data-cf="limit"]'); if (lim) lim.value = '';
        renderFind(); return;
      }
      const mb = e.target.closest('[data-cu-month]');
      if (mb) {
        const [y, m] = st.month.split('-').map(Number);
        const d = new Date(y, m - 1 + Number(mb.dataset.cuMonth), 1);
        st.month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        render();
        return;
      }
      if (e.target.closest('[data-cu-retry]')) { loadState = 'idle'; loadError = ''; ensureLoad(); render(); return; }
    });
    host.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229 || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (st.tab === 'find' && desktop?.matches) {
        const input = e.target.id === 'cu-q';
        const pick = e.target.closest('[data-pick]');
        const tr = e.target.closest('.cu-find tr[data-cu-open]');
        const rec = host.querySelector('#cu-record');
        if (e.key === 'Escape' && rec?.querySelector('.cu-inline')) {
          e.preventDefault();
          rec.querySelector('[data-cu-fold]').click();
          host.querySelector('.cu-pick[aria-pressed="true"]')?.focus({preventScroll:true});
          return;
        }
        if ((input || pick || tr) && ['ArrowDown','ArrowUp','Enter'].includes(e.key)) {
          const current = pick || tr || host.querySelector('.cu-pick[aria-pressed="true"],.cu-find tr[data-cu-open]');
          if (!current) return;
          e.preventDefault();
          if (e.key === 'Enter') {
            if (rec) {
              const action = rec.querySelector('.cu-record-actions [data-cu-open]');
              action?.click();
              rec.querySelector('.cu-inline-head button')?.focus({preventScroll:true});
            } else current.click();
          } else {
            const target = input && !rec ? current : (e.key === 'ArrowDown' ? current.nextElementSibling : current.previousElementSibling) || current;
            if (target.matches('[data-pick]')) target.click();
            target.focus({preventScroll:true});
            target.scrollIntoView({block:'nearest'});
          }
          return;
        }
      }
      if (e.key !== 'Enter') return;
      /* 줄 자체에 초점이 있을 때만 — 안의 단추는 click 이 따로 온다. preventDefault 가 없으면 같은 Enter 가 닫기 단추까지 눌러 바로 닫힌다 */
      if (!e.target.matches || !e.target.matches('tr[data-cu-open]')) return;
      e.preventDefault();
      renderDetail(e.target.dataset.cuOpen);
    });
    /* 2026-12-31 뮤즈 #676 · 종훈 '고쳐': 접힌 칸(가입·할부 조건 등)을 펼치면 펼친 내용이 보이게 살짝 내려 주고,
       PC 상세 칸이 아래로 더 있으면 아래 끝을 흐리게(.is-more) 해서 더 내릴 수 있다는 걸 보여 준다 */
    const markMore = () => {
      const rec = host.querySelector('#cu-record');
      if (!rec || !rec.classList || typeof rec.appendChild !== 'function' || typeof rec.querySelector !== 'function') return;
      /* 뮤즈 #676 14:23 · 종훈 '둘 다 고쳐': 흐림을 진하게 + 화살표는 누르면 아래로 내려가는 진짜 버튼 */
      let wrap = rec.querySelector(':scope > .cu-more-wrap');
      if (!wrap && document.createElement) {
        wrap = document.createElement('div');
        wrap.className = 'cu-more-wrap';
        wrap.innerHTML = '<button type="button" class="cu-down" data-cu-down aria-label="아래로 더 보기" tabindex="-1"></button>';
      }
      if (wrap && rec.lastElementChild !== wrap) rec.appendChild(wrap);
      rec.classList.toggle('is-more', rec.scrollHeight - rec.clientHeight - rec.scrollTop > 6);
    };
    let moreFrame = 0;
    const nextFrame = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (f) => setTimeout(f, 16);
    const queueMore = () => { if (!moreFrame) moreFrame = nextFrame(() => { moreFrame = 0; markMore(); }); };
    host.addEventListener('scroll', queueMore, true);
    host.addEventListener('toggle', queueMore, true);
    if (typeof MutationObserver === 'function') new MutationObserver(queueMore).observe(host, { childList: true, subtree: true });
    window.addEventListener?.('resize', queueMore);
    host.addEventListener('click', (e) => {
      const more = e.target.closest && e.target.closest('[data-cu-down]');
      const rec = more && more.closest('#cu-record');
      if (rec) rec.scrollBy({ top: Math.round(rec.clientHeight * 0.7), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      queueMore(); setTimeout(() => { try { markMore(); } catch (_) {} }, 450);
    });
    const scroller = (el) => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const y = getComputedStyle(p).overflowY;
        if ((y === 'auto' || y === 'scroll') && p.scrollHeight > p.clientHeight + 1) return p;
      }
      return null;
    };
    const reveal = (d) => {
      if (!d.open || !d.isConnected) return;
      const box = scroller(d), r = d.getBoundingClientRect();
      let top, bottom;
      if (box) {
        const c = box.getBoundingClientRect();
        const head = box.querySelector(':scope > .cu-profile, :scope .cu-inline-head, .cu-sheet-head');
        const hb = head && getComputedStyle(head).position === 'sticky' ? head.getBoundingClientRect().bottom : c.top;
        top = Math.max(c.top, hb) + 8; bottom = c.bottom - 12;
      } else {
        const tabs = document.querySelector('#tabs');
        top = (tabs ? Math.max(0, tabs.getBoundingClientRect().bottom) : 0) + 8; bottom = window.innerHeight - 12;
      }
      const over = Math.min(r.bottom - bottom, r.top - top);
      if (over <= 0) return;
      const opt = { top: over, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' };
      if (box) box.scrollBy(opt); else window.scrollBy(opt);
    };
    document.addEventListener('click', (e) => {
      const sum = e.target.closest && e.target.closest('summary');
      const d = sum && sum.parentElement;
      if (!d || d.tagName !== 'DETAILS' || d.open || !(host.contains(d) || d.closest('.cu-modal'))) return;
      setTimeout(() => { try { reveal(d); } catch (_) {} }, 60);
    });
    document.addEventListener('click', (e) => {
      const m = e.target.closest('.cu-modal');
      if (!m) return;
      const open = e.target.closest('.cu-modal [data-cu-open]');
      if (open) { renderDetail(open.dataset.cuOpen); return; }
      const copy = e.target.closest('[data-cu-copy]');
      if (copy) { copyText(copy, copy.dataset.cuCopy); return; }
      if (e.target.closest('[data-cu-close]') || e.target === m) closeDetail();
    });
    if (window.addEventListener) window.addEventListener('popstate', () => { if (st.openId) closeDetail(true); });
    document.addEventListener('keydown', (e) => {
      if (!st.openId) return;
      if (e.key === 'Escape') { closeDetail(); return; }
      if (e.key !== 'Tab') return;
      const all = [...document.querySelectorAll('.cu-modal :is(button,a[href],input,select,summary)')].filter((x) => !x.disabled && x.checkVisibility());
      const edge = e.shiftKey ? all[0] : all[all.length - 1];
      if (document.activeElement === edge) { e.preventDefault(); (e.shiftKey ? all[all.length - 1] : all[0]).focus(); }
    });

    return {
      show(tab) {
        if (tab) st.tab = ['find', 'sales', 'settle'].includes(tab) ? tab : 'find';
        render();
      },
      clearSession() {
        loadEpoch++;
        deposits.clear();
        draftAvailable = false;
        Object.assign(data,{customers:[], sales:[], settle:[], vendors:[], wired:0});
        vendorVat.clear();
        loadState = 'idle';
        backupDay = BACKUP_DAY;
        closeDetail(true);
        this.reset();
        row.innerHTML = '';
      },
      reset() {
        selectedId=''; tableView=false; st.more=false; st.tab='find'; st.q=''; st.soon=false;
        st.telco=''; st.vendor=''; ledgerFilter='all';
        if (!deposits.size) { st.month=''; st.seller=DEFAULT_SELLER; st.settleSeller='전체'; }
        today=opts.today ? opts.today() : ymd(new Date());
        Object.assign(filters,{date:today,metric:'total',limit:'',include:false,method:'cycle'}); closeDetail(); host.innerHTML = ''; },
      close: closeDetail
    };
  }

  window.createCustomers = create;
})();
