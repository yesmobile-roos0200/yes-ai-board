// 고객 조회 100줄씩 그리기 — 가상 행만 사용(실제 고객 값 없음). 2027-01-01 종훈 '1~4번만'.
const {test}=require('node:test');
const assert=require('node:assert/strict');
global.window={YesCustomerBalance:require('../customer-balance.js')};
const element=()=>({prepend(){},dataset:{},nodes:new Map(),listeners:{},classList:{toggle(){},remove(){}},setAttribute(){},style:{setProperty(){}},
  insertAdjacentHTML(pos,html){this.added=(this.added||'')+html},remove(){this.removed=true},
  querySelector(key){if(!this.nodes.has(key))this.nodes.set(key,element());return this.nodes.get(key)},
  addEventListener(key,fn){(this.listeners[key]??=[]).push(fn)},
  dispatch(key,props){for(const f of this.listeners[key]||[])f({target:{dataset:{},closest(){return null},...props}})}});
global.document={...element(),querySelector(){},body:element(),createElement:()=>element()};
require('../customers.js');
const base={'통신사':'SKT','상품구분':'CONSULT','가입유형':'번호이동','개통모델':'SM-S931N','출고가':1200000,'공시지원금':300000,'할인유형':'공시지원금',
  '할부원금':700000,'할부개월':24,'요금제':'5GX 프라임','월정액':89000,'월약정할인':0,'거래처':'GS컴퍼니',seller_raw:'이종훈',seller_group:'이종훈','상담메모':null,'판매메모':null};
const rows=Array.from({length:250},(_,i)=>({...base,id:i+1,'고객명':(i%2?'가상':'테스트')+i,phone:'010-1000-'+String(1000+i),customer_no:String(200000+i),
  '개통일':new Date(Date.UTC(2025,0,1)+i*86400000).toISOString().slice(0,10)}));
async function setup(){
  const host=element(),row=element(),box=host.querySelector('#cu-results');host.querySelectorAll=()=>[];
  const app=window.createCustomers({host,row,today:()=>'2026-12-30',load:async()=>({customers:rows,sales:[],settle:[],vendors:[]})});
  app.show('find'); await new Promise(r=>setTimeout(r,0));
  return {host,box,rowsShown:()=>(box.innerHTML.match(/<tr data-cu-open/g)||[]).length};
}
test('처음 100줄만 그리고 더 보기에 남은 건수',async()=>{
  const {box,rowsShown}=await setup();
  assert.equal(rowsShown(),100);
  assert.match(box.innerHTML,/data-cu-morerows/);
  assert.match(box.innerHTML,/남은 150건/);
});
test('더 보기를 누르면 100줄 더 붙음',async()=>{
  const {box}=await setup();
  const more=box.querySelector('[data-cu-morerows]');
  more.onclick();
  const added=box.querySelector('.cu-find tbody').added||'';
  assert.equal((added.match(/<tr data-cu-open/g)||[]).length,100);
});
test('검색 결과가 100줄 안이면 더 보기 없음 · 검색하면 다시 100줄부터',async()=>{
  const {host,box,rowsShown}=await setup();
  host.dispatch('input',{id:'cu-q',value:'가상'}); await new Promise(r=>setTimeout(r,200));
  assert.equal(rowsShown(),100); assert.match(box.innerHTML,/125건/);
  host.dispatch('input',{id:'cu-q',value:'가상1',type:'change'});
  assert.equal(rowsShown(),56); assert.doesNotMatch(box.innerHTML,/data-cu-morerows/);
});
