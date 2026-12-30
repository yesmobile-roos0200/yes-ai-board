/* node --test tests/customer-balance.test.cjs | synthetic fixtures only */
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {plus,calculate,loan,cycles,anniversary,earned}=require('../customer-balance.js');
const p={type:'지원금',start:'2025-01-31',months:24,principal:400000,count:36,rate:5.9,carrier:550000,network:110000,includeNetwork:true,monthly:0};
const on=(day,params={},actual)=>calculate({...p,...params},plus(p.start,day),actual);
test('지원금 전액 유지, 일할 감소, 만료',()=>{
  for(const i of [0,1,179,180]) assert.equal(on(i).carrier,550000);
  for(const i of [181,365,729,730,731]) assert.equal(on(i).carrier,1000*Math.max(0,730-i));
  assert.equal(on(181).network,109800);
  assert.equal(on(181).total-on(181,{includeNetwork:false}).total,109800);
  assert(on(730).installment.balance>0);
});
test('선약은 할인 누계에 90/180일 경계를 적용',()=>{
  for (const [months,days,hold] of [[12,365,90],[24,730,180]]) {
    const s={months,type:'선택약정',monthly:25000,network:0};
    assert(on(60,s).refund>on(30,s).refund);
    const a={accrued:100000};
    assert.equal(on(hold,s,a).refund,a.accrued);
    assert.equal(on(hold+1,s,a).refund,Math.round(a.accrued*(days-hold-1)/(days-hold)));
    assert.equal(on(hold,s).carrier,0);
    assert.equal(on(days,s).refund,0);
  }
});
test('월말, 윤년, 초회 청구 전',()=>{
  assert.equal(anniversary(p.start,1),'2025-02-28');
  assert.equal(anniversary(p.start,2),'2025-03-31');
  assert.equal(cycles(p.start,'2025-02-27',36),0);
  assert.equal(cycles(p.start,'2025-02-28',36),1);
  assert.equal(cycles(p.start,'2025-03-30',36),1);
  assert.equal(earned('2024-02-01',29,25000),25000);
  assert.equal(earned('2024-02-29',32,29000),30000);
  assert.equal(on(38).left,692);
});
test('T world 할부 예시, 무이자, 일시불, 완납',()=>{
  const a=loan(400000,24,5.9,1);
  assert.equal(a.payment,17710);
  assert.equal(a.balance,384256);
  assert.equal(loan(600000,30,0,12).balance,360000);
  assert.equal(loan(0,0,0,0).balance,0);
  assert.equal(on(300,{}, {paid:36}).installment.balance,0);
  assert.equal(on(400,{count:12}).installment.balance,0);
  assert(on(400,{count:12}).carrier>0);
});
test('할부 잔액은 납부일에만 감소하고 마지막 회차에 0원',()=>{
  for(const count of [12,18,24,30,36,48,60]) for(const rate of [0,5.9]) {
    let last=p.principal;
    for(let i=1;i<=count;i++){
      const d=anniversary(p.start,i);
      const at=date=>calculate({...p,count,rate},date).installment.balance;
      assert.equal(at(plus(d,-1)),last);
      assert(at(d)<last);last=at(d);
    }
    assert.equal(last,0);
  }
});
test('누락, 잘못된 계약 조건은 0원으로 오인하지 않음',()=>{
  for(const v of [{start:'2025-02-30'},{principal:-50},{count:0},{rate:NaN},{months:12},{network:undefined}])assert.equal(on(100,v),null);
  assert.equal(on(0,{}, {paid:37}),null);
  assert.equal(on(-1),null);
});

const {accruedByCycle,settlement}=require('../customer-balance.js');
test('개통일 월 경계 · 달력 월 방식 비교와 실누계 우선',()=>{
  const a={...p,start:'2026-11-21',monthly:27500,type:'선택약정',principal:0,count:0,network:100000,includeNetwork:false,method:'cycle'};
  assert.equal(calculate(a,'2026-12-29').total,34597);
  assert.equal(calculate({...a,method:'calendar'},'2026-12-29').total,34005);
  assert.equal(calculate({...a,includeNetwork:true},'2026-12-29').total,134597);
  assert.equal(calculate(a,'2026-12-29',{accrued:0}).total,0);
  assert.equal(calculate({...a,months:0},'2026-12-29'),null);
  assert.equal(accruedByCycle('2024-01-31',29,20000),20000);
  assert.equal(accruedByCycle('2024-01-31',60,20000),40000);
  assert.equal(accruedByCycle('2026-12-22',7,20000),Math.round(20000*7/31));
});
test('거래처 입금액 · 양수 및 음수 차감, 미입력, 0원, 부족, 초과, GR',()=>{
  for (const sign of [-1,1]) {
    const g={rebate:500000,prepaid:sign*100000,port:sign*8000};
    assert.deepEqual(settlement(g),{expected:392000,delta:null});
    assert.equal(settlement(g,0,0).delta,-392000);
    assert.equal(settlement(g,10000,402000).delta,0);
    assert.equal(settlement(g,-5000,388000).delta,1000);
    assert.equal(settlement(g,0,391999).delta,-1);
    assert.equal(settlement(g,0,-1),null);
    assert.equal(settlement(g,NaN,200),null);
    assert.equal(settlement({...g,prepaid:undefined}),null);
  }
});
test('유선 해지 예상액: KT 공식 180일, SK·LG 240일 추정, 사은품 반환',()=>{
  const c=require('../customer-balance.js');
  const kt=(d,m=11000)=>c.wired({telco:'KT',start:'2025-12-01',years:3,monthly:m,gift:365000},d);
  assert.equal(kt('2026-03-01').refund,kt('2026-03-01').discount);       // 180일 전 전액
  assert.equal(kt('2026-03-01').giftBack,365000*(365-90)/365);            // 1년 안 남은 날 비율
  assert.equal(kt('2026-12-30').giftBack,0);
  assert.equal(kt('2028-11-30').refund,0);                                // 만료
  assert.equal(c.wired({telco:'SKT',start:'2025-12-01',years:3,monthly:null,gift:400000},'2026-04-15').giftBack,240000); // SK 135일 → 60%
  assert.equal(c.wired({telco:'스카이라이프',start:'2025-12-01',years:3,monthly:1000,gift:1},'2026-01-01').refund,null);
});
