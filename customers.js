/* 고객관리 (#/customers) — 2026-12-29 종훈 님 요청 (#634 제로노트 백업·조회)
   ▶ 지금은 '테스트 모드'다. 화면에 나오는 고객·판매·거래처는 전부 이 파일이 만든 가짜 샘플이고,
     DB·드라이브·제로노트 어디에도 연결하지 않는다. (실자료 연결은 화면 완성도 80~90% 뒤 2단계)
   ▶ 가상 고객번호 사용. 실자료 연결 시 백업 앞자리 열을 그대로 표시하며 고유 식별자로 사용하지 않는다.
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
      const sampleNo = [between(0,99),between(0,99),between(0,99)].map(v => String(v).padStart(2, "0")).join("");
      rows.push(Object.assign({
        id: 'S' + String(n).padStart(3, '0'),
        구분: over.구분 || '무선',
        고객명: name,
        연락처: over.연락처 || `010-0000-${String(1000 + n * 37).slice(-4)}`,
        '고객번호': n===1 ? '001234' : sampleNo,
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
        약정기간: 24,
        할부개월: installBase ? [24, 30, 36, 24][n % 4] : 0,
        할부연율: 5.9,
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
    one({ name: '정샘플번호없음', activation: '2026-12-20', fields: { 고객번호: '' } });          // 고객번호 빈값 (#637)
    // Test cases only. No real customer details.
    Object.assign(rows[0], {고객명:'지원금예시',통신사:'SKT',거래처:VENDORS[0].name,개통일:'2026-12-27',
      개통모델:MODELS[0].code,모델명:MODELS[0].name,출고가:MODELS[0].price,할인유형:'공시지원금',
      공시지원금:550000,추가공시지원:0,할부원금:400000,할부개월:36,월약정할인:0,요금제:'5GX 프라임',월정액:89000});
    Object.assign(rows[1], {고객명:'선약예시',통신사:'KT',거래처:VENDORS[1].name,개통일:'2026-12-26',
      개통모델:MODELS[1].code,모델명:MODELS[1].name,출고가:MODELS[1].price,할인유형:'선택약정',
      공시지원금:0,추가공시지원:50000,할부원금:0,할부개월:0,월약정할인:0,요금제:'초이스 베이직',월정액:90000});
    // 가상 선납금은 고객지원과 별도. 기본 예시로 월 경계와 약정기간 누락도 점검.
    rows.forEach((r,i)=>{ r.선납금 = r.출고가 ? [120000,0,50000,80000][i%4] : 0; });
    Object.assign(rows[1],{개통일:'2026-11-21',월정액:110000,요금제:'선약 110 예시',추가공시지원:100000});
    Object.assign(rows[2],{고객명:'기간확인예시',약정기간:0,통신사:'KT',거래처:VENDORS[1].name,할인유형:'선택약정',
      공시지원금:0,추가공시지원:0,월정액:33000,요금제:'베이직 30GB',월약정할인:0});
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
    return { rebate, support, margin, vat, net: margin - vat, port: Math.abs(r.번호이동수수료), prepaid: Math.abs(r.선납금) };
  }

  const calc = window.YesCustomerBalance;
  function eligible(r) {
    return r.상태 === '정상' && r.구분 === '무선' && ['SKT','KT','LG U+'].includes(r.통신사)
      && ['공시지원금','공통지원금','선택약정'].includes(r.할인유형);
  }
  function contract(r, today) {
    return (eligible(r) && calc && calc.term(r.개통일, r.약정기간, today)) || {left: Infinity};
  }

  function contractInputs(r) {
    const plan = r.할인유형 === '선택약정';
    return {type:plan?'선택약정':'지원금', start:r.개통일, months:r.약정기간,
      carrier:plan?0:r.공시지원금, network:r.추가공시지원, principal:r.할부원금,
      rate:r.할부연율,count:r.할부개월,monthly:r.선약월할인 ?? (r.월약정할인>0?r.월약정할인:Math.round(r.월정액*0.25))};
  }
  function mountBalance(box, r, today, esc, field, options) {
    if (!eligible(r) || !calc || !calc.term(r.개통일, r.약정기간, today)) {
      box.textContent = eligible(r) && ![12,24].includes(r.약정기간) ?
        '약정기간 확인 필요 · 기간이 비어 있거나 0개월이면 만료로 간주하지 않아요.' :
        '계산 제외 · 할부금과 위약금은 정상 상태의 SKT·KT·LG U+ 무선 약정만 추정해요.';
      return;
    }
    const plan = r.할인유형 === '선택약정';
    const input = (name,label,value,max=999999999,step=1) =>
      `<label>${label}<input type="number" name="${name}" value="${esc(value ?? '')}" min="0" max="${max}" step="${step}" placeholder="자동" inputmode="${step===1?'numeric':'decimal'}"></label>`;
    box.innerHTML = `<div class="cb-head"><h3>지금 바꾸면 얼마?</h3><span>예상액, 통신사 확인 필요</span></div>
      <div data-output aria-live="polite"></div>
      <div class="cb-bar">
        <label>기준일 <input type="date" name="asOf" aria-label="계산 기준일" value="${esc(options.date)}"></label>
        <button type="button" data-jump="today">오늘</button>
        <button type="button" data-jump="first">반환율 감소일</button>
        <button type="button" data-jump="end">약정 만료</button>
      </div>
      <div data-more></div>
      <details class="cb-edit"><summary>계산 조건 바꿔 보기</summary>
        <p>가상으로 비교할 수 있어요. 창을 닫으면 초기화됩니다.</p>
        <div class="cb-inputs">
          <label>개통일<input name="start" type="date" value="${esc(r.개통일)}"></label>
          <label>약정 종류<select name="kind"><option>지원금</option><option ${plan?'selected':''}>선택약정</option></select></label>
          <label>약정기간<select name="months"><option value="24">24개월 · 730일</option><option value="12" ${r.약정기간===12?'selected':''}>12개월 · 365일</option></select></label>
          ${input('carrier','이통사 지원금 (원)',r.공시지원금)}
          ${input('network','유통망 반환 대상 (원)',r.추가공시지원)}
          ${input('monthly','선약 월 할인액 (원)',contractInputs(r).monthly)}
          ${input('principal','할부원금 (원)',r.할부원금)}
          ${input('count','할부개월 (일시불 0)',r.할부개월,60)}
          ${input('rate','연 할부율 (%)',r.할부연율,30,0.01)}
          ${input('paid','납부한 회차 (선택)','',60)}
          ${input('accrued','선약 누적 할인액 (원, 선택)','')}
        </div>
        <label class="cb-check"><input type="checkbox" name="include" ${options.include?'checked':''}> 유통망 반환금도 합계에 포함</label>
        <p>납부 회차와 누적 할인액은 선택한 기준일에만 적용돼요. 기준일이나 계약 조건을 바꾸면 다시 자동으로 계산해요.</p>
        <button type="button" data-reset>샘플 조건으로 초기화</button>
      </details>
      <details class="cb-schedule"><summary>월별 잔액 · 위약금 표</summary><div data-schedule></div></details>
      <details><summary>계산 기준 · 주의사항</summary>
        <p>이통사 지원금은 180일까지 전액, 이후에는 지원금 × 잔여일수 ÷ (전체 약정일수 − 180)으로 계산해요. 유통망은 같은 조건으로 반환 약정이 있는 경우만 입력하세요.</p>
        <p>선택약정은 24개월이면 180일, 12개월이면 90일까지 누적 할인액 전액이에요. 이후 누적액에 잔여일수 ÷ (약정일수 − 해당 기준일수)를 곱해요. 누적 할인액은 초기에 늘 수 있어요.</p>
        <p>선약 월 할인액 기본값은 월정액의 25%예요. ${options.method==='cycle'?'개통일 기준으로 지난 개월 수에 남은 구간의 일수 비율을 더해요. 월말은 해당 월 마지막 날로 보정해요.':'달력 월별로 사용일수를 해당 월 일수로 나눠 합쳐요.'} 실제 할인 누계가 있으면 직접 입력하세요. 요금제 변경, 정지, 유예, 특약은 자동 반영되지 않아요.</p>
        <p>할부는 개통 다음 달 같은 날(없으면 월말)부터 원리금 균등 납부로 가정해요. 무이자는 연 0%를 입력하세요. 잔액은 미래 이자를 뺀 원금이에요. 실제 납부일과 반올림 방식에 따라 다를 수 있어요.</p>
        <p>일반 무선 해지 기준이며 요금제 변경 차액정산은 제외해요. 최종 금액은 통신사에서 확인하세요.</p>
      </details>`;
    const el = name => box.querySelector(`[name="${name}"]`);
    const out = box.querySelector('[data-output]');
    const more = box.querySelector('[data-more]');
    const schedule = box.querySelector('[data-schedule]');
    const detail = box.querySelector('.cb-schedule');
    const optional = k => el(k).value === '' && !el(k).validity.badInput ? undefined : el(k).valueAsNumber;
    let params;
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
      for (const k of ['accrued','monthly','carrier']) {
        el(k).disabled = k==='carrier' ? isPlan : !isPlan;
        el(k).parentElement.hidden = el(k).disabled;
      }
      const n = k => el(k).valueAsNumber;
      const p = {type:el('kind').value, start:el('start').value, months:Number(el('months').value),
        principal:n('principal'), count:n('count'), rate:n('rate'), carrier:isPlan?0:n('carrier'),
        monthly:isPlan?n('monthly'):0, network:n('network'), includeNetwork:el('include').checked, method:options.method};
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
        return;
      }
      const a = c.installment;
      const first = calc.plus(p.start,c.hold+1);
      const phase = c.left <= 0 ? '약정 만료' : c.used<=c.hold ?
        (isPlan?'누적 할인액 전액':'이통사 지원금 전액') + ' · '+first+'부터 반환율 감소' :
        '잔여 비율 '+(100*c.left/(c.days-c.hold)).toFixed(1)+'% 적용';
      const moreOpen = !!more.querySelector('details')?.open;   // 기준일을 바꿔도 펼친 상태 유지
      const back = isPlan ? '선택약정 반환금' : '이통사 위약금';
      out.innerHTML = `<div class="cb-total"><span>${date===today?'오늘':esc(date)} 기준 합계</span><b>${won(c.total)}</b></div>
        <dl class="cu-grid cb-key">
          ${field('잔여 할부금',won(a.balance))}
          ${field(back+(p.includeNetwork?' + 유통망':''),won(c.total-a.balance))}
          ${field('약정 만료',(c.left>0?'D-'+num(c.left)+' · ':'만료됨 · ')+c.end)}
        </dl>
        <p>${p.type} ${p.months}개월 · ${phase}${!p.includeNetwork&&c.network?`<br>유통망 반환금 ${won(c.network)}은 합계에서 뺐어요.`:''}</p>`;
      more.innerHTML = `<details${moreOpen?' open':''}><summary>납부 회차 · 사용일수</summary><dl class="cu-grid">
          ${field('사용일수',num(c.used)+'일')}
          ${field('잔여일수',num(Math.max(0,c.left))+'일')}
          ${field('납부 / 전체',p.principal ? a.paid+' / '+p.count+'회' : '할부 없음')}
          ${field('월 납부액 (이자 포함)',won(a.remaining?a.payment:0))}
          ${field(back,won(c.carrier+c.refund))}
          ${field('유통망 반환금'+(p.includeNetwork?'':' (합계 제외)'),won(c.network))}
          ${field(isPlan?'선약 누적 할인액':'이통사 지원금',won(isPlan?c.accrued:p.carrier))}
        </dl>
        <p>${p.principal?'연 '+p.rate+'% · '+a.remaining+'회 남음 · ':''}${optional('paid')!=null||(isPlan&&optional('accrued')!=null)?'직접 입력 반영':'자동 추정'}${isPlan?(options.method==='cycle'?' · 개통일 기준 추정':' · 달력 월 기준 추정'):''}</p></details>`;
      showSchedule();
    }
    function resetActual() { el('paid').value = ''; el('accrued').value = ''; }
    box.addEventListener('input', e=>{
      if (!['paid','accrued','include'].includes(e.target.name)) resetActual();
      if (e.target === el('kind')) el('include').checked = false;
      render();
    });
    detail.addEventListener('toggle',showSchedule);
    box.onclick = e=>{
      if (e.target.closest('[data-reset]')) {
        const fresh = box.cloneNode(false);
        box.replaceWith(fresh);
        mountBalance(fresh,r,today,esc,field,options);
        return;
      }
      const b = e.target.closest('[data-jump]');
      if(!b) return;
      const j = b.dataset.jump;
      const t = calc.term(el('start').value, Number(el('months').value),today);
      if (!t) return;
      el('asOf').value = j==='today'?today:j==='first'?calc.plus(el('start').value,t.hold+1):j==='end'?t.end:j;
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
    const st = { tab: 'find', q: '', soon: false, month: BACKUP_DAY.slice(0, 7), mine: false, telco: '', vendor: '', openId: '', more: false };

    const filters = {date:today,metric:'total',limit:'',include:false,method:'cycle'};
    const deposits = new Map(); // 탭 이동 시 유지하고 화면 초기화 시 폐기
    function paintRow() {
      const tabs = [
        { k: 'find', l: '고객 조회', n: DATA.length },
        { k: 'sales', l: '판매수익', n: monthRows().length },
        { k: 'settle', l: '거래처별정산', n: settleGroups().length }
      ];
      row.innerHTML = `<div class="ln-filters cu-tabs" role="tablist" aria-label="고객관리">${tabs.map((t) =>
        `<button type="button" class="ln-filter${st.tab === t.k ? ' active' : ''}" data-cu-tab="${t.k}" role="tab" aria-selected="${st.tab === t.k}">${esc(t.l)} <span class="ln-n">${t.n}</span></button>`).join('')}</div>
        <span class="cu-test" title="가짜 샘플 데이터만 보여 줘요. 실제 고객 자료는 연결 전이에요.">테스트</span>`;
    }

    function banner() {
      return `<p class="cu-banner"><b>가짜 샘플 ${DATA.length}건</b>백업 기준 ${esc(BACKUP_DAY)} · 실자료 연결 전</p>`;
    }

    /* --- 고객 조회 --- */
    /* 2026-12-29 검색 고침: 띄어쓰기로 나눈 낱말이 모두 맞아야 나오고(순서 상관없음), 띄어쓰기·하이픈은 무시한다.
       숫자 3자리 이상은 연락처·고객번호도 본다 — '1074'·'0000-1074'·'01000001074' 다 같은 번호. */
    const squash = (t) => String(t || '').toLowerCase().replace(/[\s\-_.()·]/g, '');
    function rowMatches(r, tokens) {
      const text = squash([r.고객명, r.구분, r.통신사, r.개통모델, r.모델명, r.요금제, r.변경요금제, r.거래처, r.판매자, r.가입유형, r.상태].join(' '));
      const tel = digits(r.연락처), customerNo = digits(r['고객번호']);
      return tokens.every((tk) => {
        if (text.includes(squash(tk))) return true;
        const d = digits(tk);
        return d.length >= 3 && d.length === tk.replace(/[\s\-]/g, '').length && (tel.includes(d) || customerNo.startsWith(d));
      });
    }
    function findRows() {
      const tokens = st.q.trim().split(/\s+/).filter(Boolean);
      let list = DATA.slice();
      if (tokens.length) {
        const whole = squash(st.q);
        list = list.filter((r) => rowMatches(r, tokens) || (tokens.length > 1 && rowMatches(r, [whole])));
      }
      if (st.soon) list = list.filter(isSoon);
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

    function statusTag(r) {
      return r.상태 === '정상' ? '' :
        `<span class="cu-st is-${r.상태 === '취소' ? 'cancel' : 'back'}">${esc(r.상태)}</span>`;
    }
    function unavailable(r) {
      if (!eligible(r)) return '계산 제외';
      if (![12,24].includes(r.약정기간)) return '약정기간 확인 필요';
      return r.개통일 > filters.date ? '개통 전' : '조건 확인';
    }
    function previewRecord(r, a) {
      const c = contract(r, filters.date);
      const expiry = c.end ? c.end + (c.left > 0 ? ' · D-' + c.left : ' · 만료') : '—';
      const installments = !r.할부원금 ? '할부 없음' : !r.할부개월 ? '기간 확인' :
        r.할부개월 + '개월' + (a ? ' · 잔여 ' + a.remaining + '회' : '');
      const pair = (key, value) => `<div><dt>${key}</dt><dd>${esc(value || '—')}</dd></div>`;
      const memo = [['상담 메모',r.상담메모],['판매 메모',r.판매메모]].filter(([,v])=>v);
      const penalty = r.할인유형 === '선택약정' ? '선택약정 반환금' : '예상 위약금';
      return `<div class="cu-profile">
        <div><h3>${esc(r.고객명)}${statusTag(r)} <span class="cu-carrier">${esc(r.통신사)}</span></h3>
          <div class="cu-phone">${esc(r.연락처 || '연락처 없음')}<span>고객번호 <b>${esc(r.고객번호 || '—')}</b></span></div>
        </div>
        <div class="cu-model"><b>${esc(r.모델명)}</b><span class="cu-sub">${esc(r.개통모델)}</span></div>
      </div>
      <dl class="cu-facts">
        ${pair('개통일',r.개통일)}${pair('가입유형',r.구분+' · '+ r.가입유형)}
        ${pair('요금제',r.요금제)}${pair('월정액',won(r.월정액))}
        ${pair('할인유형',r.할인유형)}${pair('약정 만료',expiry)}
        ${pair('할부원금',won(r.할부원금))}${pair('할부기간',installments)}
      </dl>
      ${a ? `<dl class="cu-cost">
        ${pair('잔여 할부금',won(a.principal))}${pair(penalty+(filters.include?' + 유통망':''),won(a.penalty))}
        ${pair('할부금 + 위약금',won(a.total))}
      </dl>
      <p class="cu-sub">${esc(filters.date)} 기준 예상액 · 유통망 반환금 ${filters.include?'포함':'제외'} · 실제 청구액은 통신사 확인 필요</p>` :
      `<p class="cu-no-calc">${unavailable(r)} · ${!eligible(r)?'정상 상태의 통신 3사 무선 약정만 계산해요.':'상세에서 개통일과 약정 조건을 확인하세요.'}</p>`}
      <div class="cu-record-notes">${memo.length ? memo.map(([k,v])=>`<p><b>${k}</b>${esc(v)}</p>`).join('') : '<p><b>상담 메모</b>등록된 메모가 없어요.</p>'}</div>
      <div class="cu-record-actions">
        ${digits(r.연락처)?`<button type="button" class="ln-btn" data-cu-copy="${esc(r.연락처)}">번호 복사</button>`:''}
        <button type="button" class="ln-btn" data-cu-open="${esc(r.id)}">${eligible(r)?'상세 · 계산':'상세 보기'}</button>
      </div>`;
    }

    function paintSplit(box, list, values, limited) {
      const picked = list.find(r=>r.id===selectedId) || list[0];
      selectedId = picked.id;
      box.innerHTML = `<div class="cu-split">
        <div class="cu-directory">
          <div class="cu-listhead"><b>고객 목록 <span>${list.length}건</span></b>${limited?'낮은 금액 순':'최신 개통일 순'}</div>
          <div class="cu-choices" role="group" aria-label="개통 기록">
          ${list.map((r,i)=>{
            const value = values.get(r);
            return `<button type="button" class="cu-pick" data-pick="${i}" aria-pressed="${r===picked}" aria-controls="cu-record">
              <span class="cu-pick-line"><span><b>${esc(r.고객명)}</b>${statusTag(r)}</span><span>${esc(r.연락처)}</span></span>
              <span class="cu-pick-line"><span>${esc(r.통신사)} · ${esc(r.모델명)}</span><span>${esc(r.개통일)}</span></span>
              <span class="cu-pick-line"><span>${isSoon(r)?`<span class="cu-dd">만료 D-${contract(r,filters.date).left}</span>`:''}</span>
              <strong>${value?won(value[filters.metric]):unavailable(r)}</strong></span>
            </button>`;
          }).join('')}
          </div>
        </div>
        <section class="cu-record" id="cu-record" aria-label="선택한 개통 기록" aria-live="polite">${previewRecord(picked,values.get(picked))}</section>
      </div>`;
      const choices = box.querySelector('.cu-choices');
      let active = choices.querySelector('[aria-pressed="true"]');
      if (active.offsetTop + active.offsetHeight > choices.clientHeight)
        choices.scrollTop = active.offsetTop - choices.clientHeight / 2;
      choices.onclick = e => {
        const button = e.target.closest('[data-pick]');
        if (!button || active === button) return;
        const r = list[Number(button.dataset.pick)];
        selectedId = r.id;
        active.setAttribute('aria-pressed','false');
        active = button;
        active.setAttribute('aria-pressed','true');
        box.querySelector('#cu-record').innerHTML = previewRecord(r,values.get(r));
      };
    }

    function renderFind() {
      if (!host.querySelector('#cu-q')) {
        host.innerHTML = `${banner()}
        <div class="cu-findbar"><div class="cu-stick">
          <label class="cu-search">
            <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/><path d="m13.2 13.2 3.6 3.6"/></svg>
            <input type="search" id="cu-q" placeholder="이름 · 연락처 · 고객번호 · 모델 · 요금제" aria-label="고객 검색" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">
          </label>
        </div>
        <div class="cu-tools">
          <button type="button" class="ln-filter" data-cu-soon aria-pressed="false">약정 만료 60일 안 <span class="ln-n" data-soon-n></span></button>
          <button type="button" class="ln-filter cu-more" data-cu-more aria-expanded="false" aria-controls="cu-limits">금액 조건 <span aria-hidden="true">▾</span></button>
          <button type="button" class="ln-filter cu-layout-btn" data-layout aria-controls="cu-results"></button>
        </div></div>
        <div class="cu-limits" id="cu-limits">
          <label>기준일<input type="date" data-cf="date" value="${esc(filters.date)}"></label>
          <label>비교 항목<select data-cf="metric">${Object.entries(metrics).map(([k,v])=>`<option value="${k}" ${k===filters.metric?'selected':''}>${v}</option>`).join('')}</select></label>
          <label>금액 상한 (원)<input type="text" data-cf="limit" inputmode="numeric" placeholder="전체 금액" value="${esc(filters.limit)}" maxlength="15"></label>
          <label>선약 할인 추정<select data-cf="method"><option value="cycle">개통일 기준</option><option value="calendar" ${filters.method==='calendar'?'selected':''}>달력 월 기준</option></select></label>
          <label class="cu-toggle"><input type="checkbox" data-cf="include" ${filters.include?'checked':''}>유통망 포함</label>
          <button type="button" class="ln-filter" data-clear-find>초기화</button>
        </div>
        <div id="cu-results"></div>`;
        host.querySelector('#cu-q').value = st.q;
        /* 검색칸은 상단바 바로 밑에 붙는다 — 상단바 높이가 폰·PC 가 달라서 재서 넣는다 */
        const bar = document.querySelector('.topbar');
        if (host.style) host.style.setProperty('--cu-top', (bar ? bar.offsetHeight : 0) + 'px');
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
      btn.innerHTML = `금액 조건${used ? ' 적용 중' : ''} <span aria-hidden="true">${st.more ? '▴' : '▾'}</span>`;
    }
    const isSoon = (r) => { const c = contract(r, filters.date); return c.used >= 0 && c.left >= 0 && c.left <= 60; };
    function paintFind() {
      const box = host.querySelector('#cu-results');
      if (!box) return;
      paintMore();
      const soonN = host.querySelector('[data-soon-n]');
      if (soonN) soonN.textContent = String(DATA.filter(isSoon).length);
      const limit = parseWon(filters.limit);
      if (!calc?.accruedByCycle) {
        box.textContent='계산기를 불러오지 못했어요. 새로고침해 주세요.';
        return;
      }
      if (!calc.term(BACKUP_DAY,24,filters.date) || Number.isNaN(limit)) {
        box.innerHTML = '<p class="cu-empty">기준일과 금액을 확인하세요. 금액은 0 이상의 원 단위 숫자만 입력해 주세요.</p>';
        return;
      }
      const limited = limit!==null;
      const metricLabel = metrics[filters.metric];
      const values = new Map();
      const list = findRows().filter(r=>{
        const c = eligible(r) && calc.calculate({...contractInputs(r),includeNetwork:filters.include,method:filters.method},filters.date);
        if (!c) return !limited;
        const amounts = {total:c.total,principal:c.installment.balance,penalty:c.total-c.installment.balance,remaining:c.installment.remaining};
        values.set(r,amounts);
        return !limited || amounts[filters.metric]<=limit;
      });
      if (limited) list.sort((a,b)=>values.get(a)[filters.metric]-values.get(b)[filters.metric]);

      if (desktop?.matches && !tableView && list.length) {
        const summary = document.createElement('p');
        summary.className = 'cu-count';
        summary.textContent = metricLabel + ' 예상액 · ' + filters.date + ' 기준 · 유통망 ' +
          (filters.include?'포함':'제외') + (limited?' · '+won(limit)+' 이하 · 계산 불가 건 제외':'');
        paintSplit(box, list, values, limited);
        box.prepend(summary);
        return;
      }
      const body = list.map((r) => {
        const c = contract(r, filters.date);
        const estimate = values.get(r);
        const dd = c.used>=0 && c.left >= 0 && c.left <= 60 ? `<span class="cu-dd">만료 D-${c.left}</span>` : '';
        const tag = statusTag(r);
        return `<tr data-cu-open="${esc(r.id)}" tabindex="0">
          <td class="cu-k">${esc(r.구분)}</td>
          <td class="cu-name"><b>${esc(r.고객명)}</b>${tag}<span class="cu-sub">${esc(r['고객번호'] || '—')}</span></td>
          <td class="cu-tel">${esc(r.연락처)}</td>
          <td>${esc(r.통신사)}</td>
          <td class="cu-dev">${esc(r.모델명)}<span class="cu-sub">${esc(r.요금제)}</span></td>
          <td class="cu-day">${esc(r.개통일)}${dd}</td>
          <td class="cu-price cu-num">${estimate ? '<b data-metric="'+metricLabel+'">'+won(estimate[filters.metric])+'</b>' :
            '<span class="cu-sub">'+unavailable(r)+'</span>'}</td>
          <td class="cu-go"><button type="button" class="ln-btn cu-open" data-cu-open="${esc(r.id)}">상세 <span aria-hidden="true">›</span></button></td>
        </tr>`;
      }).join('');
      box.innerHTML = `<p class="cu-count">${list.length}건${st.q.trim() ? ` · '${esc(st.q.trim())}' 검색` : ''} · ${limited?'낮은 금액 순 · 계산 불가 건 제외':'최신 개통일 순'} · 금액은 ${metricLabel} 예상액${filters.include?'(유통망 포함)':''}</p>
        ${list.length ? `<div class="cu-tablewrap"><table class="cu-table cu-find">
          <thead><tr><th>구분</th><th>고객명</th><th>연락처</th><th>통신사</th><th>단말(요금제)</th><th>개통일</th><th class="cu-price">${metricLabel}</th><th><span class="cu-vh">상세</span></th></tr></thead>
          <tbody>${body}</tbody></table></div>` : '<p class="cu-empty">조건에 맞는 고객이 없어요. <br><button type="button" class="ln-btn" data-clear-find>조건 모두 지우기</button></p>'}`;
    }

    function field(k, v, cls) {
      const val = v == null || v === '' || v === 0 ? '—' : v;
      return `<div class="cu-f${cls ? ' ' + cls : ''}"><dt>${esc(k)}</dt><dd>${esc(val)}</dd></div>`;
    }
    function renderDetail(id) {
      today = opts.today ? opts.today() : ymd(new Date());
      const r = DATA.find((x) => x.id === id);
      if (!r) return;
      const m = money(r);
      const others = DATA.filter((x) => x.id !== r.id && (digits(x.연락처) === digits(r.연락처) || x.고객명 === r.고객명));
      /* 빈 칸·0원은 줄을 차지하지 않게 이름만 모아 한 줄로 */
      const blank = (v) => v == null || v === '' || v === 0 || v === '0원' || v === '0개월';
      const grid = (items) => {
        const none = items.filter(([, v, , keep]) => !keep && blank(v)).map(([k]) => k);
        const show = items.filter(([, v, , keep]) => keep || !blank(v));
        return `${show.length ? `<dl class="cu-grid">${show.map(([k, v, c]) => field(k, v, c)).join('')}</dl>` : ''}${none.length ? `<p class="cu-none">없음 · ${none.map(esc).join(', ')}</p>` : ''}`;
      };
      const sec = (title, items) => `<section class="cu-sec"><h3>${esc(title)}</h3>${grid(items)}</section>`;
      const tel = digits(r.연락처);
      const memo = [['상담메모', r.상담메모], ['판매메모', r.판매메모]].filter(([, v]) => v);
      const sheet = document.createElement('div');
      sheet.className = 'cu-modal';
      sheet.setAttribute('role', 'dialog');
      sheet.setAttribute('aria-modal', 'true');
      sheet.setAttribute('aria-label', r.고객명 + ' 상세');
      sheet.innerHTML = `<div class="cu-sheet">
        <div class="cu-sheet-head">
          <div><b class="cu-sheet-name">${esc(r.고객명)}</b>${r.상태 !== '정상' ? `<span class="cu-st is-${r.상태 === '취소' ? 'cancel' : 'back'}">${esc(r.상태)}</span>` : ''}
            <span class="cu-sub"><span class="cu-test">가짜 샘플</span>${esc(r.통신사)} · ${esc(r.모델명)} · ${esc(r.개통일)} 개통</span></div>
          <button type="button" class="cu-x" data-cu-close aria-label="닫기"><svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg></button>
        </div>
        <div class="cu-contact">
          <b>${esc(r.연락처 || '연락처 없음')}</b>
          ${tel ? `<span class="cu-acts"><a class="ln-btn cu-call is-main" href="tel:${tel}">전화</a><a class="ln-btn cu-call" href="sms:${tel}">문자</a><button type="button" class="ln-btn" data-cu-copy="${esc(r.연락처)}">번호 복사</button></span>` : ''}
        </div>
        ${memo.length ? `<div class="cu-memo">${memo.map(([k, v]) => `<p><b>${k}</b>${esc(v)}</p>`).join('')}</div>` : ''}
        ${others.length ? `<section class="cu-sec"><h3>같은 이름·번호 다른 기록 ${others.length}건</h3><ul class="cu-others">${others.map((o) =>
          `<li><button type="button" class="cu-link" data-cu-open="${esc(o.id)}">${esc(o.고객명)} · ${esc(o.연락처)} · ${esc(o.통신사)} ${esc(o.모델명)} · ${esc(o.개통일)}</button></li>`).join('')}</ul></section>` : ''}
        <section class="cu-calc"></section>
        ${sec('개통·요금', [['개통모델', `${r.모델명} (${r.개통모델})`], ['가입유형', r.가입유형], ['요금제', r.요금제], ['월정액', won(r.월정액)], ['변경요금제', r.변경요금제], ['결합유형', r.결합유형], ['휴대폰보험', r.휴대폰보험], ['부가서비스', r.부가서비스], ['복지할인', r.복지할인], ['청구할인카드', r.청구할인카드]])}
        ${sec('할인·지원금', [['할인유형', r.할인유형], ['출고가', won(r.출고가)], ['공시지원금', won(r.공시지원금)], ['추가공시지원', won(r.추가공시지원)], ['할부원금', won(r.할부원금)], ['할부개월', r.할부개월 + '개월'], ['월약정할인', won(r.월약정할인)], ['단말할부지원', won(r.단말할부지원)], ['현금지원', won(r.현금지원)], ['현금지원약속일', r.현금지원약속일]])}
        ${sec('기본', [['고객번호', r['고객번호'], '', true], ['구분', r.구분], ['상태', r.상태], ['거래처', r.거래처], ['판매자', r.판매자]])}
        <details class="cu-sec cu-private"><summary>정산 · 순이익<small>손님 앞에서는 접어 두기</small></summary>
          ${grid([['순이익', won(m.net), 'is-sum'], ['총수익', won(m.rebate)], ['고객지원', won(m.support)], ['기본리베이트', won(r.기본리베이트)], ['추가정책', won(r.추가정책)], ['중고폰회수', won(r.중고폰회수)], ['차감정책', won(r.차감정책)], ['선납금', won(m.prepaid)], ['번호이동수수료', won(m.port)], ['고객에게받은돈', won(r.고객에게받은돈)]])}
        </details>
      </div>`;
      mountBalance(sheet.querySelector('.cu-calc'), r, opts.today ? opts.today() : ymd(new Date()), esc, field, st.tab==='find'?{...filters}:{...filters,date:today});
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
      const t = { n: 0, rebate: 0, support: 0, margin: 0, vat: 0, net: 0, port: 0, prepaid: 0, off: 0 };
      list.forEach((r) => {
        if (r.상태 !== '정상') { t.off += 1; return; }
        const m = money(r);
        t.n += 1; t.rebate += m.rebate; t.support += m.support; t.margin += m.margin; t.vat += m.vat; t.net += m.net; t.port += m.port; t.prepaid += m.prepaid;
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
          <td class="cu-msub">${esc(r.모델명)} · ${esc(r.통신사)} · ${esc(r.거래처)}${r.판매자 !== '본인' ? ` · <b>${esc(r.판매자)}</b>` : ''}<span>수익 ${num(m.rebate)} · 지원 ${num(m.support)} · 세액 ${num(m.vat)}</span></td>
        </tr>`;
      }).join('');
      host.innerHTML = `${banner()}${monthBar()}
        <dl class="cu-sum">
          <div class="is-main${t.net < 0 ? ' is-loss' : ''}"><dt>순이익</dt><dd>${num(t.net)}</dd></div>
          <div><dt>판매</dt><dd>${t.n}건</dd></div>
          <div><dt>리베이트</dt><dd>${num(t.rebate)}</dd></div>
          <div><dt>지원금</dt><dd>${num(t.support)}</dd></div>
          <div><dt>예상 세액</dt><dd>${num(t.vat)}</dd></div>
        </dl>
        <p class="cu-count">${list.length}건${t.off ? ` · 취소·환수 ${t.off}건은 합계에서 뺌` : ''} · 현금·기타지원 메뉴 미포함</p>
        ${list.length ? `<div class="cu-tablewrap"><table class="cu-table cu-sales">
          <thead><tr><th>NO</th><th>개통일</th><th>고객명</th><th>상품</th><th>통신사</th><th>거래처</th><th>모델명</th><th>총수익</th><th>고객지원</th><th>예상 세액</th><th>순이익</th><th>판매자</th></tr></thead>
          <tbody>${body}</tbody></table></div>` : '<p class="cu-empty">이 달 샘플 판매가 없어요.</p>'}`;
    }

    /* --- 거래처별정산 --- */
    function settleGroups() {
      if (!calc?.settlement) return [];
      const map = new Map();
      for (const r of monthRows()) {
        const key=JSON.stringify([st.month,st.mine,r.거래처,r.통신사]);
        if (!map.has(key)) map.set(key,{key,vendor:r.거래처,telco:r.통신사,rows:[]});
        map.get(key).rows.push(r);
      }
      return [...map.values()].map(g=>({...g,t:sums(g.rows)})).filter(g=>g.t.n>0)
        .sort((a,b)=>calc.settlement(b.t).expected-calc.settlement(a.t).expected);
    }

    function renderSettle() {
      if (!calc?.settlement) {
        host.innerHTML=banner()+'<p class="cu-empty">정산 계산기를 불러오지 못했어요. 새로고침해 주세요.</p>';
        return;
      }
      const groups = settleGroups();
      const all = sums(monthRows());
      const input = (g,k)=>`<input data-deposit="${k}" type="text" inputmode="${k==='gr'?'text':'numeric'}"
        aria-label="${esc(g.vendor)} ${esc(g.telco)} ${k==='gr'?'월 GR':'실제 입금액'}" maxlength="16" autocomplete="off"
        value="${esc(deposits.get(g.key)?.[k] ?? '')}" placeholder="${k==='gr'?'0':'미입력'}">`;
      const body = groups.map(g=>{
        const t=g.t;
        return `<tr data-ledger="${esc(g.key)}">
          <td class="cu-name"><b>${esc(g.vendor)}</b><span class="cu-sub">${esc(g.telco)} ${t.n}건</span><span class="cu-mform">리베이트 ${num(t.rebate)}${t.prepaid?` − 선납 ${num(t.prepaid)}`:''}${t.port?` − 번이 ${num(t.port)}`:''}</span></td>
          <td class="cu-num" data-label="리베이트">${num(t.rebate)}</td>
          <td class="cu-num" data-label="선납금 차감">${num(-t.prepaid||0)}</td>
          <td class="cu-num" data-label="번이 수수료">${num(-t.port||0)}</td>
          <td class="cu-num" data-label="월 GR ±">${input(g,'gr')}</td>
          <td class="cu-num cu-net" data-label="입금 예정" data-expected></td>
          <td class="cu-num cu-recv" data-label="실제 입금">${input(g,'received')}<button type="button" class="ln-btn" data-fill title="입금 예정액을 그대로 넣기">예정대로</button></td>
          <td class="cu-num" data-label="차액" data-delta></td>
        </tr>`;
      }).join('');
      host.innerHTML = `${banner()}${monthBar()}
        <div class="cu-recon" aria-live="polite"></div>
        <p class="cu-count">${groups.length}개 거래처·통신사 조합 · 정상 ${all.n}건 · 취소·환수 ${all.off}건 제외 · 원 단위</p>
        ${groups.length ? `<div class="cu-tablewrap"><table class="cu-table cu-settle">
          <thead><tr><th>거래처</th><th>리베이트</th><th>선납금 차감</th><th>번이 수수료</th><th>월 GR ±</th><th>입금 예정</th><th>실제 입금</th><th>차액</th></tr></thead>
          <tbody>${body}</tbody><tfoot><tr>
          <td>합계 · ${all.n}건</td><td class="cu-num">${num(all.rebate)}</td><td class="cu-num">${num(-all.prepaid||0)}</td>
          <td class="cu-num">${num(-all.port||0)}</td>
          ${['gr','expected','received','delta'].map(k=>`<td class="cu-num" data-sum="${k}"></td>`).join('')}
          </tr></tfoot></table></div>` : '<p class="cu-empty">이 달에 조건에 맞는 정상 판매가 없어요.</p>'}
        <details class="cu-explain"><summary>계산 방식</summary>입금 예정 = 리베이트 − 선납금 − 번이 수수료 + 월 GR(가정) · 판매수익의 고객지원·세액과 별도<br>
          차액 = 실제 입금 − 입금 예정 · 실제 입금과 차액 합계에는 입력한 건만 포함해요. 미입금은 0을 입력하세요.<br>
          월 GR과 입금액은 월·판매자 범위·거래처·통신사별로 임시 보관해요. 새로고침하면 지워져요.</details>`;
      if (groups.length) updateLedger();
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
        d.dataset.state=!result?'bad':delta==null?'pending':delta<0?'bad':delta>0?'over':'match';
        d.textContent=!result?'숫자 확인':delta==null?'대기':diffText(delta);
        row.querySelector('[data-fill]').hidden=Number.isNaN(gr)||expected<0||record.received.trim()!=='';   // 금액을 치기 시작하면 칸을 넓게
        if (!result) {invalid++;return;}
        if (delta===null) return;
        checked++;
        totals.received+=actual; totals.delta+=delta;
        if (delta<0) short++; else if (delta>0) over++;
      });
      const sum=k=>((k==='gr'||k==='expected')?badGr:invalid||!checked)?'—':num(totals[k]);
      for (const k in totals) host.querySelector('[data-sum="'+k+'"]').textContent=sum(k);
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
      deposits.set(key,record);
      updateLedger();
    });
    host.addEventListener('click', e=>{
      if (e.target.closest('[data-layout]')) { tableView=!tableView; renderFind(); return; }
      const copy = e.target.closest('[data-cu-copy]');
      if (copy) { copyText(copy, copy.dataset.cuCopy); return; }
      if (e.target.closest('[data-cu-more]')) { st.more=!st.more; paintMore(); return; }
      if (!e.target.closest('[data-fill]')) return;
      const line=e.target.closest('[data-ledger]');
      const g=settleGroups().find(x=>x.key===line.dataset.ledger);
      const record=deposits.get(g.key) || {gr:'',received:''};
      record.received=num(calc.settlement(g.t,parseWon(record.gr,true)??0).expected);
      deposits.set(g.key,record);
      line.querySelector('[data-deposit="received"]').value=record.received;
      updateLedger();
    });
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
      /* 줄 자체에 초점이 있을 때만 — 안의 단추는 click 이 따로 온다. preventDefault 가 없으면 같은 Enter 가 닫기 단추까지 눌러 바로 닫힌다 */
      if (!e.target.matches || !e.target.matches('tr[data-cu-open]')) return;
      e.preventDefault();
      renderDetail(e.target.dataset.cuOpen);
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
      reset() { selectedId=''; tableView=false; st.more=false; st.tab = 'find'; st.q = ''; st.soon = false; deposits.clear(); st.telco=''; st.vendor=''; st.mine=false;
        today=opts.today ? opts.today() : ymd(new Date()); st.month=BACKUP_DAY.slice(0,7);
        Object.assign(filters,{date:today,metric:'total',limit:'',include:false,method:'cycle'}); closeDetail(); host.innerHTML = ''; },
      close: closeDetail
    };
  }

  window.createCustomers = create;
})();
