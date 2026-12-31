// 백업 기준일(BACKUP_DAY) 자동 갱신 — 가상 행만 사용(실제 고객 값 없음). 2026-12-31 종훈 '4.해줘'.
const {test}=require('node:test');
const assert=require('node:assert/strict');
global.window={YesCustomerBalance:require('../customer-balance.js')};
const element=()=>({prepend(){},dataset:{},nodes:new Map(),listeners:{},classList:{toggle(){},remove(){}},setAttribute(){},style:{setProperty(){}},
  querySelector(key){if(!this.nodes.has(key))this.nodes.set(key,element());return this.nodes.get(key)},
  addEventListener(key,fn){(this.listeners[key]??=[]).push(fn)},
  dispatch(key,props){for(const f of this.listeners[key]||[])f({target:{dataset:{},closest(){return null},...props}})}});
global.document={...element(),querySelector(){},body:element(),createElement:()=>element()};
require('../customers.js');
const latest=window.YesLatestSnapshot;
const raw=(o={})=>({id:1,'고객명':'가상손님',phone:'010-0000-0001',customer_no:'000001','개통일':'2026-12-30','통신사':'SKT','상품구분':'CONSULT',
  '가입유형':'번호이동','개통모델':'SM-S931N','출고가':0,'공시지원금':0,'할인유형':'공시지원금','할부원금':0,'할부개월':0,'요금제':'5GX 프라임',
  '월정액':0,'월약정할인':0,거래처:'GS컴퍼니',seller_raw:'이종훈',seller_group:'이종훈','기본리베이트':0,'추가정책':0,'중고폰회수':0,'차감정책':0,'번호이동수수료':0,
  '기타추가':0,'가입비지원':0,usim지원:0,'위약금수납':0,'추가공시지원':0,'할부수납':0,'단말할부지원':0,'고객에게받은돈':0,'현금지원':0,'상담메모':null,'판매메모':null,
  source_snapshot:'2026-12-30',source_row:1,...o});

test('최신 source_snapshot: 표 여러 개에서 가장 늦은 날짜, 없거나 비정상이면 2026-12-30 폴백',()=>{
  assert.equal(latest([raw()]),'2026-12-30');
  assert.equal(latest([raw()], [{source_snapshot:'2026-12-31'}]),'2026-12-31');
  assert.equal(latest([raw({source_snapshot:'2026-12-31'})],[],[{source_snapshot:'2027-01-05'}]),'2027-01-05');
  assert.equal(latest([raw({source_snapshot:'2026-12-31T09:00:00Z'})]),'2026-12-31');
  assert.equal(latest([],null,undefined),'2026-12-30');
  assert.equal(latest([{source_snapshot:'2026-13-45'},{source_snapshot:'2026-02-30'},{source_snapshot:''},{source_snapshot:null},{}]),'2026-12-30');
});

async function monthAfterLoad(list){
  const host=element(),row=element(),box=host.querySelector('#cu-results');
  host.querySelectorAll=()=>[];
  const app=window.createCustomers({host,row,today:()=>'2026-12-31',load:async()=>({customers:list,sales:[],settle:[],vendors:[]})});
  app.show('sales'); await new Promise(r=>setTimeout(r,0));
  const m=host.innerHTML.match(/<b>(\d{4}년 \d{1,2}월)<\/b>/);
  return m?m[1]:'';
}

test('불러온 자료의 최신 스냅샷이 기준일이 됨 — 판매·정산이 비어도 그 달을 연다',async()=>{
  assert.equal(await monthAfterLoad([raw({source_snapshot:'2026-12-30'}),raw({id:2,source_snapshot:'2026-12-31'})]),'2026년 12월');
  assert.equal(await monthAfterLoad([raw({source_snapshot:'2027-01-15'})]),'2027년 1월');
});

test('스냅샷이 없으면 예전 기준일(2026-12-30)로 돌아감',async()=>{
  assert.equal(await monthAfterLoad([raw({source_snapshot:undefined})]),'2026년 12월');
});
