/* 예스코어 푸시 알림 1단계 (2026-12-28, #583 938 · 종훈 "푸시 진행")
   ☰ 메뉴의 '이 기기 알림 켜기' → 알림 허용 → 이 기기 구독을 board_push_subs에 저장.
   알림은 결정필요 글·담당 종훈 글·오늘 방문 예약 변경만, 밤 23~9시는 조용히(서버에서 처리).
   서비스워커(sw.js)는 알림만 받고 파일 저장은 안 한다. */
(() => {
  const FN = 'https://mveldownctofvhwcgnzz.supabase.co/functions/v1/board-push';
  const $ = (s) => document.querySelector(s);
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && window.isSecureContext;
  let busy = false;

  const btn = () => $('#menu-push');
  const testBtn = () => $('#menu-push-test');
  const note = () => $('#push-note');
  const dbc = () => (typeof window.YES_CORE_DB === 'function' ? window.YES_CORE_DB() : null);

  function say(text) {
    const el = note();
    if (!el) return;
    el.textContent = text || '';
    el.hidden = !text;
  }
  function b64ToBytes(b64) {
    const pad = '='.repeat((4 - (b64.length % 4)) % 4);
    const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(raw, (c) => c.charCodeAt(0));
  }
  function device() {
    const ua = navigator.userAgent || '';
    const kind = /Android/i.test(ua) ? '안드로이드' : /iPhone|iPad/i.test(ua) ? '아이폰' : /Windows/i.test(ua) ? '윈도우 PC' : /Mac/i.test(ua) ? '맥' : '기타';
    const app = window.matchMedia('(display-mode: standalone)').matches ? ' 앱' : ' 브라우저';
    return kind + app;
  }
  async function currentSub() {
    const reg = await navigator.serviceWorker.getRegistration();
    return reg ? reg.pushManager.getSubscription() : null;
  }

  async function paint() {
    const sec = $('#push-sec'), b = btn(), t = testBtn();
    if (!sec || !b || !t) return;
    const db = dbc();
    if (!supported || !db) { sec.hidden = true; return; }
    sec.hidden = false;
    const sub = await currentSub().catch(() => null);
    const blocked = !sub && Notification.permission === 'denied';
    const state = $('#push-state');
    state.textContent = sub ? '켜짐' : blocked ? '막힘' : '꺼짐';
    state.dataset.on = sub ? '1' : blocked ? 'x' : '0';
    $('#menu-push-text').textContent = sub ? '알림 끄기' : '알림 켜기';
    b.setAttribute('aria-pressed', sub ? 'true' : 'false');
    t.hidden = !sub;
    $('#push-off-hint').hidden = !!sub;
    if (blocked) say('알림이 막혀 있어. 크롬 주소창 왼쪽 아이콘 › 권한 › 알림을 허용으로 바꿔 줘.');
  }

  /* 메뉴 안 알림 칸 모양 — style.css를 건드리지 않게 여기서 넣는다 */
  function addStyle() {
    if (document.getElementById('push-style')) return;
    const st = document.createElement('style');
    st.id = 'push-style';
    st.textContent = [
      '.push-sec{border:1px solid var(--line,#e4e8ed);border-radius:12px;padding:10px 10px 2px;margin:0 0 8px;background:#f8fafc}',
      '.push-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 0 4px}',
      '.push-head .menu-label{margin:0}',
      '.push-state{font-size:11.5px;font-weight:800;line-height:1;padding:5px 9px;border-radius:999px;background:#eef0f3;color:#5b6472}',
      '.push-state[data-on="1"]{background:#e8f6ee;color:#15803d}',
      '.push-state[data-on="x"]{background:#fdeceb;color:#c2410c}',
      '.push-sec .push-what{margin:0 0 8px}',
      '.push-sec .push-off-hint{margin:-3px 0 8px}',
      '.push-sec .menu-nav-btn{background:#ffffff}'
    ].join('');
    document.head.appendChild(st);
  }

  async function turnOn() {
    const db = dbc();
    if (!db) return;
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { say('알림 허용이 안 돼서 켜지 못했어.'); return; }
    const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const r = await fetch(FN);
      const { publicKey } = await r.json();
      if (!publicKey) throw new Error('no key');
      const opts = { userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) };
      try {
        sub = await reg.pushManager.subscribe(opts);
      } catch (e) {
        // 서비스워커가 막 켜진 직후엔 한 번 실패하는 폰이 있어서 1초 뒤 한 번만 다시 해 본다
        console.warn('push subscribe retry', e);
        await new Promise((r) => setTimeout(r, 1000));
        const ready = await navigator.serviceWorker.ready;
        sub = await ready.pushManager.subscribe(opts);
      }
    }
    const j = sub.toJSON();
    const { error } = await db.from('board_push_subs')
      .upsert({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, device: device() }, { onConflict: 'endpoint' });
    if (error) { await sub.unsubscribe().catch(() => {}); throw error; }
    say('켜졌어. 테스트 알림으로 확인해 봐.');
  }

  async function turnOff() {
    const db = dbc();
    const sub = await currentSub();
    if (sub) {
      if (db) await db.from('board_push_subs').delete().eq('endpoint', sub.endpoint);
      await sub.unsubscribe().catch(() => {});
    }
    say('이 기기 알림을 껐어.');
  }

  async function sendTest() {
    const db = dbc();
    const sub = await currentSub();
    if (!db || !sub) { say('먼저 알림을 켜 줘.'); return; }
    const { data } = await db.auth.getSession();
    const token = data && data.session && data.session.access_token;
    if (!token) { say('로그인이 풀렸어. 다시 로그인해 줘.'); return; }
    const r = await fetch(FN, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ mode: 'test', endpoint: sub.endpoint })
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.ok > 0) say('테스트 알림 보냈어. 몇 초 안에 알림바에 떠야 해.');
    else if (j.error === 'not_subscribed' || j.gone > 0) { say('이 기기 등록이 풀렸어. 알림을 다시 켜 줘.'); await sub.unsubscribe().catch(() => {}); }
    else say('테스트 알림을 못 보냈어. 잠시 뒤 다시 눌러 줘.');
  }

  async function run(fn) {
    if (busy) return;
    busy = true;
    const b = btn(), t = testBtn();
    if (b) b.disabled = true;
    if (t) t.disabled = true;
    try { await fn(); } catch (e) {
      console.warn('push', e);
      // 원인을 알 수 있게 오류 이름과 짧은 내용을 같이 보여 준다
      const why = [e && e.name, e && e.message].filter(Boolean).join(': ').slice(0, 120);
      say('알림 설정 중 문제가 생겼어' + (why ? ' (' + why + ')' : '') + '. 이 문구를 캡처해서 알려 줘.');
    }
    finally {
      busy = false;
      if (b) b.disabled = false;
      if (t) t.disabled = false;
      paint();
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (!btn()) return;
    addStyle();
    btn().addEventListener('click', async () => run(async () => ((await currentSub()) ? turnOff() : turnOn())));
    testBtn().addEventListener('click', () => run(sendTest));
    // 메뉴를 열 때마다 지금 상태로 다시 그린다 (로그인 직후에도 맞게)
    const menuBtn = $('#btn-menu');
    if (menuBtn) menuBtn.addEventListener('click', () => { say(''); paint(); });
    if (supported) {
      // 이미 켠 기기는 서비스워커 새 버전을 받아 둔다
      navigator.serviceWorker.getRegistration().then((reg) => {
        if (reg) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
      }).catch(() => {});
      // 알림을 눌렀을 때 열려 있던 창이면 그 글로 이동
      navigator.serviceWorker.addEventListener('message', (ev) => {
        const d = ev.data || {};
        if (d.type === 'yes-core-open' && typeof d.hash === 'string' && d.hash.startsWith('#')) location.hash = d.hash;
      });
    }
    paint();
  });
})();
