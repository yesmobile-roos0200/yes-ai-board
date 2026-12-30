// Standalone template and handler checks, without network or external dependencies.
// 제로노트 실자료(xeronote_*) 표 모양의 가상 행을 opts.load()로 넣어 화면·계산·거르개를 확인한다. 실제 고객 값 없음.
const {test}=require('node:test');
const assert=require('node:assert/strict');
global.window={YesCustomerBalance:require('../customer-balance.js')};
const element=()=>({
  dataset:{},nodes:new Map(),listeners:{},classList:{toggle(){},remove(){}},setAttribute(){},
  querySelector(key){if(!this.nodes.has(key))this.nodes.set(key,element());return this.nodes.get(key)},
  addEventListener(key,fn){(this.listeners[key]??=[]).push(fn)},
  dispatch(key,props){for(const f of this.listeners[key])f({target:{dataset:{},closest(){return null},...props}})}
});
global.document={...element(),querySelector(){},body:element()};
require('../customers.js');

const TODAY='2026-12-29';
const customer=(o={})=>({id:1,'고객명':'','phone':'','customer_no':'','개통일':'2026-12-27','통신사':'SKT','상품구분':'CONSULT',
  '가입유형':'번호이동','개통모델':'SM-S931N','출고가':1155000,'공시지원금':0,'할인유형':'공시지원금','할부원금':0,'할부개월':0,
  '요금제':'','월정액':0,'월약정할인':0,'변경요금제':null,'변경등록일':null,'복지할인':null,'선할인카드':null,'청구할인카드':null,
  '결합유형':null,'휴대폰보험':null,'부가서비스':null,'거래처':'GS컴퍼니',seller_raw:'이종훈',seller_group:'이종훈','일련번호':null,
  '기본리베이트':0,'추가정책':0,'중고폰회수':0,'차감정책':0,'번호이동수수료':0,'기타추가':0,'가입비지원':0,usim지원:0,'위약금수납':0,
  '추가공시지원':0,'할부수납':0,'단말할부지원':0,'고객에게받은돈':0,'현금지원':0,'현금지원약속일':null,'현금지원계좌':null,
  '상담메모':null,'판매메모':null,source_snapshot:'2026-12-29',source_row:o.id||1,...o});
const sale=(o={})=>({'NO':1,'개통일':'2026-12-22','고객명':'','customer_no':'','phone':'','개통요금제':null,'변경요금제':null,'상품':'무선',
  '통신사':'SKT','거래처':'GS컴퍼니','모델명':'SM-S931N','일련번호':null,'신품여부':'신품','가입유형':'번호이동','할부여부':'완납',
  '할인유형':'공시지원','기본리베이트':0,'추가정책':0,'차감정책':0,'기타추가':0,'번호이동수수료':0,'중고폰회수':0,'총수익':0,'리베이트SUM':0,
  '가입비지원':0,usim지원:0,'택배지원':0,'퀵비지원':0,'악세서리지원':0,'추가공시지원':0,'단말할부지원':0,'고객에게받은돈':0,'위약금수납':0,
  '할부수납':0,'현금지원':0,'은행명':null,'계좌번호':null,'악세사리지원':0,'거래처로선입금':0,'고객지원':0,'세금계산서발행기준':null,'VAT':0,
  '순이익':0,seller_raw:'이종훈',seller_group:'이종훈','상태':'정상','상담메모':null,'판매메모':null,source_snapshot:'2026-12-29',source_row:o.NO||1,...o});
const settle=(o={})=>({'NO':1,'거래처':'GS컴퍼니',vendor_owner_hint:'','통신사':'LG U+','개통일':'2026-12-22','고객':'','phone':'',
  '개통모델':'SM-S931N','가입유형':'번호이동','일련번호':null,'정책호수':null,'기본리베이트':0,'추가정책':0,'차감정책':0,'기타추가':0,
  '리베이트SUM':0,'가입비지원':0,usim지원:0,'택배지원':0,'퀵비지원':0,'악세서리지원':0,'추가공시지원':0,'위약금수납':0,'위약금_정산반영':'미반영',
  '할부수납':0,'할부수납_정산반영':'미반영','단말할부지원':0,'거래처로선입금':0,'선입금_정산반영':'반영','총선납금액':0,'번이수수료':0,
  '정산금액':0,source_snapshot:'2026-12-29',source_row:o.NO||1,...o});

function dataset(){
  const customers=[
    customer({id:1,'고객명':'지원금예시',phone:'010-0000-7001',customer_no:'001234','개통일':'2026-12-27',통신사:'SKT','할인유형':'공시지원금',
      '공시지원금':550000,'추가공시지원':0,'할부원금':400000,'할부개월':36,'월약정할인':0,'요금제':'5GX 프라임','월정액':89000,거래처:'GS컴퍼니'}),
    customer({id:2,'고객명':'선약예시',phone:'010-0000-7002',customer_no:'001235','개통일':'2026-11-21',통신사:'KT','할인유형':'선택약정',
      '공시지원금':0,'추가공시지원':100000,'할부원금':0,'할부개월':0,'월약정할인':0,'요금제':'선약 110 예시','월정액':110000,거래처:'텔나라'}),
    customer({id:3,'고객명':'조건확인예시',phone:'010-0000-7003',customer_no:'001236','개통일':'',통신사:'KT','할인유형':'선택약정',
      '공시지원금':0,'추가공시지원':0,'할부원금':0,'할부개월':0,'월약정할인':0,'요금제':'베이직 30GB','월정액':33000,거래처:'텔나라'}),
    customer({id:4,'고객명':'알뜰예시',phone:'010-0000-7004',customer_no:'001237','개통일':'2026-12-18',통신사:'SK 7 모바일','할인유형':'선택약정',
      '월정액':11000,거래처:'SJ알뜰(7모바일)',seller_raw:'명국',seller_group:'명국'})
  ];
  const sales=[
    sale({'NO':985,'개통일':'2026-12-22','고객명':'지원금예시',phone:'010-0000-7001','총수익':300000,'고객지원':150000,'VAT':15000,'순이익':135000,
      seller_raw:'이종훈',seller_group:'이종훈'}),
    sale({'NO':984,'개통일':'2026-12-21','고객명':'명국손님',phone:'010-0000-8001',거래처:'PSM(명국)','모델명':'SM-A166L','총수익':200000,'고객지원':100000,'VAT':9000,'순이익':91000,
      seller_raw:'명국',seller_group:'명국'}),
    sale({'NO':983,'개통일':'2026-11-15','고객명':'지난달손님',phone:'010-0000-8002','총수익':100000,'고객지원':40000,'VAT':5000,'순이익':55000})
  ];
  const settles=[
    settle({'NO':988,'거래처':'GS컴퍼니','vendor_owner_hint':'','통신사':'LG U+','개통일':'2026-12-22','고객':'지원금예시','리베이트SUM':300000,'단말할부지원':50000,'번이수수료':8000,'정산금액':242000}),
    settle({'NO':987,'거래처':'텔나라','vendor_owner_hint':'','통신사':'KT','개통일':'2026-12-20','고객':'선약예시','리베이트SUM':200000,'단말할부지원':0,'번이수수료':0,'정산금액':200000}),
    settle({'NO':986,'거래처':'PSM(명국)','vendor_owner_hint':'명국','통신사':'SKT','개통일':'2026-12-19','고객':'명국손님','리베이트SUM':150000,'정산금액':150000}),
    settle({'NO':984,'거래처':'PSM(명국)','vendor_owner_hint':'명국','통신사':'SKT','개통일':'2026-12-21','고객':'명국손님','리베이트SUM':200000,'정산금액':200000}),
    settle({'NO':985,'거래처':'(재완)MNS','vendor_owner_hint':'정재완','통신사':'KT','개통일':'2026-12-18','고객':'재완손님','리베이트SUM':120000,'단말할부지원':10000,'정산금액':110000})
  ];
  const vendors=[
    {'거래처':'GS컴퍼니','약자':'G','통신사':'LG U+','부가세 산정기준':'총리베이트 - 단말할인금 기준(소득세 13.3%반영)',source_snapshot:'2026-12-29',source_row:2},
    {'거래처':'텔나라','약자':'T','통신사':'KT','부가세 산정기준':'정산입금액 기준(VAT 10%반영)',source_snapshot:'2026-12-29',source_row:4}
  ];
  return {customers,sales,settle:settles,vendors};
}

function fixture(load){
  const host=element(),row=element(),box=host.querySelector('#cu-results');
  let rows=[];
  host.querySelectorAll=()=>rows;
  const app=window.createCustomers({host,row,today:()=>TODAY,load:load===undefined?async()=>dataset():load});
  const tick=()=>new Promise(r=>setTimeout(r,0));
  const edit=(field,value)=>host.dispatch('input',{dataset:{cf:field},value,checked:value});
  const search=value=>host.dispatch('input',{id:'cu-q',value});
  const show=async()=>{
    rows=[];app.show('settle');await tick();
    rows=[...host.innerHTML.matchAll(/<tr data-ledger="([^"]+)"/g)].map(m=>({...element(),dataset:{ledger:m[1].replaceAll('&quot;','"')}}));
  };
  const fill=(i,k,value)=>host.dispatch('input',{dataset:{deposit:k},value,closest:()=>rows[i]});
  const read=(i,k)=>rows[i].querySelector('[data-'+k+']').textContent;
  const total=k=>host.querySelector('[data-sum="'+k+'"]').textContent;
  const select=(key,value)=>{rows=[];return host.dispatch('change',{closest:s=>s==='[data-cu-sel]'?{dataset:{cuSel:key},value}:null,value});};
  const month=val=>{rows=[];return host.dispatch('click',{closest:s=>s==='[data-cu-month]'?{dataset:{cuMonth:val}}:null});};
  return {app,host,box,tick,edit,search,show,fill,read,total,select,month};
}

test('고객번호 앞자리 0 보존 · 연락처 검색 · 한도 경계 · 기준일과 유통망 · 조건 확인',async()=>{
  const {app,box,tick,edit,search}=fixture();
  app.show('find'); await tick();
  search('001234'); assert.match(box.innerHTML,/지원금예시/);
  search('0000-7002'); assert.match(box.innerHTML,/선약예시/);
  search('선약예시'); edit('include',false); edit('limit','34,596'); assert.doesNotMatch(box.innerHTML,/data-cu-open/);
  edit('limit','34597'); assert.match(box.innerHTML,/34,597원/);
  edit('include',true); assert.doesNotMatch(box.innerHTML,/data-cu-open/);
  edit('metric','principal'); edit('limit','0'); assert.match(box.innerHTML,/data-cu-open/);
  edit('date','2026-11-20'); assert.doesNotMatch(box.innerHTML,/data-cu-open/);
  edit('date',TODAY); search('조건확인예시'); assert.doesNotMatch(box.innerHTML,/data-cu-open/);
  edit('limit',''); assert.match(box.innerHTML,/조건 확인/);
  search('알뜰예시'); assert.match(box.innerHTML,/계산 제외/);
  edit('include',false); edit('metric','penalty'); edit('method','calendar'); search('선약예시');
  assert.match(box.innerHTML,/34,005원/);
  edit('limit','12,3'); assert.match(box.innerHTML,/금액을 확인/);
});

test('판매자 기본 이종훈 · 전체/명국/미지정 전환 · 월 이동 · 판매수익 합계',async()=>{
  const {host,tick,select,month,app}=fixture();
  app.show('sales'); await tick();
  assert.match(host.innerHTML,/value="이종훈" selected/);
  assert.match(host.innerHTML,/지원금예시/); assert.doesNotMatch(host.innerHTML,/명국손님/);
  assert.match(host.innerHTML,/135,000/);
  select('seller','전체');
  assert.match(host.innerHTML,/명국손님/); assert.match(host.innerHTML,/226,000/);
  select('seller','명국');
  assert.match(host.innerHTML,/명국손님/); assert.doesNotMatch(host.innerHTML,/지원금예시/); assert.match(host.innerHTML,/91,000/);
  select('seller','미지정'); assert.match(host.innerHTML,/판매 기록이 없어요/);
  select('seller','전체'); month('-1');
  assert.match(host.innerHTML,/2026년 11월/); assert.match(host.innerHTML,/지난달손님/); assert.match(host.innerHTML,/55,000/);
});

test('입금 미입력과 0원, 범위 격리, 초과·부족 상쇄, 잘못된 입력, 판매자별 정산 거르개',async()=>{
  const {host,tick,show,fill,read,total,select,month}=fixture();
  await show();
  /* 2026-12-30 원본 거래처별정산처럼 판매자 기본은 전체, 거래처 이름순 */
  assert.match(host.innerHTML,/data-cu-sel="settleSeller"/); assert.match(host.innerHTML,/value="전체" selected/);
  assert.equal(host.innerHTML.match(/data-ledger=/g).length,4);
  select('settleSeller','이종훈'); await show(); fill(0,'gr','');
  assert.equal(total('delta'),'—');
  const expected=i=>Number(read(i,'expected').replaceAll(',',''));
  const a=expected(0),b=expected(1);
  /* 이종훈: GS · PSM(명국)(판매수익과 짝 없는 12-19 건 → 거래처 기준 이종훈) · 텔나라 */
  assert.equal(a,242000); assert.equal(b,150000);
  fill(0,'received','0'); assert.match(read(0,'delta'),/부족/);
  fill(0,'received',String(a)); assert.equal(read(0,'delta'),'일치');
  fill(0,'gr','10,000'); assert.equal(read(0,'delta'),'10,000 부족');
  fill(1,'received',String(b+10000)); assert.equal(read(1,'delta'),'10,000 초과');
  assert.equal(total('delta'),'0');
  assert.match(host.querySelector('.cu-recon').innerHTML,/1건 \/ 1건/);
  fill(1,'received','-1'); assert.equal(read(1,'delta'),'숫자 확인'); assert.equal(total('delta'),'—');
  select('settleSeller','전체'); await show(); assert.doesNotMatch(host.innerHTML,/value="10,000"/);
  select('settleSeller','이종훈'); await show(); assert.match(host.innerHTML,/value="10,000"/);
  month('-1'); await show(); assert.doesNotMatch(host.innerHTML,/value="10,000"/);
  month('1'); await show(); assert.match(host.innerHTML,/value="10,000"/);
  select('settleSeller','명국'); await show(); assert.equal(host.innerHTML.match(/data-ledger=/g).length,1); assert.match(host.innerHTML,/PSM\(명국\)/); assert.match(host.innerHTML,/<option value="명국" selected>/); assert.match(host.innerHTML,/200,000/);
  select('settleSeller','정재완'); await show(); assert.match(host.innerHTML,/\(재완\)MNS/); assert.match(host.innerHTML,/120,000/);
  select('settleSeller','미지정'); await show(); assert.match(host.innerHTML,/정산 기록이 없어요/);
});

test('거래처별정산: 총선납은 항목 합(유선의 항목 없는 총선납금액은 빼지 않음) · 반영 표시만 더함 · 유선/무선 따로 묶음',async()=>{
  const d=dataset();
  d.sales.push(sale({'NO':990,'상품':'유선','모델명':'프리미엄 안심 1기가 +','통신사':'LG U+','거래처':'GS컴퍼니','개통일':'2026-12-09'}));
  d.settle.push(settle({'NO':990,'거래처':'GS컴퍼니','통신사':'LG U+','개통일':'2026-12-09','개통모델':'프리미엄 안심 1기가 +','리베이트SUM':1260000,'총선납금액':670000,'정산금액':1260000}));
  d.settle.push(settle({'NO':991,'거래처':'GS컴퍼니','통신사':'LG U+','개통일':'2026-12-12','개통모델':'SM-S947N2-NP +','리베이트SUM':620000,'추가공시지원':400000,'위약금수납':50000,'할부수납':30000,'할부수납_정산반영':'반영','총선납금액':430000,'정산금액':620000}));
  const {host,show,read,fill}=fixture(async()=>d);
  await show(); fill(0,'gr','');
  const rowsHtml=host.innerHTML.split('<tr data-ledger=').slice(1);
  const gs=rowsHtml.filter(h=>h.includes('GS컴퍼니'));
  assert.equal(gs.length,2);
  assert.match(gs[0],/LG U\+ <span class="cu-kind is-wired">유선<\/span> 1건/); assert.match(gs[1],/LG U\+ <span class="cu-kind">무선<\/span> 2건/);
  assert.equal(read(1,'expected'),'1,260,000');
  /* 무선 2건: (300,000 − 50,000 − 8,000) + (620,000 − 400,000 − 할부수납 반영 30,000) · 위약금 미반영은 빼지 않음 */
  assert.equal(read(2,'expected'),'432,000');
});

test('예정대로 버튼은 월 GR까지 반영한 입금 예정액을 넣고 일치로 표시',async()=>{
  const {host,show,fill,read,select}=fixture();
  await show(); select('settleSeller','이종훈'); await show(); fill(0,'gr','-10,000');
  const line={dataset:{ledger:host.innerHTML.match(/<tr data-ledger="([^"]+)"/)[1].replaceAll('&quot;','"')},querySelector:()=>({})};
  host.dispatch('click',{closest:s=>s==='[data-fill]'?{}:s==='[data-ledger]'?line:null});
  assert.equal(read(0,'delta'),'일치');
  const expected=read(0,'expected'); assert.equal(expected,'232,000');
  await show(); assert.ok(host.innerHTML.includes('value="'+expected+'"'));
});

test('세션·권한 오류와 체험 화면에서는 실자료 대신 안내를 보여 준다',async()=>{
  const err=Object.assign(new Error('permission denied for table xeronote_customers'),{code:'42501'});
  const a=fixture(async()=>{throw err;});
  a.app.show('find'); await a.tick();
  assert.match(a.host.innerHTML,/로그인 세션/); assert.match(a.host.innerHTML,/다시 시도/);
  const b=fixture(null);
  b.app.show('find'); await b.tick();
  assert.match(b.host.innerHTML,/체험 화면/);
  assert.doesNotMatch(b.host.innerHTML,/가짜 샘플|테스트/);
});
