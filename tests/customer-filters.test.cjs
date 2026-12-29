// Standalone template and handler checks, without network or external dependencies.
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
function fixture(){
  const host=element(),row=element(),box=host.querySelector('#cu-results');
  let rows=[];
  host.querySelectorAll=()=>rows;
  const app=window.createCustomers({host,row,today:()=>'2026-12-29'});
  const edit=(field,value)=>host.dispatch('input',{dataset:{cf:field},value,checked:value});
  const search=value=>host.dispatch('input',{id:'cu-q',value});
  const show=()=>{
    rows=[];app.show('settle');
    rows=[...host.innerHTML.matchAll(/<tr data-ledger="([^"]+)"/g)].map(m=>({...element(),dataset:{ledger:m[1].replaceAll('&quot;','"')}}));
  };
  const fill=(i,k,value)=>host.dispatch('input',{dataset:{deposit:k},value,closest:()=>rows[i]});
  const read=(i,k)=>rows[i].querySelector('[data-'+k+']').textContent;
  const total=k=>host.querySelector('[data-sum="'+k+'"]').textContent;
  return {app,host,box,edit,search,show,fill,read,total};
}
test('고객번호, 한도 경계, 기준일과 유통망, 금액 기준, 기간 누락',()=>{
  const {app,box,edit,search}=fixture();
  app.show('find');
  search('001234');assert.match(box.innerHTML,/지원금예시/);
  search('선약예시'); edit('limit','34,596'); assert.doesNotMatch(box.innerHTML,/data-cu-open/);
  edit('limit','34597');assert.match(box.innerHTML,/34,597원/);
  edit('include',true);assert.doesNotMatch(box.innerHTML,/data-cu-open/);
  edit('metric','principal');edit('limit','0');assert.match(box.innerHTML,/data-cu-open/);
  edit('date','2026-11-20');assert.doesNotMatch(box.innerHTML,/data-cu-open/);
  edit('date','2026-12-29');search('기간확인예시');assert.doesNotMatch(box.innerHTML,/data-cu-open/);
  edit('limit','');assert.match(box.innerHTML,/약정기간 확인 필요/);
  edit('include',false);edit('metric','penalty');edit('method','calendar');search('선약예시');
  assert.match(box.innerHTML,/34,005원/);
  edit('limit','12,3');assert.match(box.innerHTML,/금액을 확인/);
});
test('입금 미입력과 0원, 범위 격리, 초과·부족 상쇄, 잘못된 입력',()=>{
  const {host,show,fill,read,total}=fixture();
  show();fill(0,'gr','');
  assert.equal(total('delta'),'—');
  const expected=i=>Number(read(i,'expected').replaceAll(',',''));
  const a=expected(0),b=expected(1);
  assert.ok(a>0 && b>0);
  fill(0,'received','0');assert.match(read(0,'delta'),/부족/);
  fill(0,'received',String(a));assert.equal(read(0,'delta'),'일치');
  fill(0,'gr','10,000');assert.equal(read(0,'delta'),'10,000 부족');
  fill(1,'received',String(b+10000));assert.equal(read(1,'delta'),'10,000 초과');
  assert.equal(total('delta'),'0');
  assert.match(host.querySelector('.cu-recon').innerHTML,/1건 \/ 1건/);
  fill(1,'received','-1');assert.equal(read(1,'delta'),'숫자 확인');assert.equal(total('delta'),'—');
  const change=(key,val)=>host.dispatch('click',{closest:s=>s==='[data-cu-'+key+']'?{dataset:{[key==='mine'?'cuMine':'cuMonth']:val}}:null});
  for (const key of ['mine','month']){
    change(key,key==='mine'?'1':'-1');show();assert.doesNotMatch(host.innerHTML,/value="10,000"/);
    change(key,key==='mine'?'0':'1');show();assert.match(host.innerHTML,/value="10,000"/);
  }
});
test('예정대로 버튼은 월 GR까지 반영한 입금 예정액을 넣고 일치로 표시',()=>{
  const {host,show,fill,read}=fixture();
  show();fill(0,'gr','-10,000');
  const line={dataset:{ledger:host.innerHTML.match(/<tr data-ledger="([^"]+)"/)[1].replaceAll('&quot;','"')},querySelector:()=>({})};
  host.dispatch('click',{closest:s=>s==='[data-fill]'?{}:s==='[data-ledger]'?line:null});
  assert.equal(read(0,'delta'),'일치');
  const expected=read(0,'expected');
  show();assert.ok(host.innerHTML.includes('value="'+expected+'"'));
});
