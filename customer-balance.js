/* 고객관리 테스트 전용. 입력은 모달 메모리에서만 사용. 원 단위 반올림.
 * 지원금: https://shop.kt.com/content/purchasing/purchasing_noApple.html
 * 선약: https://shop.kt.com/smart/feeDiscountList.do
 * https://m.tworld.co.kr/product/callplan?prod_id=NA00004430
 * https://www.lguplus.com/benefit-uplus/price-discount/B400000003
 * 원리금 균등: T world FAQ 1000054169
 */
(function () {
  'use strict';
  const day = 86400000;
  const iso = t => new Date(t).toISOString().slice(0,10);
  const plus = (d,n) => iso(Date.parse(d) + n * day);
  const diff = (a,b) => (Date.parse(b) - Date.parse(a)) / day;
  const valid = d => d >= '1900-01-01' && d <= '9900-12-31' && /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d)) && iso(Date.parse(d)) === d;
  const amount = n => Number.isSafeInteger(n) && n >= 0 && n <= 999999999;
  // Always anchor on the original day, so Jan 31 -> Feb 28 -> Mar 31.
  function anniversary(start, n) {
    const [y,m,d] = start.split('-').map(Number);
    return iso(Date.UTC(y,m-1+n,Math.min(d,new Date(Date.UTC(y,m+n,0)).getUTCDate())));
  }
  function term(start, months, asOf) {
    if (!valid(start) || !valid(asOf) || ![12,24].includes(months)) return null;
    const days = months === 12 ? 365 : 730;
    const used = diff(start,asOf);
    return {used,days,left:days-used,end:plus(start,days),hold:months === 12 ? 90 : 180};
  }
  // The evaluation date is excluded. A billing statement overrides this estimate.
  function earned(start, used, monthly) {
    let date = start, value = 0;
    while (used > 0) {
      const [y,m,d] = date.split('-').map(Number);
      const size = new Date(Date.UTC(y,m,0)).getUTCDate();
      const count = Math.min(used,size-d+1);
      value += monthly * count / size;
      date = plus(date,count);
      used -= count;
    }
    return Math.round(value);
  }
  // 개통일 기준 추정. 월말은 원래 개통일을 기준으로 보정해 다음 달에 다시 맞춘다.
  function accruedByCycle(start, used, monthly) {
    const asOf = plus(start,used);
    const full = cycles(start,asOf,60);
    const anchor = anniversary(start,full);
    const length = diff(anchor,anniversary(start,full+1));
    return Math.round(monthly*(full+diff(anchor,asOf)/length));
  }
  // 선납금과 수수료는 양수·음수 백업 모두 차감으로 한 번만 적용한다.
  function settlement({rebate,prepaid,port},gr=0,received=null) {
    if (![rebate,prepaid,port,gr].every(Number.isSafeInteger) ||
        (received !== null && (!Number.isSafeInteger(received) || received<0))) return null;
    const expected = rebate-Math.abs(prepaid)-Math.abs(port)+gr;
    if (!Number.isSafeInteger(expected)) return null;
    return {expected,delta:received===null ? null : received-expected};
  }
  function loan(amountWon, count, rate, paid) {
    if (!amount(amountWon) || !Number.isInteger(count) || count < 0 || count > 60 ||
        (!count && amountWon) || !Number.isInteger(paid) || paid < 0 || paid > count ||
        !Number.isFinite(rate) || rate < 0 || rate > 30) return null;
    if (!amountWon) return {paid:0,remaining:0,payment:0,balance:0};
    const i = rate / 1200;
    const factor = n => i ? -Math.expm1(-n * Math.log1p(i)) / i : n;
    const payment = amountWon / factor(count);
    const remaining = count - paid;
    return {paid,remaining,payment:Math.round(payment),balance:Math.round(payment * factor(remaining))};
  }
  function cycles(start, date, count) {
    const a = new Date(start), b = new Date(date);
    const n = (b.getUTCFullYear()-a.getUTCFullYear())*12 + b.getUTCMonth()-a.getUTCMonth();
    return Math.max(0,Math.min(count,n - Number(anniversary(start,n)>date)));
  }
  function calculate(p, date, actual = {}) {
    const t = term(p.start,p.months,date);
    if (!t || t.used < 0 || !['선택약정','지원금'].includes(p.type) ||
        (p.type === '지원금' && p.months !== 24) || !amount(p.network) ||
        !amount(p.carrier) || !amount(p.monthly) || (actual.accrued != null && !amount(actual.accrued))) return null;
    const installment = loan(p.principal,p.count,p.rate,actual.paid ?? cycles(p.start,date,p.count));
    if (!installment) return null;
    const ratio = hold => Math.max(0,Math.min(1,t.left/(t.days-hold)));
    const isPlan = p.type === '선택약정';
    const accrued = isPlan ? (actual.accrued ?? (p.method==='cycle' ? accruedByCycle : earned)(p.start,Math.min(t.used,t.days),p.monthly)) : 0;
    const refund = Math.round(accrued * ratio(t.hold));
    const carrier = isPlan ? 0 : Math.round(p.carrier * ratio(180));
    // Only agreed refundable distributor support, never the store's full customer discount.
    const network = Math.round(p.network * ratio(180));
    const total = installment.balance + carrier + refund + (p.includeNetwork ? network : 0);
    return {...t,installment,accrued,refund,carrier,network,total};
  }
  const api = {plus,term,anniversary,calculate,loan,cycles,earned,accruedByCycle,settlement};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.YesCustomerBalance = api;
})();
