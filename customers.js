/* 고객관리 (#/customers) — 2026-12-29 종훈 님 요청 (#634 제로노트 백업·조회)
   ▶ 지금은 '테스트 모드'다. 화면에 나오는 고객·판매·거래처는 전부 이 파일이 만든 가짜 샘플이고,
     DB·드라이브·제로노트 어디에도 연결하지 않는다. (실자료 연결은 화면 완성도 80~90% 뒤 2단계)
   ▶ 칸 이름은 제로노트 '01_고객관리' 백업 파일의 열 이름을 그대로 따랐다(값은 하나도 옮기지 않음).
   ▶ 세 화면: 고객 조회(검색 → 선택 → 상세·자동 계산) · 판매수익(월별) · 거래처별정산(월별 묶음)
   ▶ 계산은 전부 '참고용'. 통신사별 위약금·반환금 산식은 실제 전산과 다를 수 있다. */
(function () {
  'use strict';

  const BACKUP_DAY = '2026-12-29';   // 샘플 백업 기준일 (실자료 단계에선 적재 기록에서 읽는다)

  /* ---------- 가짜 샘플 데이터 (고정 시드 — 새로고침해도 같은 값) ---------- */
  function rng(seed) {
    let s = seed >>> 0;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }
  const R = rng(20261229);
  const pick = (a) => a[Math.floor(R() * a.length)];
  const between = (lo, hi) => lo + Math.floor(R() * (hi - lo + 1));
  const round100 = (n) => Math.round(n / 100) * 100;

  const SURNAMES = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오', '서', '신', '권'];
  /* 샘플 거래처 — 실제 거래처 이름은 안 쓴다. vat: 10 = 정산입금액 기준 VAT 10%, 133 = 소득세 13.3% */
  const VENDORS = [
    { name: '샘플거래처A', telco: 'SKT', vat: 10 },
    { name: '샘플거래처B', telco: 'KT', vat: 133 },
    { name: '샘플거래처C', telco: 'LG U+', vat: 10 },
    { name: '샘플거래처D', telco: 'LG U+', vat: 133 },
    { name: '샘플알뜰E', telco: 'KT M mobile', vat: 10 },
    { name: '샘플알뜰F', telco: 'U+유모바일', vat: 10 }
  ];
  const MODELS = [
    { code: 'SM-S931N', name: '갤럭시 S25', price: 1155000 },
    { code: 'SM-S938N', name: '갤럭시 S25 울트라', price: 1698400 },
    { code: 'SM-A366N', name: '갤럭시 A36', price: 499400 },
    { code: 'SM-A166N', name: '갤럭시 버디4', price: 319000 },
    { code: 'SM-F966N', name: '갤럭시 Z 폴드7', price: 2379300 },
    { code: 'AIP16-128', name: '아이폰 16', price: 1250000 },
    { code: '비구매', name: '유심만', price: 0 }
  ];
  const PLANS = {
    'SKT': ['5GX 프라임', '5GX 레귤러', '라이트 39', '베이직플러스'],
    'KT': ['초이스 베이직', '5G 심플 110GB', '요고 30', '베이직 30GB'],
    'LG U+': ['5G 프리미어 에센셜', '5G 스탠다드', '5G 라이트+'],
    'KT M mobile': ['M 알뜰 안심', 'M 데이터 선택 7GB'],
    'U+유모바일': ['LTE USIM 7GB', 'LTE 다이렉트 15GB']
  };
  const FEES = { '5GX 프라임': 89000, '5GX 레귤러': 69000, '라이트 39': 39000, '베이직플러스': 33000, '초이스 베이직': 90000, '5G 심플 110GB': 69000, '요고 30': 30000, '베이직 30GB': 49000, '5G 프리미어 에센셜': 85000, '5G 스탠다드': 75000, '5G 라이트+': 55000, 'M 알뜰 안심': 5900, 'M 데이터 선택 7GB': 16500, 'LTE USIM 7GB': 11000, 'LTE 다이렉트 15GB': 22000 };

  function ymd(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  function addMonths(s, n) {
    const [y, m, d] = s.split('-').map(Number);
    const t = new Date(y, m - 1 + n, d);
    return ymd(t);
  }
  function dayDiff(a, b) { return Math.round((Date.parse(b + 'T00:00:00') - Date.parse(a + 'T00:00:00')) / 86400000); }

  function makeSample() {
    const rows = [];
    let n = 0;
    const one = (over = {}) => {
      n += 1;
      const vendor = over.vendor || (R() < 0.8 ? pick(VENDORS.slice(0, 4)) : pick(VENDORS.slice(4)));
      const telco = vendor.telco;
      const mvno = /mobile|유모바일/.test(telco);
      const model = over.model || (mvno ? MODELS[6] : pick(MODELS.slice(0, 6)));
      const plan = pick(PLANS[telco]);
      const disc = mvno || model.code === '비구매' ? '선택약정' : pick(['공시지원금', '선택약정', '공시지원금']);
      const gongsi = disc === '공시지원금' ? round100(model.price * (0.15 + R() * 0.25)) : 0;
      const installBase = model.price ? Math.max(0, model.price - gongsi - round100(R() * 200000)) : 0;
      const base = mvno ? between(5, 20) * 10000 : between(15, 75) * 10000;
      const extra = R() < 0.4 ? between(1, 6) * 10000 : 0;
      const cash = R() < 0.35 ? between(3, 30) * 10000 : 0;
      const activation = over.activation || '2026-12-' + String(between(1, 27)).padStart(2, '0');
      const sur = over.surname || pick(SURNAMES);
      const name = over.name || `${sur}샘플${String(n).padStart(2, '0')}`;
      const yy = between(50, 99), mm = between(1, 12), dd = between(1, 28);
      rows.push(Object.assign({
        id: 'S' + String(n).padStart(3, '0'),
        구분: over.구분 || '무선',
        고객명: name,
        연락처: over.연락처 || `010-0000-${String(1000 + n * 37).slice(-4)}`,
        '주민번호(앞)': `${yy}${String(mm).padStart(2, '0')}${String(dd).padStart(2, '0')}`,
        개통일: activation,
        통신사: telco,
        상품구분: 'CONSULT',
        가입유형: pick(['번호이동', '기기변경', '번호이동', '신규']),
        개통모델: model.code,
        모델명: model.name,
        출고가: model.price,
        공시지원금: gongsi,
        할인유형: disc,
        할부원금: installBase,
        할부개월: 24,
        요금제: plan,
        월정액: FEES[plan] || 0,
        월약정할인: disc === '선택약정' ? Math.round((FEES[plan] || 0) * 0.25) : 0,
        변경요금제: R() < 0.3 ? pick(PLANS[telco]) : '',
        변경등록일: '',
        복지할인: R() < 0.1 ? '기초연금' : '',
        선할인카드: '',
        청구할인카드: R() < 0.15 ? '샘플제휴카드' : '',
        결합유형: R() < 0.3 ? '가족결합' : '',
        휴대폰보험: !mvno && R() < 0.4 ? '파손보험' : '',
        부가서비스: R() < 0.3 ? '컬러링' : '',
        거래처: vendor.name,
        판매자: over.판매자 || '본인',
        일련번호: '',
        기본리베이트: base,
        추가정책: extra,
        중고폰회수: R() < 0.15 ? 50000 : 0,
        차감정책: R() < 0.3 ? -between(1, 5) * 10000 : 0,
        번호이동수수료: R() < 0.2 ? 8000 : 0,
        기타추가: 0,
        가입비지원: 0,
        usim지원: R() < 0.5 ? 8800 : 0,
        위약금수납: R() < 0.1 ? between(5, 20) * 10000 : 0,
        추가공시지원: gongsi ? Math.round(gongsi * 0.15 / 100) * 100 : 0,
        할부수납: 0,
        단말할부지원: R() < 0.2 ? between(5, 30) * 10000 : 0,
        고객에게받은돈: R() < 0.1 ? between(1, 10) * 10000 : 0,
        현금지원: cash,
        현금지원약속일: cash ? activation : '',
        현금지원계좌: '',
        상담메모: '샘플 상담메모',
        판매메모: '',
        상태: over.상태 || '정상'
      }, over.fields || {}));
    };
    for (let i = 0; i < 16; i++) one();                                  // 이번 달(12월) 개통
    for (let i = 0; i < 8; i++) one({ activation: '2026-11-' + String(between(1, 30)).padStart(2, '0') });
    for (let i = 0; i < 8; i++) one({ activation: addMonths('2026-01-15', -between(1, 18)) });
    /* 검증용 케이스 (예스분석 C#1039 5번) */
    one({ name: '박샘플동명', 연락처: '010-0000-7001', activation: '2026-12-05' });          // 동명이인 ①
    one({ name: '박샘플동명', 연락처: '010-0000-7002', activation: '2025-03-10' });          // 동명이인 ②
    one({ name: '최샘플다회선', 연락처: '010-0000-7100', activation: '2026-12-11' });        // 다회선 ①
    one({ name: '최샘플다회선', 연락처: '010-0000-7100', activation: '2024-09-02' });        // 다회선 ② (같은 번호, 예전 회선)
    one({ name: '정샘플유선', 구분: '유선', vendor: VENDORS[1], activation: '2026-12-08', model: MODELS[6], fields: { 요금제: '인터넷 500M + TV', 월정액: 38500, 통신사: 'KT', 개통모델: '인터넷', 모델명: '인터넷+TV' } });
    one({ name: '한샘플취소', activation: '2026-12-14', 상태: '취소' });
    one({ name: '오샘플환수', activation: '2026-11-20', 상태: '환수' });
    one({ name: '서샘플타판매', activation: '2026-12-09', 판매자: '타판매자' });
    one({ name: '강샘플만료', activation: addMonths(BACKUP_DAY, -23) });                    // 약정 만료 임박(약 D-30)
    one({ name: '윤샘플알뜰', vendor: VENDORS[4], activation: '2026-12-18' });
    return rows;
  }

  const DATA = makeSample();

  /* ---------- 계산 ---------- */
  const won = (n) => (Number(n) || 0).toLocaleString('ko-KR') + '원';
  const num = (n) => (Number(n) || 0).toLocaleString('ko-KR');
  const digits = (s) => String(s || '').replace(/\D/g, '');
  const vendorOf = (name) => VENDORS.find((v) => v.name === name) || { vat: 10 };

  function money(r) {
    const rebate = r.기본리베이트 + r.추가정책 + r.중고폰회수 + r.차감정책 + r.기타추가;
    const support = r.가입비지원 + r.usim지원 + r.위약금수납 + r.추가공시지원 + r.할부수납 + r.단말할부지원 + r.현금지원 - r.고객에게받은돈;
    const margin = rebate - support;
    const v = vendorOf(r.거래처).vat;
    const vat = Math.max(0, Math.round(v === 133 ? margin * 0.133 : margin / 11));
    return { rebate, support, margin, vat, net: margin - vat, port: r.번호이동수수료, settle: margin - r.번호이동수수료 };
  }

  function contract(r, today) {
    const months = Number(r.할부개월) || 24;
    const end = addMonths(r.개통일, months);
    const used = Math.max(0, dayDiff(r.개통일, today));
    const total = Math.max(1, dayDiff(r.개통일, end));
    const left = dayDiff(today, end);
    const ratioLeft = Math.max(0, Math.min(1, left / total));
    const leftInstall = Math.round(r.할부원금 * ratioLeft / 10) * 10;
    /* 공시 위약금 — 단순 일할(참고용). 실제는 통신사별 구간 감소율이 다르다. */
    const penalty = r.할인유형 === '공시지원금' ? Math.round((r.공시지원금 + r.추가공시지원) * ratioLeft / 10) * 10 : 0;
    /* 선택약정 반환금 — 받은 할인 누적을 단순 추정(참고용). 실제는 사용 기간별 반환율이 다르다. */
    const usedMonths = Math.min(months, Math.floor(used / 30));
    const refund = r.할인유형 === '선택약정' && left > 0 ? Math.round(r.월약정할인 * usedMonths * 0.5 / 10) * 10 : 0;
    return { months, end, used, left, leftInstall, penalty, refund };
  }

  /* ---------- 화면 ---------- */
  function create(opts) {
    const host = opts.host, row = opts.row;
    const esc = opts.esc || ((s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
    const today = opts.today ? opts.today() : ymd(new Date());
    const st = { tab: 'find', q: '', soon: false, month: today.slice(0, 7), mine: false, telco: '', vendor: '', openId: '' };

    function paintRow() {
      const tabs = [
        { k: 'find', l: '고객 조회', n: DATA.length },
        { k: 'sales', l: '판매수익', n: monthRows().length },
        { k: 'settle', l: '거래처별정산', n: settleGroups().length }
      ];
      row.innerHTML = `<div class="ln-filters cu-tabs" role="tablist" aria-label="고객관리">${tabs.map((t) =>
        `<button type="button" class="ln-filter${st.tab === t.k ? ' active' : ''}" data-cu-tab="${t.k}" role="tab" aria-pressed="${st.tab === t.k}">${esc(t.l)} <span class="ln-n">${t.n}</span></button>`).join('')}</div>
        <span class="cu-test" title="가짜 샘플 데이터만 보여 줘요. 실제 고객 자료는 연결 전이에요.">테스트 모드</span>`;
    }

    function banner() {
      return `<p class="cu-banner">가짜 샘플 ${DATA.length}건 · 백업 기준일 ${esc(BACKUP_DAY)}(샘플) · 실자료 연결 전</p>`;
    }

    /* --- 고객 조회 --- */
    /* 2026-12-29 검색 고침: 띄어쓰기로 나눈 낱말이 모두 맞아야 나오고(순서 상관없음), 띄어쓰기·하이픈은 무시한다.
       숫자 3자리 이상은 연락처·주민번호(앞)도 본다 — '1074'·'0000-1074'·'01000001074' 다 같은 번호. */
    const squash = (t) => String(t || '').toLowerCase().replace(/[\s\-_.()·]/g, '');
    function rowMatches(r, tokens) {
      const text = squash([r.고객명, r.구분, r.통신사, r.개통모델, r.모델명, r.요금제, r.변경요금제, r.거래처, r.판매자, r.가입유형, r.상태].join(' '));
      const tel = digits(r.연락처), birth = r['주민번호(앞)'];
      return tokens.every((tk) => {
        if (text.includes(squash(tk))) return true;
        const d = digits(tk);
        return d.length >= 3 && d.length === tk.replace(/[\s\-]/g, '').length && (tel.includes(d) || birth.startsWith(d));
      });
    }
    function findRows() {
      const tokens = st.q.trim().split(/\s+/).filter(Boolean);
      let list = DATA.slice();
      if (tokens.length) {
        const whole = squash(st.q);
        list = list.filter((r) => rowMatches(r, tokens) || (tokens.length > 1 && rowMatches(r, [whole])));
      }
      if (st.soon) list = list.filter((r) => { const c = contract(r, today); return c.left >= 0 && c.left <= 60; });
      return list.sort((a, b) => (a.개통일 < b.개통일 ? 1 : a.개통일 > b.개통일 ? -1 : 0));
    }
    /* 검색칸은 한 번만 만들고 결과 부분만 다시 그린다.
       (예전엔 글자 칠 때마다 검색칸까지 새로 만들어서, 폰 한글 자판에서 조합 중인 글자가 끊기고 검색이 안 됐다) */
    function renderFind() {
      if (!host.querySelector('#cu-q')) {
        host.innerHTML = `${banner()}
        <div class="cu-tools">
          <label class="ln-search cu-search">
            <span class="ln-search-ic" aria-hidden="true">⌕</span>
            <input type="search" id="cu-q" placeholder="이름 · 번호 뒷자리 · 모델 · 요금제" aria-label="고객 검색" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">
          </label>
          <button type="button" class="ln-filter" data-cu-soon aria-pressed="false">약정 만료 60일 안</button>
        </div>
        <div id="cu-results"></div>`;
        host.querySelector('#cu-q').value = st.q;
      }
      const soon = host.querySelector('[data-cu-soon]');
      if (soon) { soon.classList.toggle('active', st.soon); soon.setAttribute('aria-pressed', String(st.soon)); }
      paintFind();
    }
    function paintFind() {
      const box = host.querySelector('#cu-results');
      if (!box) return;
      const list = findRows();
      const body = list.map((r) => {
        const c = contract(r, today);
        const dd = c.left >= 0 && c.left <= 60 ? `<span class="cu-dd">만료 D-${c.left}</span>` : '';
        const tag = r.상태 !== '정상' ? `<span class="cu-st is-${r.상태 === '취소' ? 'cancel' : 'back'}">${esc(r.상태)}</span>` : '';
        return `<tr data-cu-open="${esc(r.id)}" tabindex="0">
          <td class="cu-k">${esc(r.구분)}</td>
          <td class="cu-name"><b>${esc(r.고객명)}</b>${tag}<span class="cu-sub">${esc(r['주민번호(앞)'])}</span></td>
          <td class="cu-tel">${esc(r.연락처)}</td>
          <td>${esc(r.통신사)}</td>
          <td class="cu-dev">${esc(r.모델명)}<span class="cu-sub">${esc(r.요금제)}</span></td>
          <td class="cu-day">${esc(r.개통일)}${dd}</td>
          <td class="cu-go"><button type="button" class="ln-btn" data-cu-open="${esc(r.id)}">선택</button></td>
        </tr>`;
      }).join('');
      box.innerHTML = `<p class="cu-count">${list.length}건${st.q.trim() ? ` · '${esc(st.q.trim())}' 검색` : ''} · 최신 개통일 순</p>
        ${list.length ? `<div class="cu-tablewrap"><table class="cu-table cu-find">
          <thead><tr><th>구분</th><th>고객명</th><th>연락처</th><th>통신사</th><th>단말(요금제)</th><th>개통일</th><th></th></tr></thead>
          <tbody>${body}</tbody></table></div>` : '<p class="cu-empty">맞는 고객이 없어요. 이름 한 글자나 번호 뒷자리로도 찾아져요.</p>'}`;
    }

    function field(k, v, cls) {
      const val = v == null || v === '' || v === 0 ? '—' : v;
      return `<div class="cu-f${cls ? ' ' + cls : ''}"><dt>${esc(k)}</dt><dd>${esc(val)}</dd></div>`;
    }
    function renderDetail(id) {
      const r = DATA.find((x) => x.id === id);
      if (!r) return;
      const c = contract(r, today);
      const m = money(r);
      const others = DATA.filter((x) => x.id !== r.id && (digits(x.연락처) === digits(r.연락처) || x.고객명 === r.고객명));
      const sec = (title, items) => `<section class="cu-sec"><h3>${esc(title)}</h3><dl class="cu-grid">${items.join('')}</dl></section>`;
      const leftTxt = c.left >= 0 ? `${num(c.left)}일` : `만료 후 ${num(-c.left)}일`;
      const sheet = document.createElement('div');
      sheet.className = 'cu-modal';
      sheet.setAttribute('role', 'dialog');
      sheet.setAttribute('aria-modal', 'true');
      sheet.setAttribute('aria-label', r.고객명 + ' 상세');
      sheet.innerHTML = `<div class="cu-sheet">
        <div class="cu-sheet-head">
          <div><b class="cu-sheet-name">${esc(r.고객명)}</b> <span class="cu-sub">${esc(r.구분)} · ${esc(r.통신사)} · ${esc(r.개통일)} 개통</span></div>
          <button type="button" class="cu-x" data-cu-close aria-label="닫기">✕</button>
        </div>
        <section class="cu-calc">
          <h3>오늘 기준 자동 계산 <span class="cu-note">참고용 · ${esc(r.할인유형)} ${c.months}개월 · ${esc(today)} 기준</span></h3>
          <dl class="cu-grid cu-calc-grid">
            ${field('사용일수', num(c.used) + '일')}
            ${field('잔여일수', leftTxt, c.left >= 0 && c.left <= 60 ? 'is-soon' : '')}
            ${field('약정 만료일', c.end)}
            ${field('잔여할부금', won(c.leftInstall))}
            ${field(r.할인유형 === '선택약정' ? '선약 반환금(추정)' : '공시 위약금(일할)', won(r.할인유형 === '선택약정' ? c.refund : c.penalty))}
            ${field('할부금+위약금', won(c.leftInstall + (r.할인유형 === '선택약정' ? c.refund : c.penalty)), 'is-sum')}
          </dl>
        </section>
        ${sec('기본', [field('고객명', r.고객명), field('휴대전화(연락처)', r.연락처), field('주민번호(앞)', r['주민번호(앞)']), field('가입유형', r.가입유형), field('거래처', r.거래처), field('판매자', r.판매자), field('상태', r.상태)])}
        ${sec('개통·요금', [field('개통모델', `${r.모델명} (${r.개통모델})`), field('요금제', r.요금제), field('월정액', won(r.월정액)), field('변경요금제', r.변경요금제), field('결합유형', r.결합유형), field('휴대폰보험', r.휴대폰보험), field('부가서비스', r.부가서비스), field('복지할인', r.복지할인), field('청구할인카드', r.청구할인카드)])}
        ${sec('할인·지원금', [field('출고가', won(r.출고가)), field('할인유형', r.할인유형), field('공시지원금', won(r.공시지원금)), field('추가공시지원', won(r.추가공시지원)), field('할부원금', won(r.할부원금)), field('할부개월', r.할부개월 + '개월'), field('월약정할인', won(r.월약정할인)), field('단말할부지원', won(r.단말할부지원)), field('현금지원', won(r.현금지원)), field('현금지원약속일', r.현금지원약속일)])}
        ${sec('정산', [field('기본리베이트', won(r.기본리베이트)), field('추가정책', won(r.추가정책)), field('중고폰회수', won(r.중고폰회수)), field('차감정책', won(r.차감정책)), field('번호이동수수료', won(r.번호이동수수료)), field('고객에게받은돈', won(r.고객에게받은돈)), field('총수익', won(m.rebate)), field('고객지원', won(m.support)), field('순이익', won(m.net), 'is-sum')])}
        ${sec('메모', [field('상담메모', r.상담메모, 'is-wide'), field('판매메모', r.판매메모, 'is-wide')])}
        ${others.length ? `<section class="cu-sec"><h3>같은 이름·번호 다른 기록 ${others.length}건</h3><ul class="cu-others">${others.map((o) =>
          `<li><button type="button" class="cu-link" data-cu-open="${esc(o.id)}">${esc(o.고객명)} · ${esc(o.연락처)} · ${esc(o.통신사)} ${esc(o.모델명)} · ${esc(o.개통일)}</button></li>`).join('')}</ul></section>` : ''}
      </div>`;
      closeDetail();
      document.body.appendChild(sheet);
      document.body.classList.add('cu-lock');
      st.openId = id;
      const x = sheet.querySelector('[data-cu-close]');
      if (x) x.focus();
    }
    function closeDetail() {
      const old = document.querySelector('.cu-modal');
      if (old) old.remove();
      document.body.classList.remove('cu-lock');
      st.openId = '';
    }

    /* --- 판매수익 --- */
    function monthRows() {
      return DATA.filter((r) => r.개통일.slice(0, 7) === st.month)
        .filter((r) => !st.mine || r.판매자 === '본인')
        .filter((r) => !st.telco || r.통신사 === st.telco)
        .filter((r) => !st.vendor || r.거래처 === st.vendor)
        .sort((a, b) => (a.개통일 < b.개통일 ? -1 : a.개통일 > b.개통일 ? 1 : 0));
    }
    function monthBar() {
      const [y, m] = st.month.split('-').map(Number);
      const telcos = Array.from(new Set(DATA.map((r) => r.통신사)));
      return `<div class="cu-tools">
        <div class="cu-month">
          <button type="button" class="cu-mbtn" data-cu-month="-1" aria-label="이전 달">‹</button>
          <b>${y}년 ${m}월</b>
          <button type="button" class="cu-mbtn" data-cu-month="1" aria-label="다음 달">›</button>
        </div>
        <div class="cu-seg" role="group" aria-label="판매자">
          <button type="button" class="${st.mine ? '' : 'on'}" data-cu-mine="0" aria-pressed="${!st.mine}">전체</button>
          <button type="button" class="${st.mine ? 'on' : ''}" data-cu-mine="1" aria-pressed="${st.mine}">본인만</button>
        </div>
        <select class="ln-sel" data-cu-sel="telco" aria-label="통신사"><option value="">통신사 전체</option>${telcos.map((t) => `<option${st.telco === t ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>
        <select class="ln-sel" data-cu-sel="vendor" aria-label="거래처"><option value="">거래처 전체</option>${VENDORS.map((v) => `<option${st.vendor === v.name ? ' selected' : ''}>${esc(v.name)}</option>`).join('')}</select>
      </div>`;
    }
    function sums(list) {
      const t = { n: 0, rebate: 0, support: 0, margin: 0, vat: 0, net: 0, port: 0, settle: 0, off: 0 };
      list.forEach((r) => {
        if (r.상태 !== '정상') { t.off += 1; return; }
        const m = money(r);
        t.n += 1; t.rebate += m.rebate; t.support += m.support; t.margin += m.margin; t.vat += m.vat; t.net += m.net; t.port += m.port; t.settle += m.settle;
      });
      return t;
    }
    function renderSales() {
      const list = monthRows();
      const t = sums(list);
      const body = list.map((r, i) => {
        const m = money(r);
        const off = r.상태 !== '정상';
        return `<tr class="${off ? 'is-off' : ''}" data-cu-open="${esc(r.id)}" tabindex="0">
          <td class="cu-no">${i + 1}</td><td class="cu-day">${esc(r.개통일.slice(5))}</td>
          <td class="cu-name"><b>${esc(r.고객명)}</b>${off ? `<span class="cu-st is-${r.상태 === '취소' ? 'cancel' : 'back'}">${esc(r.상태)}</span>` : ''}</td>
          <td>${esc(r.구분)}</td><td>${esc(r.통신사)}</td><td>${esc(r.거래처)}</td><td>${esc(r.모델명)}</td>
          <td class="cu-num">${num(m.rebate)}</td><td class="cu-num">${num(m.support)}</td><td class="cu-num">${num(m.vat)}</td>
          <td class="cu-num cu-net${m.net < 0 ? ' is-loss' : ''}">${num(m.net)}</td><td>${esc(r.판매자)}</td>
        </tr>`;
      }).join('');
      host.innerHTML = `${banner()}${monthBar()}
        <dl class="cu-sum">
          <div><dt>총 판매</dt><dd>${t.n}건</dd></div>
          <div><dt>총 리베이트</dt><dd>${num(t.rebate)}</dd></div>
          <div><dt>총 지원금</dt><dd>${num(t.support)}</dd></div>
          <div><dt>총 VAT</dt><dd>${num(t.vat)}</dd></div>
          <div class="is-net"><dt>순이익</dt><dd>${num(t.net)}</dd></div>
        </dl>
        <p class="cu-count">${list.length}건${t.off ? ` · 취소·환수 ${t.off}건은 합계에서 뺌` : ''} · 현금지원·기타지원 메뉴는 2단계</p>
        ${list.length ? `<div class="cu-tablewrap"><table class="cu-table cu-sales">
          <thead><tr><th>NO</th><th>개통일</th><th>고객명</th><th>상품</th><th>통신사</th><th>거래처</th><th>모델명</th><th>총수익</th><th>고객지원</th><th>VAT</th><th>순이익</th><th>판매자</th></tr></thead>
          <tbody>${body}</tbody></table></div>` : '<p class="cu-empty">이 달 샘플 판매가 없어요.</p>'}`;
    }

    /* --- 거래처별정산 --- */
    function settleGroups() {
      const map = new Map();
      DATA.filter((r) => r.개통일.slice(0, 7) === st.month && (!st.mine || r.판매자 === '본인')).forEach((r) => {
        const key = r.거래처 + '|' + r.통신사;
        if (!map.has(key)) map.set(key, { vendor: r.거래처, telco: r.통신사, rows: [] });
        map.get(key).rows.push(r);
      });
      return Array.from(map.values()).sort((a, b) => sums(b.rows).settle - sums(a.rows).settle);
    }
    function renderSettle() {
      const groups = settleGroups();
      const all = sums(groups.flatMap((g) => g.rows));
      const body = groups.map((g) => {
        const t = sums(g.rows);
        return `<tr><td class="cu-name"><b>${esc(g.vendor)}</b></td><td>${esc(g.telco)}</td><td class="cu-num">${t.n}</td>
          <td class="cu-num">${num(t.rebate)}</td><td class="cu-num">${num(t.support)}</td><td class="cu-num">${num(t.margin)}</td>
          <td class="cu-num">${num(t.vat)}</td><td class="cu-num">${num(t.net)}</td><td class="cu-num">${num(t.port)}</td><td class="cu-num cu-net">${num(t.settle)}</td></tr>`;
      }).join('');
      host.innerHTML = `${banner()}${monthBar().replace(/<select[\s\S]*<\/select>/, '')}
        <p class="cu-count">${groups.length}개 구분 · 정상 ${all.n}건${all.off ? ` · 취소·환수 ${all.off}건 뺌` : ''} · 월Gr정책(수기 입력)은 2단계</p>
        ${groups.length ? `<div class="cu-tablewrap"><table class="cu-table cu-settle">
          <thead><tr><th>거래처</th><th>통신사</th><th>건수</th><th>총리베이트</th><th>지원금</th><th>마진</th><th>VAT</th><th>순이익</th><th>번이수수료</th><th>정산금액</th></tr></thead>
          <tbody>${body}</tbody>
          <tfoot><tr><td>SUM</td><td></td><td class="cu-num">${all.n}</td><td class="cu-num">${num(all.rebate)}</td><td class="cu-num">${num(all.support)}</td>
            <td class="cu-num">${num(all.margin)}</td><td class="cu-num">${num(all.vat)}</td><td class="cu-num">${num(all.net)}</td><td class="cu-num">${num(all.port)}</td><td class="cu-num cu-net">${num(all.settle)}</td></tr></tfoot>
          </table></div>` : '<p class="cu-empty">이 달 샘플 정산이 없어요.</p>'}`;
    }

    function render() {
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
    const onQuery = (e) => {
      if (!e.target || e.target.id !== 'cu-q') return;
      if (st.q === e.target.value) return;
      st.q = e.target.value;
      paintFind();
    };
    host.addEventListener('input', onQuery);
    host.addEventListener('compositionend', onQuery);
    host.addEventListener('search', onQuery);
    host.addEventListener('change', (e) => {
      const s = e.target.closest('[data-cu-sel]');
      if (!s) return;
      st[s.dataset.cuSel] = s.value;
      render();
    });
    host.addEventListener('click', (e) => {
      const open = e.target.closest('[data-cu-open]');
      if (open) { renderDetail(open.dataset.cuOpen); return; }
      if (e.target.closest('[data-cu-soon]')) { st.soon = !st.soon; renderFind(); return; }
      const mb = e.target.closest('[data-cu-month]');
      if (mb) {
        const [y, m] = st.month.split('-').map(Number);
        const d = new Date(y, m - 1 + Number(mb.dataset.cuMonth), 1);
        st.month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        render();
        return;
      }
      const mine = e.target.closest('[data-cu-mine]');
      if (mine) { st.mine = mine.dataset.cuMine === '1'; render(); }
    });
    host.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const tr = e.target.closest && e.target.closest('tr[data-cu-open]');
      if (tr) renderDetail(tr.dataset.cuOpen);
    });
    document.addEventListener('click', (e) => {
      const m = e.target.closest('.cu-modal');
      if (!m) return;
      const open = e.target.closest('.cu-modal [data-cu-open]');
      if (open) { renderDetail(open.dataset.cuOpen); return; }
      if (e.target.closest('[data-cu-close]') || e.target === m) closeDetail();
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && st.openId) closeDetail(); });

    return {
      show(tab) {
        if (tab) st.tab = ['find', 'sales', 'settle'].includes(tab) ? tab : 'find';
        render();
      },
      reset() { st.tab = 'find'; st.q = ''; st.soon = false; closeDetail(); host.innerHTML = ''; },
      close: closeDetail
    };
  }

  window.createCustomers = create;
})();
