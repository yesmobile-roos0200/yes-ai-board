// 고객 조회 검색 동작 — 가상 행만 사용(실제 고객 값 없음). 2026-12-30 전체 검수.
const {test}=require('node:test');
const assert=require('node:assert/strict');
global.window={YesCustomerBalance:require('../customer-balance.js')};
const element=()=>({prepend(){},dataset:{},nodes:new Map(),listeners:{},classList:{toggle(){},remove(){}},setAttribute(){},style:{setProperty(){}},
  querySelector(key){if(!this.nodes.has(key))this.nodes.set(key,element());return this.nodes.get(key)},
  addEventListener(key,fn){(this.listeners[key]??=[]).push(fn)},
  dispatch(key,props){for(const f of this.listeners[key]||[])f({target:{dataset:{},closest(){return null},...props}})}});
global.document={...element(),querySelector(){},body:element(),createElement:()=>element()};
require('../customers.js');
const base={phone:'',customer_no:'','개통일':'2025-06-01','통신사':'SKT','상품구분':'CONSULT','가입유형':'번호이동','개통모델':'SM-S931N','출고가':0,
  '공시지원금':0,'할인유형':'공시지원금','할부원금':0,'할부개월':24,'요금제':'5GX 프라임','월정액':0,'월약정할인':0,'거래처':'GS컴퍼니',
  seller_raw:'이종훈',seller_group:'이종훈','기본리베이트':0,'추가정책':0,'중고폰회수':0,'차감정책':0,'번호이동수수료':0,'기타추가':0,'가입비지원':0,
  usim지원:0,'위약금수납':0,'추가공시지원':0,'할부수납':0,'단말할부지원':0,'고객에게받은돈':0,'현금지원':0,'상담메모':null,'판매메모':null};
const rows=[
  {id:1,'고객명':'가나다',phone:'010-1111-2222',customer_no:'012345'},
  {id:2,'고객명':'가나다',phone:'010-1111-2222',customer_no:'012345','개통일':'2026-11-01'},
  {id:3,'고객명':'라마 바사',phone:'010-3333-4444',customer_no:'54321'},
  {id:4,'고객명':'TESTNAME ALPHA',phone:'010-5555-6666',customer_no:'990101'},
  {id:5,'고객명':'홍길(엄마)',phone:'010-7777-8888',customer_no:'880808',seller_raw:'명국',seller_group:'명국'},
  {id:6,'고객명':'선약손님',phone:'010-9999-0000',customer_no:'770707','할인유형':'선택약정','할부원금':400000,'월정액':400000,'개통일':'2026-06-01'},
  {id:7,'고객명':'제트손님',phone:'010-4545-6767',customer_no:'550505','할인유형':'선택약정','요금제':'ZEM플랜 베스트','개통일':'2026-08-13','출고가':319000,'추가공시지원':319000},
  {id:8,'고객명':'연말손님',phone:'010-4321-8765',customer_no:'660011','개통일':'2026-12-31','상담메모':'내년 초 재방문 예약','판매메모':'기존 고객 추천'}
].map(o=>({...base,...o}));
const wiredSale={'NO':900,'개통일':'2026-11-10','고객명':'유선손님','customer_no':'660606','phone':'010-1212-3434','개통요금제':null,'상품':'유선',
  '통신사':'SKT','거래처':'GS컴퍼니','모델명':'광랜인터넷 와이파이','가입유형':'신규','할인유형':null,'상태':'정상',seller_raw:'이종훈',seller_group:'이종훈'};
async function setup(){
  const host=element(),row=element(),box=host.querySelector('#cu-results');host.querySelectorAll=()=>[];
  const app=window.createCustomers({host,row,today:()=>'2026-12-30',load:async()=>({customers:rows,sales:[wiredSale],settle:[],vendors:[]})});
  app.show('find'); await new Promise(r=>setTimeout(r,0));
  const count=q=>{host.dispatch('input',{id:'cu-q',value:q});const m=box.innerHTML.match(/cu-count">(\d+)건/);return m?Number(m[1]):-1};
  return {count,box,host};
}
test('이름: 부분 · 띄어쓰기 · 초성 · 치는 중 · 동명이인',async()=>{
  const {count}=await setup();
  assert.equal(count('가나'),2); assert.equal(count('가나다'),2);
  assert.equal(count('라마바사'),1); assert.equal(count('라마 바사'),1);
  assert.equal(count('ㄱㄴㄷ'),2); assert.equal(count('가ㄴ'),2); assert.equal(count('ㄹㅁㅂ'),1);
  assert.equal(count('엄마'),1); assert.equal(count('홍길엄마'),1);
});
test('영문: 대소문자 · 순서 · 공백',async()=>{
  const {count}=await setup();
  assert.equal(count('testname'),1); assert.equal(count('alpha testname'),1); assert.equal(count('TESTNAMEALPHA'),1);
});
test('번호: 하이픈 · 뒤 4자리 · 고객번호 앞자리 0 · 빠진 0',async()=>{
  const {count}=await setup();
  assert.equal(count('2222'),2); assert.equal(count('010-3333-4444'),1); assert.equal(count('01033334444'),1); assert.equal(count('010 3333 4444'),1);
  assert.equal(count('012345'),2); assert.equal(count('054321'),1); assert.equal(count('54321'),1);
});
test('판매자 칸은 검색하지 않음',async()=>{
  const {count}=await setup();
  assert.equal(count('명국'),0); assert.equal(count('이종훈'),0);
});
test('월정액이 할부원금과 같으면 확인 필요',async()=>{
  const {count,box}=await setup();
  assert.equal(count('선약손님'),1); assert.match(box.innerHTML,/월정액 확인 필요/);
});
test('유선 판매(02)도 고객 조회에서 찾음',async()=>{
  const {count,box}=await setup();
  assert.equal(count('유선손님'),1); assert.match(box.innerHTML,/계산 제외/);
  assert.equal(count('1212'),1); assert.equal(count('광랜'),1); assert.equal(count('유선'),1);
});
test('유선 월 할인액은 상품 요금표로 채움(SK 광랜인터넷 와이파이 47,300−24,200=23,100)',()=>{
  const fee=window.YesWiredFee;
  assert.equal(fee('SKT','광랜인터넷 와이파이'),23100); assert.equal(fee('SKT','광랜인터넷 와이파이 +'),23100);
  assert.equal(fee('KT','인터넷 슬림 와이파이 +'),29700); assert.equal(fee('LG U+','와이파이기본_기가 안심 1G +'),26400);
  assert.equal(fee('LG U+','프리미엄 안심 500M'),null); assert.equal(fee('스카이라이프','sky 100M(홈결합 30% 할인) +'),null);
  // 2026-11-10~12-30 50일 → 받은 할인 23,100×50×12÷365 = 37,973원, 240일 전이라 전액
  const w=window.YesCustomerBalance.wired({telco:'SKT',start:'2026-11-10',years:3,monthly:fee('SKT','광랜인터넷 와이파이'),gift:0},'2026-12-30');
  assert.equal(w.refund,37973);
});
test('월정액 빠진 선택약정은 요금제 이름으로 채움(ZEM플랜 베스트 26,000)',async()=>{
  const {count,box}=await setup();
  assert.equal(count('제트손님'),1); assert.doesNotMatch(box.innerHTML,/월정액 확인 필요/);
  // 선택약정 반환금 29,565(제로노트 원본 화면과 같음). 유통망 위약금 319,000은 매장이 못 받는 돈이라 합계에서 뺌(종훈 12-30)
  assert.match(box.innerHTML,/29,565원/); assert.doesNotMatch(box.innerHTML,/348,565원/);
});
test('같은 이름·번호로 새로 개통하면 예전 기록에 지난 개통 표시(종훈 A안)',async()=>{
  const {count,box}=await setup();
  assert.equal(count('가나다'),2);
  assert.equal((box.innerHTML.match(/2026-11-01에 새로 개통한 기록이 있어요">지난 개통</g)||[]).length,1);
  assert.equal(count('제트손님'),1); assert.doesNotMatch(box.innerHTML,/지난 개통/);
});

test('할부 있으면 가입·할부 조건 맨 위에 월 청구 할부금(원금+수수료) 표시',()=>{
  const c=require('../customer-balance.js');
  const r=c.loan(741000,24,5.9,7);
  assert.equal(r.payment,32808);
  assert.equal(Math.round(r.balance*5.9/1200),2625);
});

// 2026-12-31 종훈 '4.해줘': 개통일·메모·상품구분 검색 추가
test('개통일: 하이픈 있음/없음 · 월-일만 · 점 구분 모두 걸림',async()=>{
  const {count}=await setup();
  assert.equal(count('2026-12-31'),1);
  assert.equal(count('20261231'),1);
  assert.equal(count('12-31'),1);
  assert.equal(count('2026.12.31'),1);
  assert.equal(count('2026-12-30'),0);
});
test('상담메모·판매메모·상품구분도 검색에 걸림',async()=>{
  const {count}=await setup();
  assert.equal(count('재방문'),1);
  assert.equal(count('추천'),1);
  assert.equal(count('consult'),rows.filter(r=>r['상품구분']==='CONSULT').length);
});
