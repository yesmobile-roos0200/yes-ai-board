// Customer reservations. Board posts and comments remain the source documents.
window.createReservations = function ({root, db, demo, uid, esc:e, renderBody, today, day, local, iso, ledger, toast, toastUndo, preOpen, buildVisitItems, postContact, issueContact, onSchedule}) {
  const $ = s => root.querySelector(s);
  const stages=['상담중','견적안내','재연락','방문확정','입고대기','판매완료','보류','장기보류','진행보류','종료'];
  const table='board_reservations';
  const drafts=new Map(); // 상담별로 현재 화면에서만 임시 보관
  const wide=matchMedia('(min-width:960px)');
  let rows=[], pre=[], sample=[], loadedAt='', selected='', mode='진행중', query='', stage='', month=today().slice(0,7), request=0, saving=false;
  // 사용자에게는 '개통 완료'·'상담중'·'처리 끝'으로 보여 주고 DB 값(stage '판매완료'·'보류'·'종료')은 그대로 둔다 — 기존 기록·전환율 유지.
  const label=s=>s==='판매완료'?'개통 완료':s==='보류'?'상담중':s==='장기보류'?'조건대기':s==='진행보류'?'보류':s==='종료'?'처리 끝':s;
  // 2026-12-29 종훈 '개통완료 옆에 보류': DB '보류'는 이미 상담중이라 새 값 '진행보류'를 쓴다. 조건대기처럼 진행중에서 빠지고, 직접 정한 재연락 날짜만 알린다.
  const parked=r=>r.stage==='장기보류'||r.stage==='진행보류';
  const modeName={'판매':'개통','상담 모수':'상담','전환':'개통 완료','오늘 추천':'추천'};
  const money=n=>n==null?'금액 미입력':Number(n).toLocaleString('ko-KR')+'원';
  const date=s=>s?String(s).slice(5).replace('-','/'):'';
  const days=s=>s?Math.round((Date.parse(today())-Date.parse(s))/86400000):0;
  const link=(url,label)=>`<a href="${e(url)}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`;
  const open=r=>r.stage && !['판매완료','종료','장기보류','진행보류'].includes(r.stage);
  const quote=r=>r.quoted || r.price!=null || r.terms || r.post?.category==='견적서'||/견적/.test(r.post?.title||'')||r.hasSheet;
  const visit=r=>r.visit?.ymd===today();
  const upcoming=r=>r.visit?.ymd>today();
  const visitSoon=r=>visit(r)||upcoming(r);
  const visitText=v=>v.ymd+' '+(v.time||'시간 미정');
  const contact=r=>!r.report && !legacy(r) && !['판매완료','종료'].includes(r.stage) &&
    (r.callback || r.linkedContact || postContact(r.post) || '');
  const short=r=>r.customer || r.post?.title || '';
  const sale=r=>r.sold?.startsWith(month);
  const cohort=r=>r.started?.startsWith(month) && !!r.stage;
  const expired=r=>r.expires && r.expires<today();
  // 기존 보류는 상담중이다. 게시글 자체의 완료 표시는 개통 실적으로 간주하지 않는다.
  const legacy=r=>!r.report&&!r.stage&&r.post?.status==='완료';
  const inbox=r=>!r.report&&!r.stage&&!legacy(r);
  // 2026-12-24 #504: 아직 상태를 안 정한 새 건은 '대기'. 개통 완료 전(대기·상담중·상담·견적 등)은 '진행중' 탭에 계속 남는다.
  const badge=r=>legacy(r)?'기존 완료':label(r.stage)||(inbox(r)?'대기':r.type);
  const going=r=>inbox(r)||open(r);
  // 2026-12-30 종훈: 견적서 말머리 글은 '견적서' 칩에서 따로 본다. 상태를 안 정한 견적서는 기본 '진행중'에서 뺀다(상담중 등으로 바꾸면 다시 진행중).
  const sheetPost=r=>r.post?.category==='견적서';
  const ongoing=r=>going(r)&&!(sheetPost(r)&&inbox(r));
  const tone=r=>parked(r)?'condition':r.sold?'sold':reminders(r).length?'alert':inbox(r)?'wait':r.stage==='종료'?'active done':r.stage?'active':'';
  const reviewable=r=>open(r)||r.stage==='판매완료'||parked(r);
  // 다시 볼 날: 직접 정한 날 우선, 없으면 상담중 3일·개통완료 30일 뒤(다시 보기 규칙과 같음)
  const plus=(s,n)=>{if(!s)return '';const d=new Date(String(s).slice(0,10)+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
  const nextLook=r=>contact(r)||(!reviewable(r)?'':r.callback||(r.stage==='보류'?plus(r.touched,3):r.stage==='판매완료'?plus(r.touched||r.sold,30):''));
  // 2026-12-28 중요도: board_reservations.priority 1=1순위, 2=2순위, 비어 있으면 일반(0)
  const prio=r=>[1,2].includes(Number(r.priority))?Number(r.priority):0;
  const elapsed=r=>r.touched?'마지막 확인 '+(days(r.touched)>0?days(r.touched)+'일 전':'오늘'):'';
  function reminders(r) {
    if(r.stage==='판매완료'){
      if(r.callback)return r.callback<=today()?['개통 후 다시 보기']:[];
      return days(r.touched||r.sold)>=30?['개통 후 다시 보기']:[];
    }
    const list=[], due=contact(r);
    if(due && due<=today()) list.push(due===today()?'오늘 재연락':'재연락 기한 지남');
    if(r.visit && (r.visit.ymd<today() || (r.visit.time && r.visit.ymd===today() && r.visit.time<local(new Date().toISOString()).slice(11,16)))) list.push('방문 여부 확인');
    if(!open(r))return list;
    if(!due && r.stage==='보류' && days(r.touched)>=3) list.push('상담 확인');
    if(!due && r.stage==='견적안내' && days(r.touched||r.quoted)>=2) list.push('견적 후 재연락');
    if(!due && r.stage==='입고대기' && days(r.touched)>=7) list.push('재고 확인');
    if(r.stage==='상담중' && !due && days(r.touched)>=14) list.push('상담 유지 확인');
    if(expired(r)) list.push('견적 재확인');
    return list;
  }
  function classify(post, record, comments) {
    const r={...record,post,comments,key:post?'p'+post.id:'r'+record.id};
    const title=post?.title||'';
    r.report=record ? record.kind==='보고서' : /고객관리|종합보고|일일보고|\[정리\]|일일 마감/.test(title);
    r.hasSheet=!r.report && /(?:^|\n)\s*(?:#{1,6}\s*)?(?:\*\*|\[|■\s*)?(?:고객\s*)?견적서(?:\*\*|\])?(?=\s|$|[:：·])/.test(post?.content||'');
    r.type=r.report?'보고서':quote(r)?'견적서':/A\/S|AS접수|수리|액정|배터리|반품|교환/i.test(title+' '+(r.model||''))?'A/S·수리':r.stage||/개통|상담|신규|방문|예약|기변|가입|내방|번호이동/i.test(title)?'개통·상담':'기타';
    r.text=[title,post?.content,r.customer,r.model,r.memo,r.terms,badge(r),r.price,...comments.map(c=>c.content)].join(' ').toLowerCase();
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
  let knownCards=null;
  async function refresh() {
    const ticket=++request;
    if(!rows.length) $('#rc-list').textContent='고객예약을 불러오는 중…';
    try {
      const [posts,records,issues]=await Promise.all([
        all(()=>db.from('ai_board_posts').select('id,category,title,author,content,created_at,updated_at,status,priority,is_pinned,due_date').in('category',['고객예약','견적서']).order('id',{ascending:false})),
        demo?sample:all(()=>db.from(table).select('*').order('id')),
        all(()=>db.from('issues').select('id,title,customer,category,task_type,status,due_date,scheduled_at,source_ref,next_action,is_active')
          .eq('category','고객예약').eq('is_active',true).order('id'))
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
      const byPost=new Map(records.map(r=>[String(r.post_id),r]));
      loadedAt=new Date().toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit',hour12:false});
      rows=posts.map(p=>classify(p,byPost.get(String(p.id)),comments.get(p.id)||[]))
        .concat(records.filter(r=>!r.post_id).map(r=>classify(null,r,[])));
      const visits=buildVisitItems({posts,reservations:records,visitIssues:issues});
      const byKey=new Map(visits.map(v=>[v.key,v]));
      const cardByKey=new Map(rows.map(r=>[r.key,r]));
      for(const r of rows) { r.visit=byKey.get(r.key); r.links=[]; }
      pre=[];
      for(const i of issues) {
        if(i.status==='완료'||!preOpen(i))continue;
        const at=i.scheduled_at?day(i.scheduled_at):(i.due_date||'');
        const postId=/^post:(\d+)$/.exec(String(i.source_ref||'').trim())?.[1];
        const linked=postId && cardByKey.get('p'+postId);
        const text=[i.customer,i.title,i.task_type,i.next_action,at].join(' ').toLowerCase();
        const visit=byKey.get('i'+i.id), callback=issueContact(i);
        if(linked && going(linked) && !visit) {
          linked.links.push(i);
          linked.text+=' '+text;
          if(callback && (!linked.linkedContact || callback<linked.linkedContact)) linked.linkedContact=callback;
        } else {
          pre.push({...i,at,linked,text,visit,callback});
        }
      }
      pre.sort((a,b)=>(a.at||'9').localeCompare(b.at||'9')||(a.visit?.sortTime||'').localeCompare(b.visit?.sortTime||''));
      onSchedule(visits);
      ready=true;
      $('#rc-warn').hidden=true;
      const added = knownCards ? rows.filter(r=>!r.report && ongoing(r) && !knownCards.has(r.key)).length : 0;
      knownCards=new Set(rows.map(r=>r.key));
      render();
      if (added) {
        const countEl=$('#rc-modes [data-mode="진행중"] b');
        if (countEl) {
          countEl.classList.add('rc-arrived');
          countEl.title='새 상담 '+added+'건';
          window.YesMotion?.pop(countEl);
          setTimeout(()=>{ countEl.classList.remove('rc-arrived');countEl.removeAttribute('title'); },2500);
        }
      }
    } catch(err) {
      if(ticket!==request)return;
      $('#rc-warn').hidden=false;
      $('#rc-warn').textContent='최신 기록을 불러오지 못했어요. 새로고침하거나 기존 게시글 목록을 이용해 주세요.';
      if(!rows.length)$('#rc-list').textContent='';
    }
  }
  // 약속한 연락은 건수 제한 없이 유지한다. 자동 추천만 한국 날짜별로 세 건을 고정한다.
  const dailyKey='yes_rc_daily_v1_'+uid;
  let ready=false, daily=null, showRest=false, autoRows=[], picks=new Set();
  const contactDue=r=>!!contact(r) && contact(r)<=today();
  function autoDate(r) {
    if(r.report || !open(r) || r.visit || contact(r) || !r.touched || r.touched>=today()) return '';
    const wait={'보류':3,'상담중':14,'견적안내':2,'입고대기':7}[r.stage];
    if(!wait) return '';
    const due=plus(r.touched,wait);
    return expired(r) && r.expires<due ? r.expires : due;
  }
  function dailyReview() {
    if(!ready)return;
    const now=today();
    autoRows=rows.map(r=>({key:r.key,at:autoDate(r),touched:r.touched})).filter(x=>x.at&&x.at<=now)
      .sort((a,b)=>a.at.localeCompare(b.at)||a.touched.localeCompare(b.touched)||a.key.localeCompare(b.key));
    if(daily?.day!==now) {
      let previous;
      if(!demo)try {previous=JSON.parse(localStorage.getItem(dailyKey));}catch(_){}
      if(previous?.day===now && Array.isArray(previous.keys)) daily=previous;
      else {
        daily={day:now,keys:autoRows.slice(0,3).map(x=>x.key)};
        // 이름·번호·메모는 저장하지 않는다. 저장을 막은 환경에서는 열린 화면에서만 유지한다.
        if(!demo)try {localStorage.setItem(dailyKey,JSON.stringify(daily));}catch(_){}
      }
      showRest=false;
    }
    picks=new Set(autoRows.filter(x=>daily.keys.includes(x.key)).map(x=>x.key));
  }
  const compact=v=>String(v||'').normalize('NFKC').toLowerCase().replace(/[\s-]/g,'');
  function conditionFilter() {
    const model=compact($('#rc-model').value), low=$('#rc-low'),high=$('#rc-high');
    const min=low.value===''?0:Math.round(low.valueAsNumber*10000);
    const max=high.value===''?Infinity:Math.round(high.valueAsNumber*10000);
    const missing=$('#rc-no-price').checked, range=low.value!==''||high.value!=='';
    const valid=missing || (low.validity.valid && high.validity.valid && min<=max);
    const byModel=r=>!model||compact([r.model,r.post?.title,r.post?.content,r.memo,r.terms].join(' ')).includes(model);
    const unknown=rows.filter(r=>r.stage==='장기보류'&&byModel(r)&&r.price==null).length;
    low.disabled=high.disabled=missing;
    $('#rc-no-price-n').textContent=unknown;
    $('#rc-condition-info').textContent=!valid?'금액 범위를 확인해 주세요. 최소는 최대보다 작거나 같아야 해요.':
      missing?'안내 금액을 입력하지 않은 상담만 표시해요.':range?'입력된 안내 금액 기준 · 금액 미입력 건 제외':'기종·상담 원문 검색 · 가격은 입력된 안내 금액 기준';
    return r=>valid && byModel(r) && (missing?r.price==null:!range||(r.price!=null&&r.price>=min&&r.price<=max));
  }
  const checks={
    '진행중':ongoing,'상담중':open,'조건대기':r=>r.stage==='장기보류','개통완료':r=>r.stage==='판매완료','보류':r=>r.stage==='진행보류',
    '다시 보기':r=>reminders(r).length>0,'기존 완료':legacy,
    // 2026-12-28 종훈: 거의 안 쓰는 '다시 보기' 자리에 중요도(1순위·2순위) 찍힌 건 전부. 순위 순, 같은 순위는 기존 정렬.
    '재연락 기한':contactDue,
    '오늘 추천':r=>picks.has(r.key)||(showRest&&autoRows.some(x=>x.key===r.key)),
    '중요':r=>!r.report&&prio(r)>0,
    '전체':()=>true,'남은 것':going,'고객':r=>!r.report,'개통·상담':r=>r.type==='개통·상담','견적서':r=>!r.report&&sheetPost(r),
    'A/S·수리':r=>r.type==='A/S·수리','기타':r=>r.type==='기타','보고서':r=>r.report,
    '재연락':r=>!!contact(r),'오늘 방문':visit,'방문 예정':visitSoon,'재확인':r=>reminders(r).length,'견적 대기':r=>r.stage==='견적안내',
    '입고 대기':r=>r.stage==='입고대기','판매':sale,'상담 모수':cohort,'전환':r=>cohort(r)&&r.stage==='판매완료'
  };
  const preMatches=(i,k)=>['진행중','전체','고객'].includes(k) ||
    (k==='재연락 기한' && contactDue(i)) || (k==='방문 예정' && visitSoon(i)) || (k==='오늘 방문' && visit(i)) || (k==='재연락' && !!i.callback);
  const count=k=>rows.filter(checks[k]).length+pre.filter(i=>preMatches(i,k)).length;
  const tab=(k,label=k,cls='')=>`<button class="${[count(k)?'':'rc-zero',cls].filter(Boolean).join(' ')}" data-mode="${k}" aria-pressed="${!query.trim()&&k===mode}">${label} <b>${count(k)}</b></button>`;
  // 2027-01-01 뮤즈 #708-2, 종훈 '둘 다 반영': 견적서는 상태가 아니라 문서 묶음이라 상태 탭(진행중·조건대기·개통완료·보류)과 떼어 오른쪽 문서 칩으로 둔다.
  const docIcon='<svg class="rc-doc-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>';
  const mainModes=['진행중','조건대기','개통완료','보류','견적서'];
  // 제목 앞 [개통·상담] 같은 분류 말머리는 목록에서만 숨겨 고객 이름부터 보이게 한다. 원래 제목은 상세에 그대로.
  const headless=t=>t.replace(/^(?:\s*\[(?:고객|예약|개통|상담|방문|견적서?|문의|중고|기변|신규|번호이동|수리|A\/S|AS|[·\/\s])+\])+\s*/,'')||t;
  // 2026-12-30 종훈: 방문·재연락 묶음엔 15일 안에 다가온 날짜만. 그보다 먼 건 아래 목록에 날짜 표시 그대로 둔다
  const soonDay=d=>!!d&&d<=after(15);
  const groupOf=r=>soonDay(r.visit?.ymd||contact(r))?0:prio(r)?1:2;
  const groupDay=r=>r.visit?.ymd||contact(r);
  function render() {
    const q=query.trim().toLowerCase();
    dailyReview();
    const filtering=!q&&mode==='조건대기';
    $('#rc-conditions').hidden=!filtering;
    const accepts=filtering?conditionFilter():()=>true;
    const due=count('재연락 기한'), more=autoRows.length-picks.size;
    const todayBox=$('#rc-today');
    todayBox.hidden=!(due||mode==='재연락 기한');
    todayBox.innerHTML=due||mode==='재연락 기한'?tab('재연락 기한','오늘까지 재연락'):'';
    const rest=$('#rc-rest');
    rest.hidden=!!q||mode!=='오늘 추천'||!more;
    rest.textContent=showRest?'추천만 보기':'나머지 '+more+'건 더 보기';
    rest.setAttribute('aria-expanded',String(showRest));
    // 2026-12-29 종훈 '더 심플하게, 컨텐츠가 주': 탭 셋만 두고 상담중·중요·추천 등은 ⋯ 안으로. 진행중 목록은 구분 제목으로 나눈다.
    $('#rc-modes').innerHTML=mainModes.map(k=>k==='견적서'?tab(k,docIcon+'견적서','rc-doc'):tab(k)).join('');
    // 2027-01-01 뮤즈 #708-1: 오늘 방문이 있으면 검색칸 위에 한 줄로 꺼낸다(⋯ 안에 숨지 않게). 없으면 줄 자체를 안 띄운다.
    const todayVisits=rows.filter(visit).concat(pre.filter(i=>visit(i)))
      .sort((a,b)=>(a.visit?.sortTime||'99').localeCompare(b.visit?.sortTime||'99'));
    const vbar=$('#rc-visit');
    vbar.hidden=!!q||!todayVisits.length;
    if(!vbar.hidden){
      const on=mode==='오늘 방문';
      const who=todayVisits.slice(0,3).map(r=>`<span>${e(r.visit.time||'시간 미정')} ${e(r.customer||short(r)||r.title||'')}</span>`).join('');
      vbar.innerHTML=`<button type="button" data-mode="${on?'진행중':'오늘 방문'}" aria-pressed="${on}"><strong>오늘 방문 <b>${todayVisits.length}</b>건</strong><span class="rc-visit-who">${who}${todayVisits.length>3?'<span>외 '+(todayVisits.length-3)+'건</span>':''}</span><i aria-hidden="true">${on?'전체 보기':'›'}</i></button>`;
    } else vbar.innerHTML='';
    // 2026-12-28 종훈: '오늘 추천' 버튼을 '중요' 바로 옆으로 옮기고 이름을 '추천'으로.
    $('#rc-review').innerHTML=tab('상담중')+tab('중요')+
      (autoRows.length||mode==='오늘 추천'?`<button type="button" data-mode="오늘 추천" aria-pressed="${!q&&mode==='오늘 추천'}">${picks.size?'추천 <b>'+picks.size+'</b>':'추천 확인 끝'}</button>`:'');
    $('#rc-extra').innerHTML=['오늘 방문','방문 예정','재연락','견적 대기','입고 대기','판매'].map(k=>tab(k,k==='판매'?Number(month.slice(5))+'월 개통':k)).join('');
    $('#rc-tabs').innerHTML=['전체','고객','개통·상담','A/S·수리','기타','기존 완료','보고서'].map(k=>tab(k)).join('');
    const n=count('상담 모수'), wins=count('전환');
    $('#rc-rate').innerHTML=`<strong>상담 전환율 ${n?(100*wins/n).toFixed(1)+'%':'—'}</strong> ${tab('상담 모수','상담')} ${tab('전환','개통 완료')}`;
    const numeric=/^[\d().\s-]+$/.test(q)?q.replace(/\D/g,''):'';
    const match=r=>!q||r.text.includes(q)||r.text.replace(/\s/g,'').includes(q.replace(/\s/g,''))||
      (numeric.length>=4&&r.text.replace(/(\d)[(). -]+(?=\d)/g,'$1').includes(numeric));
    // 정렬(2026-12-26 3차): 오늘 방문 → 다가오는 방문(방문일 빠른 순) → 대기·최근 재연락/수정(최신 활동 순) → 중요도 표시 → 다시 볼 것(오래된 것부터) → 상담중 → 나머지 → 보고서
    // 방문 예정·최근 올린 새 건(대기)·최근 48시간 내 재연락/수정된 건을 최상단에, 그다음 중요도 표시 건(priority 높음/긴급/중요 · 고정)을 올린다.
    // 2026-12-26 속도·디버깅 2번: 같은 10분 안에 5건 넘게 한꺼번에 고쳐진 글(양식 일괄 정리 등)의 수정 시각은 '최근 수정'으로 안 센다.
    const bulkSlots=new Map();
    rows.forEach(r=>{const u=Date.parse(r.post?.updated_at||''),c=Date.parse(r.post?.created_at||'');if(!Number.isNaN(u)&&!(u-c<60000)){const k=Math.floor(u/600000);bulkSlots.set(k,(bulkSlots.get(k)||0)+1);}});
    const postEdit=r=>{const u=Date.parse(r.post?.updated_at||'');return !Number.isNaN(u)&&(bulkSlots.get(Math.floor(u/600000))||0)>=5?'':r.post?.updated_at;};
    const latestMs=r=>Math.max(...[r.touched,r.comments[0]?.created_at,postEdit(r),r.post?.created_at].map(s=>Date.parse(s||'')).filter(n=>!Number.isNaN(n)),0);
    const recent=r=>{const ms=latestMs(r);return ms?new Date(ms).toISOString():'';};
    const activeRecent=r=>!r.report&&(open(r)||reminders(r).length)&&latestMs(r)>0&&(Date.now()-latestMs(r)<=48*3600*1000);
    const highPrio=r=>{
      if(r.report||!open(r)) return false;
      if(prio(r)) return true;
      const p=String(r.post?.priority||'').trim().toLowerCase();
      if(['높음','긴급','중요','최상','high','urgent','p1','p0'].includes(p)) return true;
      if(r.post?.is_pinned) return true;
      return /(중요도\s*[:：]?\s*(높음|상|긴급|최상)|\[중요\]|\[긴급\]|★\s*중요)/.test(String(r.post?.title||'')+'\n'+String(r.post?.content||''));
    };
    const rank=r=>visit(r)?0:upcoming(r)?1:(inbox(r)||activeRecent(r))?2:highPrio(r)?3:reminders(r).length?4:open(r)?5:r.report?7:6;
    const dueOrder=r=>contact(r)||r.callback||r.touched||''; // 다시 볼 날 오래된 것부터 ('다시 보기' 탭과 같은 기준)
    const order=(a,b)=>{
      const d=rank(a)-rank(b);
      if(d) return d;
      if(visitSoon(a)&&visitSoon(b)) return a.visit.ymd.localeCompare(b.visit.ymd)||a.visit.sortTime.localeCompare(b.visit.sortTime);
      if(rank(a)===3&&prio(a)!==prio(b)) return (prio(a)||9)-(prio(b)||9); // 중요도 표시 건끼리는 1순위 → 2순위 → 나머지
      if(rank(a)===4) return dueOrder(a).localeCompare(dueOrder(b))||recent(b).localeCompare(recent(a));
      return recent(b).localeCompare(recent(a));
    };
    const grouped=!q&&!stage&&mode==='진행중';
    const list=rows.filter(r=>q?!r.report&&match(r):checks[mode](r)&&accepts(r)&&(mode!=='견적서'||!$('#rc-expired').checked||open(r)&&expired(r))&&(!stage||(stage==='미분류'?inbox(r):r.stage===stage)))
      .sort((a,b)=>!q&&mode==='오늘 추천'? Number(picks.has(b.key))-Number(picks.has(a.key))||autoDate(a).localeCompare(autoDate(b))||a.touched.localeCompare(b.touched):
        ['재연락','재연락 기한','다시 보기'].includes(mode)? dueOrder(a).localeCompare(dueOrder(b))||recent(b).localeCompare(recent(a)) : mode==='중요'? prio(a)-prio(b)||order(a,b) :
        grouped? groupOf(a)-groupOf(b)||(groupOf(a)===0?groupDay(a).localeCompare(groupDay(b))||(a.visit?.sortTime||'99').localeCompare(b.visit?.sortTime||'99'):groupOf(a)===1?prio(a)-prio(b):0)||order(a,b) : order(a,b));
    root.classList.toggle('rc-quotes',!q&&mode==='견적서');
    if(!list.some(r=>r.key===selected)) selected=wide.matches&&list.length?list[0].key:'';
    const preList=pre.filter(i=>q?match(i):!stage&&preMatches(i,mode));
    const showPre=preList.length>0;
    $('#rc-count').textContent=(q?'전체 고객 검색':modeName[mode]||mode)+' · '+(list.length+preList.length)+'건';
    const sortText=q?'':mode==='오늘 추천'?(showRest?'추천과 나머지 확인 대상':'확인할 날이 오래된 상담부터 · 하루 최대 3건'):mode==='재연락 기한'?'직접 지정 · 기한이 지난 연락과 오늘 연락':mode==='재연락'?'연락 날짜가 있는 상담':mode==='다시 보기'?'다시 볼 날 오래된 순':mode==='중요'?'1순위 → 2순위 순':'';
    $('#rc-sort').textContent=sortText;
    $('#rc-sort').hidden=!sortText;
    $('#rc-reset').hidden=!q&&!stage&&mode==='진행중';
    // 탭 이름과 건수를 되풀이하지 않는다. 검색하거나 ⋯에서 고른 필터가 걸렸을 때만 무엇을 보는지 알려 준다.
    const conditioned=filtering&&(['#rc-model','#rc-low','#rc-high'].some(s=>$(s).value.trim())||$('#rc-no-price').checked);
    $('.rc-controls').hidden=!q&&!stage&&mainModes.includes(mode)&&!conditioned;
    if(conditioned)$('#rc-count').textContent='조건대기 · 조건에 맞는 '+list.length+'건';
    if(!q&&stage)$('#rc-count').textContent=(stage==='미분류'?stage:label(stage))+' · '+(list.length+preList.length)+'건';
    $('#rc-menu').classList.toggle('is-on',!!stage||!mainModes.includes(mode)||conditioned);
    const dleft=s=>{const n=-days(s);return n===0?'오늘':n>0?'D-'+n:(-n)+'일 지남';};
    const preCard=i=>`<a class="rc-pre-i" href="#/issues?open=${encodeURIComponent(i.id)}"><span class="rc-line"><strong>${e(i.customer||i.title||'')}</strong><em class="${i.at&&i.at<=today()?'alert':'wait'}">${i.at?e(dleft(i.at)):'날짜 없음'}</em></span><span class="rc-preview">${e([i.task_type,i.visit?'방문 '+date(i.at)+' '+(i.visit.time||'시간 미정'):i.at?(i.callback?'재연락 ':'')+date(i.at):'',i.linked?'글은 '+badge(i.linked):''].filter(Boolean).join(' · '))}</span></a>`;
    const preBox=showPre&&!grouped?`<section class="rc-pre" aria-label="개통 전 일정"><p class="rc-pre-h"><b>개통 전 일정 ${preList.length}건</b></p>${preList.map(preCard).join('')}</section>`:'';
    const card=r=>{
      const note=(r.memo||'').trim().split(/\r?\n/,1)[0] || r.comments[0]?.content?.trim();
      const title=short(r), model=r.model?.trim();
      const device=model&&!compact(title).includes(compact(model))?model:'';
      const sheet=r.hasSheet||r.post?.category==='견적서'||/견적서(?:\s*첨부|\s*전달|\s*안내)/.test(r.post?.title||'');
      // 2026-12-30 종훈: 견적서 칩 안에선 전부 견적서라 '견적서 있음' 줄을 안 띄운다(다른 칩은 그대로).
      const amount=r.report?'':r.price!=null?'안내 '+money(r.price):sheet?(!q&&mode==='견적서'?'':'견적서 있음'):r.quoted?'견적 안내':r.terms?'안내 조건 있음':'';
      const look=nextLook(r), due=contact(r), check=reminders(r);
      const info=[amount, expired(r)&&amount?'유효기간 지남':'', r.quoted&&amount?date(r.quoted)+' 안내':''].filter(Boolean);
      const auto=autoDate(r);
      const directCheck=!q && mode==='오늘 추천' && picks.has(r.key) && !drafts.has(r.key) && (wide.matches||selected!==r.key);
      return `<article class="rc-row${directCheck?' rc-daily-row':''}"><button class="rc-card" data-card="${r.key}" aria-expanded="${selected===r.key}">
        <span class="rc-line"><strong>${e(r.customer?title:headless(title))}</strong>${device?'<span class="rc-model">'+e(device)+'</span>':''}${prio(r)?'<i class="rc-prio p'+prio(r)+'">'+prio(r)+'순위</i>':''}<em class="${tone(r)}">${e(badge(r))}</em></span>
        ${info.length?'<span class="rc-quote">'+e(info.join(' · '))+'</span>':''}
        ${note?'<span class="rc-preview rc-latest">'+(r.memo?.trim()?'메모 · ':'최근 댓글 · ')+e(note.slice(0,150))+'</span>':''}
        ${r.visit?'<span class="rc-look rc-visit">방문 '+e(visitText(r.visit).slice(5).replace('-','/'))+(upcoming(r)?' · '+e(dleft(r.visit.ymd)):'')+'</span>':''}
        ${r.visit?.conflict?'<span class="rc-date-check">날짜 확인 · 게시글 '+e(date(r.visit.conflict))+'</span>':''}
        ${due?'<span class="rc-look rc-direct'+(contactDue(r)?' due':soonDay(due)?'':' far')+'">재연락 '+e(date(due))+' · '+e(dleft(due))+' · 직접 지정</span>':''}
        ${!due&&r.stage==='판매완료'&&look?'<span class="rc-look">개통 후 확인 '+e(date(look))+'</span>':''}
        ${!due&&auto&&auto<=today()&&(!q&&mode==='오늘 추천'||picks.has(r.key))?'<span class="rc-look">'+(picks.has(r.key)?'추천':'자동 확인')+' · '+e(elapsed(r))+'</span>':''}
        ${check.includes('방문 여부 확인')?'<span class="rc-look">방문 여부 확인</span>':''}
        ${!due&&r.stage!=='판매완료'&&look&&look>today()?'<span class="rc-look">자동 확인 '+e(date(look))+'</span>':''}
      </button>${directCheck?`<button type="button" data-check="${r.key}" aria-label="${e(title)} 확인했음">확인했음</button>`:''}${!wide.matches&&selected===r.key?detail(r):''}</article>`;
    };
    // 진행중: 방문·재연락(날짜순) → 중요(1·2순위) → 그 외. 한 고객은 맨 앞 구분에 한 번만 나온다.
    const cards=grouped?['방문·재연락','중요','그 외 상담'].map((name,g)=>{
      const items=list.filter(r=>groupOf(r)===g).map(r=>({day:groupDay(r)||'',html:card(r)}));
      if(g===0){
        preList.filter(i=>soonDay(i.at)).forEach(i=>items.push({day:i.at,html:preCard(i)}));
        items.sort((a,b)=>a.day.localeCompare(b.day));
      }
      if(g===2) preList.filter(i=>!soonDay(i.at)).forEach(i=>items.unshift({day:'',html:preCard(i)}));
      return items.length?`<h3 class="list-group">${name}${g===0?' <small>15일 안</small>':''} <b>${items.length}</b></h3>${items.map(x=>x.html).join('')}`:'';
    }).join(''):list.map(card).join('');
    $('#rc-list').innerHTML=preBox+cards||'<p class="rc-empty">'+(!q&&!stage&&mode==='진행중'?'<b>진행중 0건</b>':'조건에 맞는 기록이 없어요.')+'</p>';
    if(!q && mode==='오늘 추천'&&!list.length) $('#rc-list').innerHTML='<p class="rc-empty">추천한 상담을 모두 확인했어요.</p>';
    $('#rc-side').innerHTML=wide.matches&&selected?detail(list.find(r=>r.key===selected)):'';
    $('#rc-side').scrollTop=0;
    fitSoon();
  }
  // 제목이나 본문에 명시된 견적만 분리한다. 금액은 임의로 계산하지 않는다.
  function splitDetail(r) {
    const body=(r.post?.content||'').trim();
    if(r.report||!body)return {sheet:'',body};
    const lines=body.split(/\r?\n/);
    const quoteTitle=/^\s*(?:#{1,6}\s*)?(?:\*\*|\[|■\s*)?(?:고객\s*)?견적서(?:\*\*|\])?(?=\s|$|[:：·])/;
    const start=lines.findIndex(line=>quoteTitle.test(line));
    if(start>=0){
      const level=lines[start].trim().match(/^#+/)?.[0].length||6;
      let end=start+1;
      for(;end<lines.length;end++){
        const next=lines[end].trim(), heading=next.match(/^(#+)\s/);
        if((heading&&heading[1].length<=level)||/^---+$/.test(next)||/^(?:\*\*|\[|■\s*)?(?:상담\s*(?:이력|내용|기록)|요청사항|특이사항|기타 내용|메모|후속관리|원본 링크)(?:$|[\]*:： ])/.test(next))break;
      }
      const headingOnly=!lines[start].replace(quoteTitle,'').replace(/[:：*]/g,'').trim();
      const sheet=lines.slice(headingOnly?start+1:start,end).join('\n').trim();
      if(sheet){
        return {sheet,body:[...lines.slice(0,start),...lines.slice(end)].join('\n').trim()};
      }
    }
    return r.post.category==='견적서'||/견적/.test(r.post.title||'')?{sheet:body,body:''}:{sheet:'',body};
  }
  // 2026-12-26 최종 1안: 고객예약 본문에 날짜+단계(MM/DD · 단계) 패턴이 있으면
  // 상단 2줄 요약 + 왼쪽 세로 타임라인(시간순: 오래된 위 → 최신 아래)으로 표시한다.
  // 패턴이 없는 기존 글은 기존 renderBody(body)를 그대로 유지한다.
  function renderChatBody(body) {
    const rawLines = String(body || '').split(/\r?\n/);
    const stageMap = raw => {
      const s = String(raw || '').replace(/\s+/g, ' ').trim();
      if (/예약\s*확정|방문\s*확정|방문\s*예정|^예약$/.test(s)) return { label: '예약 확정', cls: 'confirm' };
      if (/보류|대기|고민/.test(s)) return { label: '보류', cls: 'hold' };
      if (/재\s*연락|다시\s*연락|재\s*문의/.test(s)) return { label: '재연락', cls: 'normal' };
      if (/완료|개통/.test(s)) return { label: '완료', cls: 'done' };
      if (/견적|안내/.test(s)) return { label: '견적', cls: 'normal' };
      if (/문의|상담|접수/.test(s)) return { label: '문의', cls: 'normal' };
      return null;
    };
    const itemRe = /^[-*•]?\s*(?:\*\*|\[)?(\d{4}[-./])?(\d{1,2})[-./](\d{1,2})(?:\s*\([^)]{1,4}\))?(?:\*\*)?\s*[·\-–|:]\s*(?:\*\*)?(예약\s*확정|방문\s*확정|방문\s*예정|예약|재\s*연락|다시\s*연락|재\s*문의|문의|상담|접수|견적|안내|보류|대기|고민|완료|개통\s*완료|개통)(?:\*\*)?(?:\s*\])?\s*(?:[:：·\-–]\s*(.*)|(.*))$/;
    const items = [];
    const summaryLines = [];
    let current = null;
    let seenTimeline = false;
    const nowYear = Number(today().slice(0, 4));
    for (const raw of rawLines) {
      const t = raw.trim();
      if (!t || /^---+$/.test(t)) continue;
      if (/^(?:#{1,6}\s*)?(?:\*\*)?(?:상담\s*(?:내역|이력|기록|내용|타임라인)|진행\s*내역)(?:\*\*)?[:：]?\s*$/.test(t)) continue;
      const m = t.match(itemRe);
      if (m) {
        seenTimeline = true;
        const y = m[1] ? Number(m[1].replace(/\D/g, '')) : nowYear;
        const mo = Number(m[2]), da = Number(m[3]);
        const st = stageMap(m[4]) || { label: m[4].trim(), cls: 'normal' };
        const dateLabel = String(mo).padStart(2, '0') + '/' + String(da).padStart(2, '0');
        const sortKey = `${y}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`;
        const firstMemo = (m[5] ?? m[6] ?? '').replace(/^[:：·\-–]\s*/, '').trim();
        current = { sortKey, dateLabel, stage: st.label, cls: st.cls, memos: firstMemo ? [firstMemo] : [], idx: items.length };
        items.push(current);
        continue;
      }
      if (!seenTimeline) {
        summaryLines.push(t.replace(/^[-*•]\s*/, '').replace(/\*\*/g, ''));
      } else if (current) {
        current.memos.push(t.replace(/^[-*•]\s*/, '').replace(/\*\*/g, ''));
      }
    }
    if (!items.length) return renderBody(body);
    // 시간순 정렬: 오래된 기록 위 → 최신 기록 아래
    items.sort((a, b) => a.sortKey.localeCompare(b.sortKey) || a.idx - b.idx);
    const sumHtml = summaryLines.length
      ? `<div class="rc-tl-summary">${summaryLines.slice(0, 2).map(s => `<div>${e(s)}</div>`).join('')}</div>`
      : '';
    const tlHtml = items.map(it => {
      const memoText = it.memos.join('\n').trim();
      return `<div class="rc-tl-item rc-tl-${it.cls}">
        <span class="rc-tl-dot" aria-hidden="true"></span>
        <div class="rc-tl-body">
          <div class="rc-tl-head">${e(it.dateLabel)} · ${e(it.stage)}</div>
          ${memoText ? `<div class="rc-tl-memo">${e(memoText)}</div>` : ''}
        </div>
      </div>`;
    }).join('');
    return `${sumHtml}<div class="rc-tl">${tlHtml}</div>`;
  }
  function priceDrop(r,sheet) {
    if (expired(r)) return '';
    const amounts=window.YesMotion?.prices([sheet,r.terms].filter(Boolean).join('\n'));
    if (!amounts) return '';
    const {list,final,financed}=amounts;
    return `<div class="rc-prices"><span>출고가 <s>${money(list)}</s></span>
      <strong><small>${financed?'할부원금':'구매가'}</small> <b>${money(final)}</b></strong>
      ${financed?'':'<em>'+money(list-final)+' 할인</em>'}</div>`;
  }
  function detail(r) {
    const post=r.post, {sheet,body}=splitDetail(r);
    const showQuote=!r.report&&(sheet||r.price!=null||r.terms||r.quoted||r.expires);
    const dates=[r.quoted&&'안내 '+r.quoted,r.expires&&'유효기간 '+r.expires].filter(Boolean).join(' · ');
    const history=r.comments.map(c=>`<div class="rc-comment"><b>${e(c.author)} · ${e(local(c.created_at).replace('T',' '))}</b><div class="rc-note">${e(c.content)}</div></div>`).join('');
    return `<section class="rc-detail">
      <div class="rc-line"><b>${e(badge(r))}</b>${post?'<a href="#/p/'+post.id+'">원문 · 댓글 쓰기 ↗</a>':''}</div>
      <h3>${e(short(r))}</h3>
      ${post&&r.customer&&r.customer!==post.title?'<p class="rc-by">'+e(post.title)+'</p>':''}
      ${r.model?'<p>'+e(r.model)+'</p>':''}
      ${r.report?'':`<div class="rc-prio-pick" role="group" aria-label="중요도"><span>중요도</span>${[[1,'1순위'],[2,'2순위'],[0,'일반']].map(([n,t])=>`<button type="button" data-prio="${n}" data-key="${r.key}" aria-pressed="${prio(r)===n}">${t}</button>`).join('')}</div>`}
      ${showQuote?`<section class="rc-sheet">
        <div class="rc-line"><b>고객 견적서</b>${r.price!=null?'<strong><small>안내 </small>'+e(money(r.price))+'</strong>':''}</div>
        ${priceDrop(r,sheet)}\n        ${dates?'<p>'+e(dates)+'</p>':''}
        ${expired(r)?'<strong class="rc-alert">유효기간 경과 · 정책 재확인</strong>':''}
        ${r.terms?'<div class="rc-note">'+e(r.terms)+'</div>':''}
        ${sheet?'<div class="post-body">'+renderBody(sheet)+'</div>':''}
      </section>`:''}
      ${history||r.memo?'<h4>'+(r.report?'댓글':'상담 이력')+'</h4>':''}
      ${history}
      ${r.memo?'<div class="rc-note rc-record"><b>메모</b><br>'+e(r.memo)+'</div>':''}
      ${body?'<h4>'+(r.report?'보고서':showQuote?'기타 내용':'상담 내용')+'</h4>'+(r.report?'<div class="post-body">'+renderBody(body)+'</div>':'<div class="post-body rc-body-wrap">'+renderChatBody(body)+'</div>'):''}
      ${post?'<p class="rc-by">'+e(post.author)+' · '+e(local(post.created_at).replace('T',' '))+' 올림</p>':''}
      ${r.stage?'<p>상담 시작 '+e(r.started)+' · 최근 확인 '+e(r.touched)+'</p>':''}
      ${r.sold?'<p>개통일 '+e(r.sold)+'</p>':''}
      ${r.visit?'<p>방문 '+e(visitText(r.visit))+(r.visit.conflict?' · 날짜 확인 (게시글 '+e(r.visit.conflict)+')':'')+'</p>':''}
      ${contact(r)?'<p>재연락 '+e(contact(r))+'</p>':reviewable(r)&&r.callback?'<p>다시 볼 날 '+e(r.callback)+'</p>':''}
      ${r.links.map(i=>'<a class="rc-linked" href="#/issues?open='+encodeURIComponent(i.id)+'">'+e([i.task_type || '개통 전 일정',i.title,i.scheduled_at?local(i.scheduled_at).replace('T',' '):i.due_date,i.next_action].filter(Boolean).join(' · '))+' ›</a>').join('')}
      ${r.notion_id?link('https://www.notion.so/'+r.notion_id,'노션 고객 원본'):''}
      ${reminders(r).length?'<p class="rc-alert">'+e(reminders(r).join(' · '))+'</p>':''}
      <button type="button" class="rc-more" data-edit="${r.key}">${r.report?'분류 변경':parked(r)?'세부 수정 (기종·안내 금액·재연락) ›':'세부 수정 (방문·재연락·견적·노션) ›'}</button>
      ${r.report?'':actions(r)}
    </section>`;
  }
  const quick=r=>r.stage==='판매완료'?'완료':r.stage==='장기보류'?'조건대기':r.stage==='진행보류'?'보류':r.stage==='보류'?'상담중':'';
  function actions(r) {
    const draft=drafts.get(r.key)||'';
    const btn=(k,cls)=>`<button type="button" class="${cls}" data-quick="${k}" data-key="${r.key}" aria-pressed="${quick(r)===k}">${quick(r)===k?'✓ ':''}${k==='완료'?'개통완료':k}</button>`;
    return `<form class="rc-done rc-hold" data-done="${r.key}" autocomplete="off">
      ${reviewable(r)?`<div class="rc-again"><span>${e(elapsed(r))} · 다시 볼 날 ${nextLook(r)?e(date(nextLook(r)))+(r.callback||contact(r)?'':' (자동)'):'미지정'}</span>
      <button type="button" data-again="seen" data-key="${r.key}">확인했음</button>
      ${[['내일',1],['3일 뒤',3],['1주 뒤',7],['1달 뒤','m']].map(([t,n])=>`<button type="button" data-again="${n}" data-key="${r.key}" aria-pressed="${r.callback===after(n)}">${t}</button>`).join('')}</div>`:''}
      <input name="note" value="${e(draft)}" maxlength="200" aria-label="상담 메모" placeholder="메모 (선택) · 상태와 함께 저장">
      ${r.stage?'<button class="rc-note-save">메모 저장</button>':''}
      <small class="rc-unsaved" role="status" ${draft?'':'hidden'}>● 미저장 (화면 내 임시 보관) · ${r.stage?'메모 저장이나 ':''}아래 상태 버튼을 누르면 저장돼</small>
    </form>
      <div class="rc-quick">${btn('상담중','q-hold')}${btn('조건대기','q-check')}${btn('보류','q-park')}${btn('완료','q-done')}</div>`;
  }
  function after(n) {
    const d=new Date(today()+'T00:00:00Z');
    if(n==='m'){const num=d.getUTCDate();d.setUTCMonth(d.getUTCMonth()+2,0);d.setUTCDate(Math.min(num,d.getUTCDate()));} else d.setUTCDate(d.getUTCDate()+Number(n));
    return d.toISOString().slice(0,10);
  }
  function plainRecord(r, patch) {
    const now=today();
    if(r.id)return patch;
    const started=r.started||(r.post?day(r.post.created_at):now);
    return {...patch,post_id:r.post?.id||null,kind:'상담',notion_id:null,customer:(r.customer||(r.post?.title||'').trim()||'고객').slice(0,80),model:'',memo:patch.memo||'',terms:'',started:started>now?now:started};
  }
  async function save(r, patch, msg, undoable) {
    if(saving||!r||r.report)return;
    const submitted=drafts.get(r.key);
    saving=true;
    root.querySelectorAll('.rc-quick button,.rc-done button').forEach(b=>b.disabled=true);
    try {
      const rec=plainRecord(r,{...patch,revision:uuid(),editor:uid});
      const prev=r.id?{stage:r.stage,sold:r.sold??null,touched:r.touched,callback:r.callback??null,memo:r.memo??''}:null;
      let id=r.id;
      if(demo) {
        id=id||uuid();
        const {post,comments,key,report,type,text,links,visit,linkedContact,hasSheet,...old}=r;
        sample=sample.filter(x=>x.id!==id).concat({...old,...rec,id});
      } else {
        const call=r.id?db.from(table).update(rec).eq('id',r.id).eq('revision',r.revision):db.from(table).insert(rec);
        const reply=await call.select('id').single();
        if(reply.error)throw reply.error;
        id=reply.data.id;
      }
      if(drafts.get(r.key)===submitted)drafts.delete(r.key);
      selected=r.key;
      await refresh();
      const text=(demo?'체험 화면에만 반영했어요. ':'')+msg;
      if(undoable&&toastUndo) toastUndo(text,()=>undo(r.key,id,prev,rec.revision),8000); else toast(text);
    } catch(err) {
      toast(['23505','PGRST116'].includes(err.code)?'다른 변경이 있어. 새로고침 후 다시 눌러 줘.':'저장하지 못했어. 접근 권한을 확인해 줘.');
      render();
    } finally {saving=false;}
  }
  // 바로 전 상태로 되돌리기: 기록이 없던 글이면 새로 만든 기록을 지우고, 있던 기록이면 상태·날짜·메모를 되돌린다.
  async function undo(key, id, prev, revision) {
    const cur=rows.find(x=>x.key===key);
    if(!cur||cur.id!==id||cur.revision!==revision)throw new Error('이미 바뀐 기록이야. 새로고침 후 확인해 줘.');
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
  function withNote(r,note,state){
    if(!note)return r.memo||'';
    const value=[`[${state} ${date(today())}] ${note}`,r.memo||''].filter(Boolean).join('\n');
    if(value.length<=1000)return value;
    toast('메모가 1,000자를 넘어요. 기존 기록은 유지했어요. 댓글에 남겨 주세요.');
    return null;
  }
  function setQuick(r,k,note){
    if(!r)return;
    if(quick(r)===k)return saveNote(r,note);
    const stage=({'완료':'판매완료','상담중':'보류','조건대기':'장기보류','보류':'진행보류'})[k];
    const memo=withNote(r,note,label(stage));
    if(!stage||memo===null)return;
    save(r,{stage,memo,touched:today(),sold:k==='완료'?today():null,callback:r.callback||null},label(stage)+' 상태로 저장했어요.',true);
  }
  function setPrio(r,n){
    if(!r||r.report||prio(r)===n)return;
    save(r,{priority:n||null},n?n+'순위로 표시했어요.':'중요도 표시를 뺐어요.');
  }
  function saveNote(r,note){
    if(!r||!note)return;
    if(!r.stage)return toast('상태를 선택하면 메모도 함께 저장돼요.');
    const memo=withNote(r,note,label(r.stage));
    if(memo!==null)save(r,{memo,touched:today()},'메모를 저장했어요.');
  }
  function saveAgain(r,n,note){
    if(!r||!reviewable(r))return;
    const memo=withNote(r,note,label(r.stage));
    if(memo===null)return;
    const to=n==='seen'?(r.callback>today()?r.callback:null):after(n);
    const callback=r.stage==='재연락'&&!to?after(3):to;
    save(r,{callback,memo,touched:today()},callback?'다시 보기 '+date(callback)+'로 저장했어요.':'확인일을 갱신했어요.',true);
  }
  const options=(a,v)=>a.map(x=>`<option value="${x}" ${v===x?'selected':''}>${x==='상담중'?'상담중 (14일)':x==='보류'?'상담중 (3일)':label(x)}</option>`).join('');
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
        <details ${quote(r)||r.stage==='장기보류'?'open':''}><summary>견적 정보</summary>
          <div class="rc-grid">${field('안내 금액 (원)','price','number',r.price??'','min="0" max="999999999"')}${field('안내일','quoted','date',r.quoted||'','max="'+now+'"')}${field('유효기간 종료일','expires','date')}</div>
          <label>당시 정책 · 요금제 · 유지 조건<textarea name="terms" maxlength="1000" rows="2">${e(r.terms)}</textarea></label>
        </details>
        <small>상태 변경 시 최근 확인일을 오늘로 맞춰. 다시 볼 날짜는 재연락일로 지정해. 조건대기·보류는 날짜를 지정한 경우만, 처리 끝은 알림이 없어.</small>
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
      el.callback.disabled=report||st==='종료';
      if(st==='견적안내'||st==='장기보류')f.querySelector('details').open=true;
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
          saved={...rec,priority:r.priority,id:r.id||uuid()};
          sample=sample.filter(x=>x.id!==saved.id).concat(saved);
        } else {
          const call=r.id?db.from(table).update(rec).eq('id',r.id).eq('revision',r.revision):db.from(table).insert(rec);
          const reply=await call.select('id').single();
          if(reply.error)throw reply.error;
          saved=reply.data;
        }
        dlg.close();
        selected=r.post?'p'+r.post.id:'r'+saved.id;
        if(mode!=='조건대기'||rec.stage!=='장기보류')reset();
        mode=report?'보고서':rec.stage==='장기보류'?'조건대기':rec.stage==='진행보류'?'보류':rec.stage==='판매완료'?'개통완료':rec.stage==='종료'?'고객':'진행중';
        await refresh();
        root.querySelector('[aria-expanded=true].rc-card')?.scrollIntoView({block:'nearest'});
        toast(demo?'체험 화면에만 반영했어요.':'저장했어요.');
      } catch(err) {
        error(['23505','PGRST116'].includes(err.code)?'중복 또는 다른 변경이 있어. 새로고침 후 확인해 줘.':'저장하지 못했어. 날짜와 접근 권한을 확인해 줘.');
      } finally {saving=false;f.querySelectorAll('button').forEach(b=>b.disabled=false);}
    };
  }
  // 검색어와 임시 메모는 URL·저장소에 쓰지 않고 로그인 중인 화면에서만 보관한다.
  let back=null;
  function remember(ev) {
    const a=ev.target.closest('a[href^="#/p/"],a[href^="#/issues?open="]');
    if(!a || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey || ev.button!==0)return;
    const row=a.closest('.rc-pre-i') || $('[aria-expanded=true].rc-card');
    back={from:location.hash,to:a.hash,y:scrollY,top:row?.getBoundingClientRect().top,
      issue:row?.matches('.rc-pre-i')?a.hash:null,side:$('#rc-side').scrollTop,tabs:$('#rc-tabs').scrollLeft};
  }
  root.addEventListener('click',remember);
  async function show(sub) {
    const pos=back?.from===location.hash?back:null;
    back=null;
    if(!pos) {
      reset();selected='';$('#rc-details').open=false;
      sub=({'조율중':'상담중'})[sub]||sub;
      if(sub&&sub!=='전체'&&checks[sub])mode=sub;
    }
    render();
    await refresh();
    if(pos && location.hash===pos.from) {
      const row=pos.issue?[...root.querySelectorAll('.rc-pre-i')].find(a=>a.hash===pos.issue):$('[aria-expanded=true].rc-card');
      $('#rc-side').scrollTop=pos.side;
      $('#rc-tabs').scrollLeft=pos.tabs;
      window.scrollTo({top:row&&pos.top!=null?scrollY+row.getBoundingClientRect().top-pos.top:pos.y,behavior:'instant'});
    }
  }
  function reset() {
    mode='진행중';query='';stage='';showRest=false;
    $('#rc-conditions').reset();
    $('#rc-expired').checked=false;$('#rc-q').value='';$('#rc-stage').value='';
  }
  root.innerHTML=`
    <div class="tabline"><div id="rc-modes" role="group" aria-label="고객예약 보기"></div></div>
    <div id="rc-warn" role="alert" hidden></div>
    <div id="rc-visit" hidden></div>
    <div class="rc-tools"><input id="rc-q" type="search" aria-label="전체 고객 검색" placeholder="고객 · 번호 · 견적 · 일정 · 댓글 검색"><button type="button" id="rc-menu" class="dots-btn rc-menu-lab" aria-label="필터와 더보기" aria-controls="rc-details" aria-expanded="false"><span aria-hidden="true">더보기</span><i aria-hidden="true">⋯</i></button></div>
    <details id="rc-details"><summary hidden>더보기</summary>
    <div class="rc-pick"><div id="rc-review"></div><div id="rc-today" hidden></div></div>
    <form id="rc-conditions" hidden autocomplete="off">
      <input id="rc-model" type="search" placeholder="기종·상담 검색" aria-label="조건대기 기종 또는 상담 검색">
      <div class="rc-range"><input type="number" id="rc-low" min="0" step="0.0001" inputmode="decimal" aria-label="최소 안내 금액 만원" placeholder="최소"><span>~</span><input type="number" id="rc-high" min="0" step="0.0001" inputmode="decimal" aria-label="최대 안내 금액 만원" placeholder="최대"><span>만원</span></div>
      <div class="rc-line"><label><input id="rc-no-price" type="checkbox"> 금액 미입력 <b id="rc-no-price-n"></b>건</label><button type="button" id="rc-conditions-clear">조건 초기화</button></div>
      <small id="rc-condition-info" role="status"></small>
    </form>
      <div id="rc-tabs"></div>
      <select id="rc-stage" aria-label="상담 상태"><option value="">상태 전체</option>${options([...stages,'미분류'])}</select>
      <div id="rc-extra"></div>
      <div class="rc-line rc-analysis"><input aria-label="성과 기준월" type="month" value="${month}" id="rc-month"><div id="rc-rate"></div></div>
      <div class="rc-line rc-more-actions">${demo?'':link(ledger,'고객장부')}<button id="rc-new">+ 노션 연결</button><button id="rc-refresh">새로고침</button><button id="rc-classic">기존 목록</button></div>
    </details>
    <div class="rc-quote-tools"><label><input type="checkbox" id="rc-expired"> 유효기간 지난 진행 견적만 보기</label></div>
    <div class="rc-line rc-controls" hidden><b id="rc-count" aria-live="polite"></b><button id="rc-reset" hidden>진행중으로</button></div>
    <p id="rc-sort" class="rc-sort"></p>
    <div class="rc-work"><div class="rc-results"><div id="rc-list"></div><button type="button" id="rc-rest" hidden></button></div><aside id="rc-side"></aside></div><dialog aria-label="상담 정보 관리"></dialog>`;
  const measure=()=>root.style.setProperty('--rc-top',document.querySelector('.topbar').offsetHeight+'px');
  // 2027-01-01 뮤즈 #708-3: PC 옆 상세는 처음 화면에서 아래가 잘려 맨 아래 상태 버튼 4개가 스크롤해야 보였다.
  // 상세 칸 높이를 지금 보이는 화면 안으로 맞춰, 아래 고정된 상태 버튼이 늘 화면 안에 있게 한다.
  let fitting=0;
  const fitSide=()=>{fitting=0;const s=$('#rc-side');if(!s||!wide.matches||!root.offsetWidth)return;
    const bar=document.querySelector('.topbar')?.offsetHeight||0, top=Math.max(s.getBoundingClientRect().top,bar+68);
    root.style.setProperty('--rc-side-h',Math.max(320,Math.round(innerHeight-top-16))+'px');};
  const fitSoon=()=>{if(!fitting)fitting=requestAnimationFrame(fitSide);};
  addEventListener('scroll',fitSoon,{passive:true});
  addEventListener('resize',fitSoon);
  const observer=new ResizeObserver(measure); observer.observe(document.querySelector('.topbar'));
  measure();
  $('dialog').oncancel=ev=>{if(saving)ev.preventDefault();};
  $('#rc-q').oninput=ev=>{query=ev.target.value;render();if($('.rc-tools').getBoundingClientRect().top<=document.querySelector('.topbar').offsetHeight+1)$('#rc-details').scrollIntoView();};
  $('#rc-rest').onclick=()=>{showRest=!showRest;render();};
  $('#rc-conditions').oninput=render;
  $('#rc-conditions').onsubmit=ev=>ev.preventDefault();
  $('#rc-conditions-clear').onclick=()=>{$('#rc-conditions').reset();render();};
  $('#rc-expired').onchange=render;
  $('#rc-stage').onchange=ev=>{query=$('#rc-q').value='';stage=ev.target.value;mode='고객';$('#rc-details').open=false;render();};
  $('#rc-month').onchange=ev=>{month=ev.target.value||today().slice(0,7);ev.target.value=month;render();};
  $('#rc-reset').onclick=()=>{reset();render();};
  $('#rc-new').onclick=()=>edit();
  $('#rc-menu').onclick=()=>{$('#rc-details').open=!$('#rc-details').open;};
  $('#rc-details').ontoggle=()=>$('#rc-menu').setAttribute('aria-expanded',String($('#rc-details').open));
  $('#rc-refresh').onclick=refresh;
  root.addEventListener('click',ev=>{
    const b=ev.target.closest('button');
    if(!b)return;
    const d=b.dataset;
    if(d.mode){
      reset();$('#rc-details').open=false;
      mode=d.mode;
      if(mode==='오늘 추천'||mode==='재연락 기한')selected='';
      $('#rc-expired').checked=false;
      if(mode==='보고서')stage=$('#rc-stage').value='';
      render();
      const tab=$('#rc-tabs [aria-pressed=true]');
      if (tab) $('#rc-tabs').scrollLeft+=tab.getBoundingClientRect().left-$('#rc-tabs').getBoundingClientRect().left-10;
    }
    if(d.check) {
      const r=rows.find(r=>r.key===d.check);
      if(!r||saving||!picks.has(r.key))return;
      if(drafts.has(r.key))return toast('작성 중인 메모가 있어요. 상세에서 함께 저장해 주세요.');
      return saveAgain(r,'seen','');
    }
    if(d.edit)edit(rows.find(r=>r.key===d.edit));
    if(d.quick)setQuick(rows.find(r=>r.key===d.key),d.quick,b.closest('.rc-detail').querySelector('.rc-done').elements.note.value.trim());
    if(d.prio)setPrio(rows.find(r=>r.key===d.key),Number(d.prio));
    if(d.again)saveAgain(rows.find(r=>r.key===d.key),d.again,b.closest('form')?.elements.note.value.trim()||'');
    if(d.card){
      const changed = selected!==d.card;
      selected=selected===d.card&&!wide.matches?'':d.card;
      render();
      const price = $('.rc-prices');
      if (changed && price) {
        window.YesMotion?.roll(price.querySelector('b'),price.querySelector('s').textContent,true,true);
        window.YesMotion?.pop(price.querySelector('em'));
      }
      const active=$('[aria-expanded=true].rc-card');
      if(active&&!wide.matches) active.scrollIntoView({block:'start'});
      if(active) active.focus({preventScroll:true});
    }
  });
  root.addEventListener('input',ev=>{
    const f=ev.target.closest('.rc-done');
    if(f&&ev.target.name==='note'){
      const value=ev.target.value;
      if(value.trim())drafts.set(f.dataset.done,value);else drafts.delete(f.dataset.done);
      f.querySelector('.rc-unsaved').hidden=!value.trim();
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
  return {show,refresh,samples:()=>sample,
    home(){back=null;},
    navigate(hash){ if(back && hash!==back.to && hash!==back.from)back=null; },
    fromAgenda:()=>back?.to===location.hash && location.hash.startsWith('#/issues?open='),
    destroy(){
      request++;observer.disconnect();wide.removeEventListener('change',refreshDates);
      removeEventListener('scroll',fitSoon);removeEventListener('resize',fitSoon);if(fitting)cancelAnimationFrame(fitting);
      clearInterval(timer);document.removeEventListener('visibilitychange',refreshDates);
    }
  };
};
