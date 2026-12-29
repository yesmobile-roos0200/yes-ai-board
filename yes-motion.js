/* 화면에 확정된 숫자만 표시한다. 금액·일정·상담 기록은 저장하지 않는다. */
(() => {
  'use strict';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const active = new Set();
  reduced.addEventListener?.('change', () => {
    if (reduced.matches) for (const a of active) a.cancel();
  });
  function play(el, frames, duration = 350) {
    if (!el?.animate || reduced.matches || document.hidden || !el.getClientRects().length) return;
    const a = el.animate(frames, {duration, easing:'cubic-bezier(.2,.75,.25,1)'});
    active.add(a);
    a.oncancel = a.onfinish = () => active.delete(a);
  }
  // 같은 자리끼리 오른쪽부터 비교해 달라진 숫자만 굴린다. 마이너스·쉼표·단위는 고정한다.
  function roll(el, before, down = false, digits = false) {
    if (!el || before == null || reduced.matches || document.hidden) return;
    const now = el.textContent;
    if (before === now || !el.getClientRects().length) return;
    const pieces = digits ? Array.from(now) : [now];
    const frag = document.createDocumentFragment(), moving = [];
    pieces.forEach((part, i) => {
      const old = digits ? before[before.length - pieces.length + i] : before;
      if (part === old || (digits && !/\d/.test(part))) { frag.append(part); return; }
      const clip = document.createElement('span'), cell = document.createElement('span');
      clip.className = 'yn-clip';
      cell.className = 'yn-cell';
      if (down) cell.classList.add('yn-down');
      if (old && (!digits || /\d/.test(old))) cell.dataset.from = old;
      cell.textContent = part;
      clip.appendChild(cell);
      frag.appendChild(clip);
      moving.push(cell);
    });
    if (!moving.length) return;
    el.replaceChildren(frag);
    for (const cell of moving) play(cell, [{transform:down?'translateY(-100%)':'translateY(100%)'}, {transform:'translateY(0)'}], digits?410:315);
    setTimeout(() => {
      if (el.contains(moving[0]) && el.textContent === now) el.textContent = now;
    }, 450);
  }
  let previous;
  function follow(panel, month, open, done, pct) {
    if (!panel || !panel.getClientRects().length) return;
    const old = previous;
    previous = {month, open, done, pct};
    const fill = panel.querySelector('.im-fill');
    if (fill) fill.style.transform = 'scaleX(' + pct/100 + ')';
    if (old?.month !== month) return;
    roll(panel.querySelector('#iss-month-left'), String(old.open));
    roll(panel.querySelector('#iss-month-done'), String(old.done));
    if (old.pct !== pct && done + open && old.done + old.open) {
      play(fill, [{transform:'scaleX('+old.pct/100+')'}, {transform:'scaleX('+pct/100+')'}]);
      roll(panel.querySelector('#iss-month-percent'), old.pct+'%');
    }
  }
  function pop(el) {
    play(el, [{transform:'scale(.9)'},{transform:'scale(1.15)',offset:.55},{transform:'scale(1)'}]);
  }
  // 견적 본문에 원 단위로 명시한 금액 두 개만 사용한다. 일반 안내 금액은 기기값으로 추정하지 않는다.
  function prices(text) {
    const values = {list:[], final:[], financed:[]};
    for (const row of text.split(/\r?\n/)) {
      const line = row.replace(/[*_]/g,'').trim().replace(/^[-•·■|]\s*/, '').replace(/\|$/,'').trim();
      const key = line.match(/^(출고가(?:격)?|(?:최종\s*|실\s*)?구매가|단말기\s*판매가|기기\s*판매가|할부\s*원금)(?=\s|[:：|]|$)/);
      if (!key) continue;
      const amount = line.slice(key[0].length).trim().replace(/^[:：|]\s*/, '');
      const type = key[0].startsWith('출고') ? 'list' : key[0].startsWith('할부') ? 'financed' : 'final';
      const m = amount.match(/^(\d{1,3}(?:,\d{3})+|\d{1,9})\s*원(?:\s*\(\d{1,2}\s*개월\))?$/);
      if (!m) return null;
      const value=Number(m[1].replace(/,/g,''));
      if (!Number.isSafeInteger(value)) return null;
      values[type].push(value);
    }
    // 할부원금에는 선납금 등의 영향이 있을 수 있으므로 할인액으로 계산하지 않는다.
    if (values.list.length!==1 || values.final.length>1 || values.financed.length>1) return null;
    const list=values.list[0], final=values.final[0]??values.financed[0];
    if (final==null || list<=final) return null;
    return {list, final, financed:!values.final.length};
  }
  window.YesMotion = {play, roll, follow, pop, prices};
})();
