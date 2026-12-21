// Customer reservations. Board posts and comments remain the source documents.
window.createReservations = function ({root, db, demo, uid, esc:e, renderBody, today, day, local, iso, ledger, toast, toastUndo}) {
  const $ = s => root.querySelector(s);
  const stages=['상담중','견적안내','재연락','방문확정','입고대기','판매완료','보류','종료'];
  const table='board_reservations';
  const wide=matchMedia('(min-width:960px)');
  let rows=[], sample=[], selected='', mode='전체', query='', stage='', month=today().slice(0,7), request=0, saving=false;
  // 사용자에게는 '개통 완료'·'조율중'·'처리 끝'으로 보여 주고 DB 값(stage '판매완료'·'보류'·'종료')은 그대로 둔다 — 기존 기록·전환율 유지.
  const label=s=>s==='판매완료'?'개통 완료':s==='보류'?'조율중':s==='종료'?'처리 끝':s;
  const modeName={'판매':'개통','상담 모수':'상담','전환':'개통 완료'};
  const money=n=>n==null?'금액 미입력':Number(n).toLocaleString('ko-KR')+'원';
  const date=s=>s?String(s).slice(5).replace('-','/'):'';
  const days=s=>s?Math.round((Date.parse(today())-Date.parse(s))/86400000):0;
  const link=(url,label)=>`<a href="${e(url)}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`;
  const open=r=>r.stage && !['판매완료','종료'].includes(r.stage);
  const quote=r=>r.quoted || r.price!=null || r.terms || r.post?.category==='견적서'||/견적/.test(r.post?.title||'');
  const visit=r=>r.stage==='방문확정' && r.visit_at && day(r.visit_at)===today();
  const short=r=>r.customer || r.post?.title || '';
  const sale=r=>r.sold?.startsWith(month);
  const cohort=r=>r.started?.startsWith(month) && !!r.stage;
  const expired=r=>r.expires && r.expires<today();
  function reminders(r) {
    if(!open(r))return [];
    const list=[];
    if(r.callback && r.callback<=today()) list.push(r.callback===today()?'오늘 재연락':'재연락 기한 지남');
    if(r.stage==='방문확정' && Date.parse(r.visit_at)<Date.now()) list.push('방문 여부 확인');
    if(!r.callback && r.stage==='견적안내' && days(r.touched||r.quoted)>=2) list.push('견적 후 재연락');
    if(!r.callback && r.stage==='입고대기' && days(r.touched)>=7) list.push('재고 확인');
    if(['상담중','보류'].includes(r.stage) && !r.callback && days(r.touched)>=14) list.push('상담 유지 확인');
    if(expired(r)) list.push('견적 재확인');
    return list;
  }
  function classify(post, record, comments) {
    const r={...record,post,comments,key:post?'p'+post.id:'r'+record.id};
    const title=post?.title||'';
    r.report=record ? record.kind==='보고서' : /고객관리|종합보고|일일보고|\[정리\]|일일 마감/.test(title);
    r.type=r.report?'보고서':quote(r)?'견적서':/A\/S|AS접수|수리|액정|배터리|반품|교환/i.test(title+' '+(r.model||''))?'A/S·수리':r.stage||/개통|상담|신규|방문|예약|기변|가입|내방|번호이동/i.test(title)?'개통·상담':'기타';
    r.text=[title,post?.content,r.customer,r.model,r.memo,r.terms,r.stage,label(r.stage)!==r.stage?label(r.stage):'',r.price,...comments.map(c=>c.content)].join(' ').toLowerCase();
    return r;
  }
  async function all(make) {
    const out=[];
    for(let n=0;;n+=500) {
      const {data,error}=await make().range(n,n+499);
      if(error) throw error;
      out.push(...data);
      if(data.length<500)return out;
    }
  }
  async function refresh() {
    const ticket=++request;
    if(!rows.length) $('#rc-list').textContent='고객예약을 불러오는 중…';
    try {
      const [posts,records]=await Promise.all([
        all(()=>db.from('ai_board_posts').select('id,category,title,author,content,created_at,status').in('category',['고객예약','견적서']).order('id',{ascending:false})),
        demo?sample:all(()=>db.from(table).select('*').order('id'))
      ]);
      const ids=posts.map(p=>p.id), comments=new Map();
      for(let i=0;i<ids.length;i+=100) {
        const part=await all(()=>db.from('ai_board_comments').select('id,author,content,post_id,created_at').in('post_id',ids.slice(i,i+100)).order('id',{ascending:false}));
        for(const c of part) {
          if(!comments.has(c.post_id))comments.set(c.post_id,[]);
          comments.get(c.post_id).push(c);
        }
      }
      if(ticket!==request)return;
      const byPost=new Map(records.map(r=>[r.post_id,r]));
      rows=posts.map(p=>classify(p,byPost.get(p.id),comments.get(p.id)||[]))
        .concat(records.filter(r=>!r.post_id).map(r=>classify(null,r,[])));
      $('#rc-warn').hidden=true;
      render();
    } catch(err) {
      if(ticket!==request)return;
      $('#rc-warn').hidden=false;
      $('#rc-warn').textContent='최신 기록을 불러오지 못했어요. 새로고침하거나 기존 게시글 목록을 이용해 주세요.';
      if(!rows.length)$('#rc-list').textContent='';
    }
  }
  const checks={
    '전체':()=>true,'남은 것':r=>!r.report&&(!r.stage||open(r)),'고객':r=>!r.report,'개통·상담':r=>r.type==='개통·상담','견적서':r=>!r.report&&quote(r),
    'A/S·수리':r=>r.type==='A/S·수리','기타':r=>r.type==='기타','보고서':r=>r.report,
    '오늘 방문':visit,'재확인':r=>reminders(r).length,'견적 대기':r=>r.stage==='견적안내',
    '입고 대기':r=>r.stage==='입고대기','판매':sale,'상담 모수':cohort,'전환':r=>cohort(r)&&r.stage==='판매완료'
  };
  const count=k=>rows.filter(checks[k]).length;
  const tab=(k,label=k)=>`<button class="${count(k)?'':'rc-zero'}" data-mode="${k}" aria-pressed="${k===mode}">${label} <b>${count(k)}</b></button>`;
  function render() {
    $('#rc-stats').innerHTML=['오늘 방문','재확인','견적 대기','입고 대기','판매'].map(k=>tab(k,k==='판매'?Number(month.slice(5))+'월 개통':k)).join('');
    $('#rc-tabs').innerHTML=['전체','남은 것','고객','개통·상담','견적서','A/S·수리','기타','보고서'].map(k=>tab(k)).join('');
    $('#rc-onboard').hidden=rows.some(r=>r.stage);
    const n=count('상담 모수'), wins=count('전환');
    $('#rc-rate').innerHTML=`<strong>상담 전환율 ${n?(100*wins/n).toFixed(1)+'%':'—'}</strong> ${tab('상담 모수','상담')} ${tab('전환','개통 완료')}`;
    const q=query.trim().toLowerCase();
    const match=r=>!q||r.text.includes(q)||(/^\d{4,}$/.test(q)&&r.text.replace(/(\d)[ -](?=\d)/g,'$1').includes(q));
    const rank=r=>visit(r)?0:reminders(r).length?1:open(r)?2:r.report?5:r.stage?4:3;
    const recent=r=>r.touched||r.comments[0]?.created_at||r.post?.created_at||'';
    // 남은 것: 다시 볼 날이 지났거나 오늘인 것 → 아직 안 누른 새 건(최근 순) → 나머지(다시 볼 날 가까운 순)
    const left=r=>r.callback&&r.callback<=today()?0:!r.stage?1:2;
    const soon=(a,b)=>mode!=='남은 것'?0:left(a)-left(b)||(left(a)===1?recent(b).localeCompare(recent(a)):(a.callback||'9999').localeCompare(b.callback||'9999'));
    const list=rows.filter(r=>checks[mode](r)&&match(r)&&(mode!=='견적서'||!$('#rc-expired').checked||open(r)&&expired(r))&&(!stage||(stage==='미분류'?!r.stage&&!r.report:r.stage===stage)))
      .sort((a,b)=> soon(a,b) || rank(a)-rank(b) || (visit(a)&&visit(b)?Date.parse(a.visit_at)-Date.parse(b.visit_at):0) || recent(b).localeCompare(recent(a)));
    root.classList.toggle('rc-quotes',mode==='견적서');
    if(!list.some(r=>r.key===selected)) selected=wide.matches&&list.length?list[0].key:'';
    $('#rc-count').textContent=(modeName[mode]||mode)+' · '+list.length+'건';
    $('#rc-reset').hidden=!q&&!stage&&mode==='전체';
    $('#rc-list').innerHTML=list.map(r=>{
      const alerts=reminders(r);
      const info=[r.model,r.stage==='방문확정'?local(r.visit_at).replace('T',' '):'',open(r)&&r.callback?'재연락 '+date(r.callback):'',r.memo||(r.post?.title!==short(r)&&r.post?.title)||'',r.comments[0]?.content ? '최근 댓글 · '+r.comments[0].content : ''].filter(Boolean);
      const amount=!r.report&&quote(r)?(r.price!=null?money(r.price):'금액 미입력'):'';
      return `<article class="rc-row"><button class="rc-card" data-card="${r.key}" aria-expanded="${selected===r.key}">
        <span class="rc-line"><strong>${e(short(r))}</strong><em class="${r.sold?'sold':alerts.length?'alert':r.stage?'active':''}">${e(label(r.stage)||r.type)}</em></span>
        ${info.length?'<span class="rc-preview">'+e(info.join(' · ').slice(0,160))+'</span>':''}
        ${amount?'<span class="rc-quote">'+e(amount)+' · '+(r.quoted?date(r.quoted)+' 안내 · '+days(r.quoted)+'일 경과':'안내일 미입력')+'</span>':''}
        <span class="rc-meta">${e(alerts.join(' · ')|| (r.report?'보고서':r.stage?r.type:'상태 미등록'))} <small>${r.comments.length?'댓글 '+r.comments.length+' · ':''}${r.post?e(r.post.author)+' · '+e(date(day(r.post.created_at)))+' 올림':e(date(recent(r).slice(0,10)))}</small></span>
      </button>${!wide.matches&&selected===r.key?detail(r):''}</article>`;
    }).join('')||'<p class="rc-empty">조건에 맞는 기록이 없어요.</p>';
    $('#rc-side').innerHTML=wide.matches&&selected?detail(list.find(r=>r.key===selected)):'';
    $('#rc-side').scrollTop=0;
  }
  function detail(r) {
    const post=r.post;
    return `<section class="rc-detail"><div class="rc-line"><b>${e(label(r.stage)||r.type)}</b>${post?'<a href="#/p/'+post.id+'">원문 · 댓글 쓰기 ↗</a>':''}</div>
      <h3>${e(short(r))}</h3>
      ${post?'<p class="rc-by">'+e(post.author)+' · '+e(local(post.created_at).replace('T',' ').slice(5).replace('-','/'))+' 올림</p>':''}
      ${r.report?'':actions(r)}
      ${r.model?'<p>'+e(r.model)+'</p>':''}
      ${r.stage?'<p>상담 시작 '+e(r.started)+' · 최근 확인 '+e(r.touched)+'</p>':''}
      ${r.sold?'<p>개통일 '+e(r.sold)+'</p>':''}
      ${visit(r)||r.stage==='방문확정'?'<p>방문 '+e(local(r.visit_at).replace('T',' '))+'</p>':''}
      ${open(r)&&r.callback?'<p>재연락 '+e(r.callback)+'</p>':''}
      ${r.memo?'<div class="rc-note">'+e(r.memo)+'</div>':''}
      ${r.notion_id?link('https://www.notion.so/'+r.notion_id,'노션 고객 원본'):''}
      ${reminders(r).length?'<p class="rc-alert">'+e(reminders(r).join(' · '))+'</p>':''}
      ${quote(r)&&!r.report?`<div class="rc-box"><b>견적 · ${money(r.price)}</b><p>안내 ${e(r.quoted||'미입력')} · 유효기간 ${e(r.expires||'미입력')}</p><div class="rc-note">${e(r.terms||'원문에서 조건 확인')}</div>${expired(r)?'<strong class="rc-alert">유효기간 경과 · 정책 재확인</strong>':''}</div>`:''}
      ${r.comments.length?'<h4>상담 댓글 · 최신순</h4>'+r.comments.map(c=>'<div class="rc-comment"><b>'+e(c.author)+' · '+e(local(c.created_at).replace('T',' '))+'</b><div class="rc-note">'+e(c.content)+'</div></div>').join(''):''}
      ${post?'<h4>게시글 · '+e(post.author)+' · '+e(day(post.created_at))+'</h4><div class="post-body">'+renderBody(post.content)+'</div>':''}
      <button type="button" class="rc-more" data-edit="${r.key}">${r.report?'분류 변경':'세부 수정 (방문·재연락·견적·노션) ›'}</button>
    </section>`;
  }
  // 처리 끝(내부 키 '확인') · 조율중(내부 키 '보류') · 개통완료(내부 키 '완료') 세 버튼으로 상태를 바로 바꾼다. DB stage 값은 그대로 쓴다:
  // 처리 끝 → '종료'( 개통 안 함·견적 폐기 등, 더 볼 필요 없음)
  // 조율중 → '보류'(다시 볼 날 = callback, 고르면 그날 '오늘 재연락'), 개통완료 → '판매완료'(개통일=오늘). 세 버튼은 누른 뒤 몇 초 동안 토스트의 '되돌리기'로 바로 전 상태로 돌린다.
  // '남은 것' 탭은 달과 상관없이 아직 안 누른 새 건 + 조율중(+예전 진행 상태) 전부. 나중에 개통완료를 누르면 그날이 개통일이라 그 달 개통으로 잡힌다.
  const quick=r=>r.stage==='판매완료'?'완료':r.stage==='보류'?'보류':r.stage==='종료'?'확인':'';
  function actions(r) {
    const on=quick(r);
    const btn=(k,cls)=>`<button type="button" class="${cls}" data-quick="${k}" data-key="${r.key}" aria-pressed="${on===k}">${on===k?'✓ ':''}${k==='완료'?'개통완료':k==='보류'?'조율중':'처리 끝'}</button>`;
    return `<div class="rc-quick">${btn('확인','q-check')}${btn('보류','q-hold')}${btn('완료','q-done')}</div>`+
      (r.stage==='판매완료'?`<form class="rc-done" data-done="${r.key}" autocomplete="off"><input name="note" maxlength="200" enterkeyhint="done" aria-label="개통 메모 (선택)" placeholder="개통 메모 (선택) · 예: 번이 · 요금제 6개월"><button>메모 저장</button></form>`:'')+
      (r.stage==='보류'?`<form class="rc-done rc-hold" data-done="${r.key}" autocomplete="off"><input name="note" maxlength="200" enterkeyhint="done" aria-label="조율 메모 (선택)" placeholder="조율 메모 (선택) · 예: 가격 다시 연락"><button>메모 저장</button>
        <div class="rc-again"><span>다시 볼 날${r.callback?' <b>'+e(date(r.callback))+'</b>':''}</span>${[['내일',1],['3일 뒤',3],['1주 뒤',7],['1달 뒤','m']].map(([t,n])=>`<button type="button" data-again="${n}" data-key="${r.key}" aria-pressed="${r.callback===after(n)}">${r.callback===after(n)?'✓ ':''}${t}</button>`).join('')}</div></form>`:'');
  }
  function after(n) {
    const d=new Date(today()+'T00:00:00Z');
    if(n==='m')d.setUTCMonth(d.getUTCMonth()+1); else d.setUTCDate(d.getUTCDate()+Number(n));
    return d.toISOString().slice(0,10);
  }
  function plainRecord(r, patch) {
    const now=today();
    if(r.id)return patch;
    const started=r.started||(r.post?day(r.post.created_at):now);
    return {...patch,post_id:r.post?.id||null,kind:'상담',notion_id:null,customer:(r.customer||(r.post?.title||'').trim()||'고객').slice(0,80),model:'',memo:'',terms:'',started:started>now?now:started};
  }
  async function save(r, patch, msg, undoable) {
    if(saving||!r||r.report)return;
    saving=true;
    root.querySelectorAll('.rc-quick button,.rc-done button').forEach(b=>b.disabled=true);
    try {
      const rec=plainRecord(r,{...patch,revision:uuid(),editor:uid});
      const prev=r.id?{stage:r.stage,sold:r.sold??null,touched:r.touched,callback:r.callback??null,memo:r.memo??''}:null;
      let id=r.id;
      if(demo) {
        id=id||uuid();
        const {post,comments,key,report,type,text,...old}=r;
        sample=sample.filter(x=>x.id!==id).concat({...old,...rec,id});
      } else {
        const call=r.id?db.from(table).update(rec).eq('id',r.id).eq('revision',r.revision):db.from(table).insert(rec);
        const reply=await call.select('id').single();
        if(reply.error)throw reply.error;
        id=reply.data.id;
      }
      selected=r.key;
      await refresh();
      const text=(demo?'체험 화면에만 반영했어요. ':'')+msg;
      if(undoable&&toastUndo) toastUndo(text,()=>undo(r.key,id,prev),8000); else toast(text);
    } catch(err) {
      toast(['23505','PGRST116'].includes(err.code)?'다른 변경이 있어. 새로고침 후 다시 눌러 줘.':'저장하지 못했어. 접근 권한을 확인해 줘.');
      render();
    } finally {saving=false;}
  }
  // 바로 전 상태로 되돌리기: 기록이 없던 글이면 새로 만든 기록을 지우고, 있던 기록이면 상태·날짜·메모를 되돌린다.
  async function undo(key, id, prev) {
    const cur=rows.find(x=>x.key===key);
    if(!cur||cur.id!==id)throw new Error('이미 바뀐 기록이야. 새로고침 후 확인해 줘.');
    if(demo) {
      sample=sample.filter(x=>x.id!==id).concat(prev?[{...sample.find(x=>x.id===id),...prev}]:[]);
    } else {
      const call=prev?db.from(table).update({...prev,revision:uuid(),editor:uid}).eq('id',id).eq('revision',cur.revision):db.from(table).delete().eq('id',id).eq('revision',cur.revision);
      const reply=await call.select('id').single();
      if(reply.error)throw new Error('다른 변경이 있어. 새로고침 후 확인해 줘.');
    }
    selected=key;
    await refresh();
  }
  function setQuick(r, k) {
    if(!r||quick(r)===k)return;
    const now=today();
    const stage=k==='완료'?'판매완료':k==='보류'?'보류':'종료';
    save(r,{stage,touched:now,sold:stage==='판매완료'?now:null},k==='완료'?'개통완료로 저장했어요.':k==='보류'?'조율중으로 바꿨어요.':'처리 끝으로 넘겼어요.',true);
  }
  const withNote=(r,note)=>note?[`[${r.stage==='보류'?'조율':'개통'} ${date(today())}] ${note}`,r.memo||''].filter(Boolean).join('\n').slice(0,1000):r.memo||'';
  function saveNote(r, note) {
    if(!note)return;
    save(r,{memo:withNote(r,note),touched:today()},'메모를 저장했어요.');
  }
  function saveAgain(r, n, note) {
    if(!r||r.stage!=='보류')return;
    const to=after(n), off=r.callback===to;
    save(r,{callback:off?null:to,memo:withNote(r,note),touched:today()},off?'다시 볼 날을 지웠어요.':'다시 볼 날 '+date(to)+'로 저장했어요.');
  }
  const options=(a,v)=>a.map(x=>`<option value="${x}" ${v===x?'selected':''}>${label(x)}</option>`).join('');
  const uuid=()=>crypto.randomUUID();
  function notionId(raw) {
    if(!raw)return null;
    try {
      const u=new URL(raw);
      if(u.protocol!=='https:'||!/(^|\.)notion\.(so|com|site)$/.test(u.hostname))return null;
      return u.pathname.replaceAll('-','').match(/([a-fA-F0-9]{32})\/?$/)?.[1]?.toLowerCase()||null;
    } catch {return null;}
  }
  function edit(r={}) {
    const dlg=$('dialog');
    const field=(label,name,type='text',val=r[name]??'',attrs='')=>`<label>${label}<input name="${name}" type="${type}" value="${e(val)}" ${attrs}></label>`;
    const now=today();
    dlg.innerHTML=`<form autocomplete="off"><h3>${r.post||r.id?'상담 정보 관리':'노션 상담 연결'}</h3>
      <p>${e(r.post?.title||'노션 고객장부의 개별 상담 페이지를 연결해. 원문은 바뀌지 않아.')}</p>
      ${r.post?'<label>기록 구분<select name="kind">'+options(['상담','보고서'],r.report?'보고서':'상담')+'</select></label>':''}
      <fieldset>
        <label>노션 개별 페이지 링크${r.post?' (선택)':''}<input type="url" name="notion" value="${r.notion_id?'https://www.notion.so/'+r.notion_id:''}" placeholder="https://www.notion.so/…" ${r.post?'':'required'}></label>
        <div class="rc-grid">
          ${field('고객 구분명','customer','text',r.customer||'','required maxlength="80" placeholder="예: 김○○"')}
          ${field('기종 · 업무','model','text',r.model||'','maxlength="100"')}
          <label>상담 상태<select name="stage">${options(stages,r.stage)}</select></label>
          ${field('최초 상담일','started','date',r.started||(r.post?day(r.post.created_at):now),'required max="'+now+'"')}
          ${field('최근 상담·확인일','touched','date',r.touched||now,'required max="'+now+'"')}
          ${field('재연락일','callback','date')}
          ${field('방문 일시 (한국 시간)','visit_at','datetime-local',r.visit_at?local(r.visit_at):'')}
          ${field('개통일','sold','date',r.sold||now,'max="'+now+'"')}
        </div>
        <label>다음 할 일 · 메모<textarea name="memo" maxlength="1000" rows="2">${e(r.memo)}</textarea></label>
        <details ${quote(r)?'open':''}><summary>견적 정보</summary>
          <div class="rc-grid">${field('안내 금액 (원)','price','number',r.price??'','min="0" max="999999999"')}${field('안내일','quoted','date',r.quoted||'','max="'+now+'"')}${field('유효기간 종료일','expires','date')}</div>
          <label>당시 정책 · 요금제 · 유지 조건<textarea name="terms" maxlength="1000" rows="2">${e(r.terms)}</textarea></label>
        </details>
        <small>상태 변경 시 최근 확인일을 오늘로 맞춰. 방문·재연락은 이 화면에서만 표시돼. 당일 알림이 필요하면 후속관리에서 등록해.</small>
      </fieldset>
      <div role="alert" class="rc-alert"></div>
      <footer><button type="button" id="rc-cancel">취소</button><button class="rc-primary">저장</button></footer></form>`;
    const f=dlg.querySelector('form'), el=f.elements;
    function update() {
      const report=el.kind?.value==='보고서', st=el.stage.value;
      f.querySelector('fieldset').hidden=f.querySelector('fieldset').disabled=report;
      for (const [name,required] of [['visit_at','방문확정'],['sold','판매완료'],['callback','재연락'],['quoted','견적안내']]) {
        el[name].required=st===required;
        if(name==='sold'||name==='visit_at')el[name].parentElement.hidden=st!==required;
      }
      if(st==='견적안내')f.querySelector('details').open=true;
    }
    update();
    el.kind?.addEventListener('change',update);
    el.stage.onchange=()=>{
      el.touched.value=now;
      if(el.stage.value==='견적안내'&&!el.quoted.value)el.quoted.value=now;
      update();
    };
    $('#rc-cancel').onclick=()=>dlg.close();
    dlg.showModal();
    f.onsubmit=async ev=>{
      ev.preventDefault();
      if(saving)return;
      const error=msg=>f.querySelector('[role=alert]').textContent=msg;
      const val=k=>el[k].value.trim()||null;
      const report=el.kind?.value==='보고서';
      if(report&&r.stage&&!confirm('보고서로 재분류하면 이 상담의 상태·견적·메모가 지워지고 통계에서 제외돼. 변경할까?'))return;
      const notion_id=report?r.notion_id||null:notionId(val('notion'));
      if(!report&&val('notion')&&(!notion_id||notion_id===notionId(ledger)))return error('장부 전체가 아닌 개별 노션 페이지 링크를 확인해 줘.');
      const rec={post_id:r.post?.id||null,kind:report?'보고서':'상담',notion_id,revision:uuid(),editor:uid};
      for(const k of ['customer','model','memo','terms'])rec[k]=report?'':val(k)||'';
      for(const k of ['stage','started','touched','callback','quoted','expires','price'])rec[k]=report?null:val(k);
      rec.sold=rec.stage==='판매완료'?val('sold'):null;
      rec.visit_at=rec.stage==='방문확정'?iso(val('visit_at')):null;
      if(rec.price!==null)rec.price=Number(rec.price);
      if(!report&&rec.stage==='방문확정'&&!rec.visit_at)return error('방문 일시를 확인해 줘.');
      if(!report&&!rec.customer)return error('고객 구분명을 입력해 줘.');
      if(rec.touched<rec.started||rec.sold&&rec.sold<rec.started)return error('확인일과 개통일은 상담 시작일부터 선택해 줘.');
      if(rec.expires&&(!rec.quoted||rec.expires<rec.quoted))return error('견적 안내일과 유효기간을 확인해 줘.');
      if(notion_id&&rows.some(x=>x.notion_id===notion_id&&x.id!==r.id))return error('이미 연결된 노션 페이지야.');
      saving=true;
      f.querySelectorAll('button').forEach(b=>b.disabled=true);
      try {
        let saved;
        if(demo) {
          saved={...rec,id:r.id||uuid()};
          sample=sample.filter(x=>x.id!==saved.id).concat(saved);
        } else {
          const call=r.id?db.from(table).update(rec).eq('id',r.id).eq('revision',r.revision):db.from(table).insert(rec);
          const reply=await call.select('id').single();
          if(reply.error)throw reply.error;
          saved=reply.data;
        }
        dlg.close();
        selected=r.post?'p'+r.post.id:'r'+saved.id;
        reset();
        mode=report?'보고서':'고객';
        await refresh();
        root.querySelector('[aria-expanded=true].rc-card')?.scrollIntoView({block:'nearest'});
        toast(demo?'체험 화면에만 반영했어요.':'저장했어요.');
      } catch(err) {
        error(['23505','PGRST116'].includes(err.code)?'중복 또는 다른 변경이 있어. 새로고침 후 확인해 줘.':'저장하지 못했어. 날짜와 접근 권한을 확인해 줘.');
      } finally {saving=false;f.querySelectorAll('button').forEach(b=>b.disabled=false);}
    };
  }
  function reset() {
    mode='전체';query='';stage='';
    $('#rc-expired').checked=false;$('#rc-q').value='';$('#rc-stage').value='';
  }
  root.innerHTML=`
    <div class="rc-line rc-head"><h2>고객예약</h2><div>${demo?'':link(ledger,'고객장부')} <button id="rc-new" class="rc-primary">+ 노션 연결</button></div></div>
    <div id="rc-warn" role="alert" hidden></div>
    <div id="rc-onboard" hidden>카드를 열고 처리 끝·조율중·개통완료 중 하나를 누르면 현황에 반영돼. 게시글이 없는 건은 ‘+ 노션 연결’로 고객 페이지를 연결해.</div>
    <div id="rc-stats"></div>
    <div class="rc-line rc-analysis"><input aria-label="성과 기준월" type="month" value="${month}" id="rc-month"><div id="rc-rate"></div></div>
    <details class="rc-help"><summary>집계 기준 · 재확인 안내</summary>
    상태를 등록한 개별 상담만 집계해. 전환율은 선택한 달에 시작한 상담 중 현재 개통 완료인 비율이고, 개통 건수는 개통일 기준이야. 카드를 열고 처리 끝·조율중·개통완료 중 하나를 누르면 바로 저장돼(지금 상태엔 ✓). 잘못 눌렀으면 아래 뜨는 ‘되돌리기’를 몇 초 안에 눌러. 처리 끝은 개통 안 함·견적 폐기 등이라 더 안 떠. 개통완료는 오늘을 개통일로 넣고, 조율중은 다시 볼 날(내일·3일·1주·1달 뒤)을 고르면 그날 ‘오늘 재연락’으로 떠. 메모는 둘 다 선택이야. ‘남은 것’ 탭은 달과 상관없이 아직 아무 버튼도 안 누른 새 건과 조율중을 전부 보여 줘(다시 볼 날 된 것 → 새 건 → 나머지 순). 처리 끝·개통완료를 누르면 빠져. 방문·재연락·견적은 맨 아래 ‘세부 수정’에서 넣어. 오늘 방문은 여기서 방문확정한 건이야. 후속관리 일정은 별도로 확인해.<br>
    재연락일이 되거나 방문 시간이 지나면 표시해. 최근 확인 후 견적 2일, 입고 7일, 상담중·조율중 14일이 지나거나 견적이 만료된 건도 보여 줘. 직접 지정한 재연락일은 견적·입고·상담 경과일보다 우선해. 자동 발송은 없어.</details>
    <div class="rc-tools"><input id="rc-q" type="search" aria-label="고객 검색" placeholder="고객 · 기종 · 견적 · 댓글 검색"><select id="rc-stage" aria-label="상담 상태"><option value="">상태 전체</option>${options([...stages,'미분류'])}</select></div>
    <div id="rc-tabs"></div>
    <div class="rc-quote-tools"><label><input type="checkbox" id="rc-expired"> 유효기간 지난 진행 견적만 보기</label></div>
    <div class="rc-line rc-controls"><b id="rc-count" aria-live="polite"></b><button id="rc-reset" hidden>전체 보기</button><button id="rc-refresh">새로고침</button><button id="rc-classic">기존 목록</button></div>
    <div class="rc-work"><div id="rc-list"></div><aside id="rc-side"></aside></div><dialog aria-label="상담 정보 관리"></dialog>`;
  const measure=()=>root.style.setProperty('--rc-top',document.querySelector('.topbar').offsetHeight+'px');
  const observer=new ResizeObserver(measure); observer.observe(document.querySelector('.topbar'));
  measure();
  $('dialog').oncancel=ev=>{if(saving)ev.preventDefault();};
  $('#rc-q').oninput=ev=>{query=ev.target.value;render();if(query&&$('.rc-tools').getBoundingClientRect().top<=document.querySelector('.topbar').offsetHeight+1)$('#rc-tabs').scrollIntoView();};
  $('#rc-expired').onchange=render;
  $('#rc-stage').onchange=ev=>{stage=ev.target.value;render();};
  $('#rc-month').onchange=ev=>{month=ev.target.value||today().slice(0,7);ev.target.value=month;render();};
  $('#rc-reset').onclick=()=>{reset();render();};
  $('#rc-new').onclick=()=>edit();
  $('#rc-refresh').onclick=refresh;
  root.addEventListener('click',ev=>{
    const b=ev.target.closest('button');
    if(!b)return;
    const d=b.dataset;
    if(d.mode){
      if(b.closest('#rc-stats,#rc-rate'))reset();
      mode=d.mode;
      $('#rc-expired').checked=false;
      if(mode==='보고서')stage=$('#rc-stage').value='';
      render();
      const tab=$('#rc-tabs [aria-pressed=true]');
      if (tab) $('#rc-tabs').scrollLeft+=tab.getBoundingClientRect().left-$('#rc-tabs').getBoundingClientRect().left-10;
    }
    if(d.edit)edit(rows.find(r=>r.key===d.edit));
    if(d.quick)setQuick(rows.find(r=>r.key===d.key),d.quick);
    if(d.again)saveAgain(rows.find(r=>r.key===d.key),d.again,b.closest('form')?.elements.note.value.trim()||'');
    if(d.card){
      selected=selected===d.card&&!wide.matches?'':d.card;
      render();
      const active=$('[aria-expanded=true].rc-card');
      if(active&&!wide.matches) active.scrollIntoView({block:'start'});
      if(active) active.focus({preventScroll:true});
    }
  });
  root.addEventListener('submit',ev=>{
    const f=ev.target.closest('.rc-done');
    if(!f)return;
    ev.preventDefault();
    saveNote(rows.find(r=>r.key===f.dataset.done),f.elements.note.value.trim());
  });
  wide.addEventListener('change',refreshDates);
  function refreshDates(){
    if(root.isConnected && !root.hidden && root.offsetWidth && !document.hidden && !$('dialog').open && !root.querySelector('.rc-done:focus-within') && ![...root.querySelectorAll('.rc-done input')].some(x=>x.value)){const top=$('#rc-side').scrollTop;render();$('#rc-side').scrollTop=top;}
  }
  document.addEventListener('visibilitychange',refreshDates);
  const timer=setInterval(()=>{if(!root.isConnected)clearInterval(timer);else refreshDates();},60000);
  return {destroy(){request++;observer.disconnect();wide.removeEventListener('change',refreshDates);clearInterval(timer);document.removeEventListener('visibilitychange',refreshDates);},async show(sub){reset();mode=checks[sub]?sub:'전체';await refresh();},refresh};
};
