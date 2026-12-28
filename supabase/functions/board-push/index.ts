// board-push — 예스코어 웹 푸시 알림 (2026-12-28, #583 938 · 종훈 "푸시 1단계 ㄱㄱ")
// board-api와 따로 돈다. 비밀값(VAPID 개인키·호출 키)은 DB Vault에만 있고 코드·글에는 없다.
// VAPID 키는 처음 불릴 때 이 함수가 직접 만들어 Vault에 넣는다(사람 손을 안 거친다).
//
//  POST {mode:'flush'}  + x-push-key  : DB 트리거·아침 9시 cron이 부른다. 대기 줄(board_push_queue)에서
//                                       안 보낸 알림을 가져와 등록된 기기 전부에 보낸다. 밤 23~9시(KST)는 안 보낸다.
//  POST {mode:'test', endpoint}       + 로그인 토큰 : 설정 메뉴 '테스트 알림'. 그 기기 하나에만 보낸다.
//  GET                                 : 공개 키(VAPID public)만 돌려준다.
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const SUBJECT = 'https://yesmobile-roos0200.github.io/yes-ai-board/';
const ORIGIN = 'https://yesmobile-roos0200.github.io';

const cors = {
  'Access-Control-Allow-Origin': ORIGIN,
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const db = createClient(URL_, SERVICE, { auth: { persistSession: false } });

let VAPID_PUBLIC = '', VAPID_PRIVATE = '', KICK_KEY = '';
async function loadKeys() {
  if (VAPID_PUBLIC && VAPID_PRIVATE && KICK_KEY) return;
  const fresh = webpush.generateVAPIDKeys();
  const { data, error } = await db.rpc('board_push_keys', { p_pub: fresh.publicKey, p_priv: fresh.privateKey });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  VAPID_PUBLIC = row?.pub || '';
  VAPID_PRIVATE = row?.priv || '';
  KICK_KEY = row?.kick || '';
}

function kstNow() {
  const d = new Date(Date.now() + 9 * 3600 * 1000);
  return { hour: d.getUTCHours(), ymd: d.toISOString().slice(0, 10) };
}
const kstYmd = (iso: string) => new Date(Date.parse(iso) + 9 * 3600 * 1000).toISOString().slice(0, 10);
const quiet = () => { const h = kstNow().hour; return h >= 23 || h < 9; };

function safeEqual(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}

type Sub = { id: number; endpoint: string; p256dh: string; auth: string; fail_count: number };
type Msg = { title: string; body: string; url: string; tag: string };

/* 푸시 서버로 직접 보낸다 — web-push는 암호화·서명만 쓰고, 전송은 fetch로 한다 */
async function sendOne(sub: Sub, msg: Msg): Promise<number> {
  const req = webpush.generateRequestDetails(
    { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
    JSON.stringify(msg),
    { vapidDetails: { subject: SUBJECT, publicKey: VAPID_PUBLIC, privateKey: VAPID_PRIVATE }, TTL: 6 * 3600, urgency: 'high' },
  );
  const headers = { ...(req.headers as Record<string, string>) };
  delete headers['Content-Length'];
  const res = await fetch(req.endpoint, { method: req.method, headers, body: req.body });
  await res.body?.cancel();
  return res.status;
}

/* 보낸 결과 기록 — 404·410은 그 기기 구독이 사라진 거라 지운다 */
async function deliver(subs: Sub[], msg: Msg) {
  let ok = 0, gone = 0, fail = 0;
  for (const s of subs) {
    let status = 0;
    try { status = await sendOne(s, msg); } catch (_) { status = 0; }
    if (status >= 200 && status < 300) {
      ok++;
      await db.from('board_push_subs').update({ last_ok_at: new Date().toISOString(), fail_count: 0 }).eq('id', s.id);
    } else if (status === 404 || status === 410) {
      gone++;
      await db.from('board_push_subs').delete().eq('id', s.id);
    } else {
      fail++;
      await db.from('board_push_subs').update({ fail_count: (s.fail_count || 0) + 1, last_status: status }).eq('id', s.id);
    }
  }
  return { ok, gone, fail };
}

type Row = { id: number; topic: string; title: string; body: string; url: string; created_at: string };

function compose(rows: Row[]): Msg {
  if (rows.length === 1) {
    const r = rows[0];
    return { title: r.title, body: r.body, url: r.url, tag: 'yes-core-' + r.id };
  }
  const lines = rows.slice(0, 3).map((r) => `· ${r.title}: ${r.body}`);
  if (rows.length > 3) lines.push(`그 밖에 ${rows.length - 3}건`);
  return { title: `예스코어 알림 ${rows.length}건`, body: lines.join('\n'), url: '#/', tag: 'yes-core-batch-' + rows[rows.length - 1].id };
}

async function flush() {
  if (quiet()) return { held: true };
  const today = kstNow().ymd;
  // 하루 넘게 묵은 건 버린다. 오늘 방문 예약 알림은 날짜가 바뀌면 의미가 없어 같이 버린다.
  const { data: waiting, error } = await db.from('board_push_queue').select('id,topic,title,body,url,created_at')
    .is('sent_at', null).order('id').limit(50);
  if (error) throw error;
  const stale = (waiting || []).filter((r: Row) =>
    Date.now() - Date.parse(r.created_at) > 16 * 3600 * 1000 || (r.topic === 'visit' && kstYmd(r.created_at) !== today));
  if (stale.length) {
    await db.from('board_push_queue').update({ sent_at: new Date().toISOString(), result: 'expired' })
      .in('id', stale.map((r: Row) => r.id)).is('sent_at', null);
  }
  const fresh = (waiting || []).filter((r: Row) => !stale.includes(r)).map((r: Row) => r.id);
  if (!fresh.length) return { sent: 0 };
  // 같은 줄을 두 번 보내지 않게, 안 보낸 줄만 '보냄'으로 바꾸고 바뀐 줄만 가져간다
  const { data: claimed, error: e2 } = await db.from('board_push_queue')
    .update({ sent_at: new Date().toISOString(), result: 'sending' })
    .in('id', fresh).is('sent_at', null).select('id,topic,title,body,url,created_at');
  if (e2) throw e2;
  const rows = ((claimed || []) as Row[]).sort((a, b) => a.id - b.id);
  if (!rows.length) return { sent: 0 };
  const { data: subs } = await db.from('board_push_subs').select('id,endpoint,p256dh,auth,fail_count');
  const r = await deliver((subs || []) as Sub[], compose(rows));
  await db.from('board_push_queue').update({ result: `ok ${r.ok} · gone ${r.gone} · fail ${r.fail}` }).in('id', rows.map((x) => x.id));
  return { sent: rows.length, ...r };
}

async function test(req: Request, body: { endpoint?: string }) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'login' }, 401);
  const { data: u, error } = await db.auth.getUser(token);
  if (error || !u?.user) return json({ error: 'login' }, 401);
  if (!body.endpoint) return json({ error: 'endpoint' }, 400);
  const { data: subs } = await db.from('board_push_subs').select('id,endpoint,p256dh,auth,fail_count')
    .eq('user_id', u.user.id).eq('endpoint', body.endpoint);
  if (!subs?.length) return json({ error: 'not_subscribed' }, 404);
  const r = await deliver(subs as Sub[], {
    title: '예스코어 테스트 알림',
    body: '이 기기로 알림이 잘 와. 누르면 예스코어가 열려.',
    url: '#/', tag: 'yes-core-test',
  });
  return json(r);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    await loadKeys();
    if (req.method === 'GET') return json({ publicKey: VAPID_PUBLIC });
    if (req.method !== 'POST') return json({ error: 'method' }, 405);
    if (!VAPID_PUBLIC || !VAPID_PRIVATE) return json({ error: 'not_configured' }, 500);
    const body = await req.json().catch(() => ({}));
    if (body.mode === 'flush') {
      if (!safeEqual(req.headers.get('x-push-key') || '', KICK_KEY)) return json({ error: 'key' }, 401);
      return json(await flush());
    }
    if (body.mode === 'test') return await test(req, body);
    return json({ error: 'mode' }, 400);
  } catch (e) {
    console.error('board-push', e instanceof Error ? e.message : String(e));
    return json({ error: 'server' }, 500);
  }
});
