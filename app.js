/* 예스코어 공용 게시판 — app.js
   Supabase(이메일 로그인 + RLS) 기반 정적 게시판. 빌드 없음. */
(() => {
  'use strict';

  const SUPABASE_URL = 'https://mveldownctofvhwcgnzz.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_FLXtDN6cTA-blmsQU78B-Q_YbEYapeO';

  /* 2026-11-27 종훈 님 요청: 누적성 자료(일일 마감·월간 결산·매입 일련번호·시세표)를 모으는
     `결산` 말머리를 두고 상단 `📚 결산·자료실` 탭(#/archive)을 따로 뒀다. */
  /* 2026-11-29 종훈 님 요청: 매장용 구매·택배·사입 전용 `사입` 말머리 추가. */
  /* 2026-12-06 종훈 님 지시: 말머리를 한 단어로 통일(`개발·앱`→`개발`, `세무·정산`→`세무`,
     `결산·자료`→`결산`, `사입·택배`→`사입`)하고 `정책`(팔기 좋은 모델 일일 서머리)·`견적서`(고객에게 보낸 견적서 정리)를 추가 — 9종.
     2026-12-06 종훈 님 지시: 각종 데이터 통계·분석 보고서용 `리포트`를 10번째 말머리로 추가. */
  /* 2026-12-07 종훈 님 확정: 말머리 `결산` → `일일보고`로 이름 변경.
     이 말머리에 아침 브리핑·저녁 마감·시세·뉴스까지 하루치 보고가 다 들어가서 `일일보고`가 맞다.
     옛 이름(`결산`·`결산·자료`)으로 저장된 글과 `#/c/결산`·`#/write?category=결산` 링크도 그대로 읽히게
     CATEGORY_RENAMES에 남겨 두고, 목록 조회도 옛 이름 글을 함께 찾는다(CATEGORY_ALIASES). */
  /* 2026-12-07 종훈 님 확정: 그리드 `사입` 칸 → `뉴스`. `사입` 말머리는 기존 글·스크립트·다른 AI 호출 호환을 위해
     목록에 그대로 두고(옛 글 수정·`#/c/사입`도 그대로 동작), 사입 글은 `일일보고` 화면에도 함께 모아 보여 준다. */
  /* 2026-12-08 종훈 님 1안 확정: 블로그 3곳(xnara·꽃송이·예스통신)을 다루는 `블로그` 말머리 추가(12종).
     그리드에서는 `정책` 타일 자리로 올리고(`정책`은 최근 글이 1건뿐이라 탭 옆 말머리 선택으로 내림),
     `#/c/블로그` 화면에 소제목 탭(전체 / xnara / 꽃송이 / 예스통신 / 규칙)을 둔다. */
  /* 2027-01-01 뮤즈 #705, 종훈 'SNS로 바꿔': 말머리 `블로그` → `SNS`(블로그+페이스북+당근).
     화면 이름만 SNS — DB·board-api 저장값은 `블로그` 그대로 둔다(다른 AI·API 호환, 기존 글 56건 무수정).
     옛 이름은 CATEGORY_RENAMES로 SNS로 읽고, 저장할 때만 CATEGORY_DB_NAMES로 `블로그`로 되돌린다. */
  const CATEGORIES = ['업무', '고객예약', '개발', '세무', '개인', '일일보고', '뉴스', '사입', '정책', '견적서', '리포트', 'SNS'];
  /* 옛 말머리로 저장된 글(마이그레이션 전·다른 AI가 옛 이름으로 쓴 글)도 새 말머리로 읽어 준다. */
  const CATEGORY_RENAMES = { '개발·앱': '개발', '세무·정산': '세무', '결산·자료': '일일보고', '결산': '일일보고', '사입·택배': '사입', '블로그': 'SNS' };
  /* 화면 말머리 → DB 저장값 (지금은 SNS → 블로그 하나) */
  const CATEGORY_DB_NAMES = { 'SNS': '블로그' };
  const dbCategory = (c) => CATEGORY_DB_NAMES[c] || c;
  const canonicalCategory = (c) => CATEGORY_RENAMES[c] || c;
  /* 지금 이름 → 옛 이름 목록. DB에 옛 말머리 글이 남아 있는 동안 목록·검색에서 함께 보여 준다. */
  const CATEGORY_ALIASES = {};
  Object.keys(CATEGORY_RENAMES).forEach((old) => {
    const now = CATEGORY_RENAMES[old];
    (CATEGORY_ALIASES[now] = CATEGORY_ALIASES[now] || []).push(old);
  });
  /* 2026-11-27 종훈 님 확정: 피클 3명 이름 변경 — 이지실버→종훈비서 · 예스통신→예스매장 · 예스총괄→예스물류.
     새 드롭다운 선택지는 새 이름만 두고, 옛 이름은 AUTHOR_CLASS(색)와 AUTHOR_RENAMES(저장값 이전)에서만 받는다. */
  /* 2026-12-03 종훈 님 지시: ChatGPT 안의 예스독을 별도 작성자로 추가(9종). 배지 색은 badge-yesdog. */
  /* 2026-12-06 종훈 님 지시: 분석·보고 담당 피클 예스분석 추가(10종). 배지 색은 badge-bunseog(청록). */
  /* 2026-12-19 뮤즈 추가(12종, board-api v35·v36). 배지 색은 badge-muse(장미빛 자주). */
  const AUTHORS = ['종훈비서', '예스매장', '예스물류', '예스분석', 'ChatGPT', 'GPT송희닷', '예스독', 'Claude', '제미나이', 'Vooy', '뮤즈', '종훈'];
  const AUTHOR_RENAMES = { '이지실버': '종훈비서', '예스통신': '예스매장', '예스총괄': '예스물류' };
  const canonicalAuthor = (name) => AUTHOR_RENAMES[name] || name;
  const isKnownAuthor = (name) => AUTHORS.includes(name) || !!AUTHOR_RENAMES[name];
  /* 2026-11-28 종훈 님 요청: ☰ 메뉴에서 정한 '기본 작성자'. 정해 두면 글·댓글 쓸 때 항상 그 이름이 먼저 선택된다.
     정하지 않으면 예전처럼 마지막에 쓴 이름(localStorage yes_ai_board_author)을 쓴다. */
  const DEFAULT_AUTHOR_KEY = 'yes_ai_board_default_author';
  function defaultAuthor() {
    const a = canonicalAuthor(localStorage.getItem(DEFAULT_AUTHOR_KEY));
    return AUTHORS.includes(a) ? a : '';
  }
  function preferredAuthor() {
    const d = defaultAuthor();
    if (d) return d;
    const saved = canonicalAuthor(localStorage.getItem('yes_ai_board_author'));
    return AUTHORS.includes(saved) ? saved : '';
  }
  /* 받침 유무에 맞는 조사 — '예스매장으로' / '종훈비서로' */
  function josaRo(word) {
    const s = String(word || '');
    const c = s.charCodeAt(s.length - 1);
    if (!(c >= 0xac00 && c <= 0xd7a3)) return '로';
    return (c - 0xac00) % 28 === 0 ? '로' : '으로';
  }
  const PAGE_SIZE = 15;
  const ALL = '전체';

  /* 2026-11-28 — 체험용 데모 링크(?demo=1).
     실제 Supabase에는 요청을 한 건도 보내지 않고, demo.js의 메모리 샘플 데이터로만 돌아간다.
     새로고침하면 처음 샘플로 돌아온다. #/demo 로 들어와도 ?demo=1로 넘겨 준다. */
  const DEMO = (() => {
    try { return new URLSearchParams(location.search).get('demo') === '1'; } catch (e) { return false; }
  })();

  /* 대시보드(#/) 설정 — DB 변경 없이 제목 태그·`완료:` 댓글만으로 계산한다.
     2026-11-27 Claude 보완: 개발 칸 앱별 최신 배포, ③과 중복 제외, 빈 칸 한 줄 접기, 모바일 영역 칸 가로 넘김.
     2026-11-27 Claude 2단계: 상태·중요도·담당·기한 칸(DB) 연결. 칸이 비어 있으면 1단계 규칙 그대로. */
  const TODO_TAGS = ['[결정필요]', '[긴급]', '[오류]', '[일정]'];
  /* ① 주요 · 최신 글 (2026-11-29 개편) — 결정필요·담당 종훈 미완료 글을 상단에, 나머지는 최근 미완료·활성 글로 최대 5개. */
  const RULE_POST_ID = 6;                       // 게시판 이용 규칙 글
  const RULE_TAGS = ['[확정 규칙]', '[공지]'];
  const AREA_DEFS = [
    { key: '고객예약', label: '고객·예약', cls: 'area-reserve' },
    { key: '사입', label: '사입', cls: 'area-ship' },
    { key: '개발', label: '개발', cls: 'area-dev', compact: true },
    { key: '업무', label: '매장·업무', cls: 'area-work' },
    { key: '정책', label: '정책', cls: 'area-policy' },
    { key: '견적서', label: '견적서', cls: 'area-quote' },
    { key: '세무', label: '세무', cls: 'area-tax' },
    { key: '일일보고', label: '일일보고', cls: 'area-archive' },
    { key: '리포트', label: '리포트', cls: 'area-report' }
  ];
  const AREA_EXTRA_LINK = {
    '고객예약': { href: 'https://app.notion.com/p/4182ce9e3d8f816fbc3dd82e7898aefb', label: '고객관리 원본' }
  };
  /* 2단계(2026-11-27): 상태·중요도·담당·기한 칸. 모두 비워도 되고, 비어 있으면 1단계 규칙(제목 태그 + 완료: 댓글)으로 판정 */
  /* 2026-11-29 종훈 님 승인: 운영 규칙(#6 규칙 13)과 상태값을 맞춰 `검수대기`를 정식 추가. `보류`는 그대로 둔다. */
  const STATUSES = ['진행', '검수대기', '결정필요', '보류', '완료'];
  const STATUS_CLASS = { '진행': 'st-doing', '검수대기': 'st-review', '결정필요': 'st-decide', '보류': 'st-hold', '완료': 'st-done' };
  /* #/list 빠른 필터 — 상태 4종 + 담당(종훈). 값은 DB 컬럼 값과 그대로 맞춘다. */
  const LIST_FILTERS = [
    { key: 'all', label: '전체' },
    { key: '결정필요', label: '결정필요' },
    { key: '진행', label: '진행' },
    { key: '검수대기', label: '검수대기' },
    { key: '완료', label: '완료' },
    { key: 'owner:종훈', label: '종훈 담당' }
  ];
  const PRIORITY_LABEL = { 1: '중요도 1', 2: '중요도 2', 3: '중요도 3' };
  const DUE_SOON_DAYS = 7;

  /* 2026-11-28: 러버블 yescom-game-hq /missions·/history 의 2순위 장기 일정(issues) 통합.
     테이블은 같은 Supabase 프로젝트의 `issues`를 그대로 쓰고, 컬럼·값은 실측 그대로 맞춘다.
     · 분류: 고객예약·금전·법무·매장·세금·행정·재고·물류·기타 · 상태: 대기·진행중·확인필요·완료(진행 목록에서 빠짐) · 중요도: 높음·보통·낮음 */
  /* 2026-12-05 예스물류 요청: `물류` 분류 추가(택배 약속일·세일/쿠폰 마감 등).
     Supabase `issues_category_check` CHECK 제약도 같은 8종으로 맞춰 두었다(DB에 없으면 insert가 막힌다). */
  const ISSUE_CATEGORIES = ['고객예약', '금전', '법무', '매장', '세금·행정', '재고', '물류', '기타'];
  const ISSUE_STATUSES = ['대기', '진행중', '확인필요', '완료'];
  const ISSUE_PRIORITIES = ['높음', '보통', '낮음'];
  const ISSUE_DONE = '완료';
  /* 2026-12-10 종훈 님 승인(#214 통합안): 고객예약 중요도는 두 단계 — 필수(누락 금지)/참고 */
  const ISSUE_IMPORTANCES = ['필수', '참고'];
  /* 할 일 종류 — 빠른 입력·노션 이관이 같은 낱말을 쓰게 한 곳에서 정한다. */
  const ISSUE_TASK_TYPES = ['비용지원', '보험 해지', '부가서비스 해지', '요금수납', '명의변경', '요금제 변경', '부가서비스 삭제', '정지', '선약 종료', '할인 등록', '기기', '개통', '수리', '방문 예약', '기타'];
  const ISSUE_TASK_RULES = [
    { type: '비용지원', re: /비용\s*지원|지원금\s*지급/ },
    { type: '방문 예약', re: /^(?!.*(?:취소|보류|연기|미방문|택배|비대면)).*(내방|방문)/ },
    { type: '요금제 변경', re: /요금제|플랜|mno|요금\s*변경/ },
    { type: '부가서비스 삭제', re: /스마트콜픽|부가|보험|필수팩|부가서비스|콜픽|링투유|벨소리|컬러링/ },
    { type: '선약 종료', re: /선약|약정|선택약정/ },
    { type: '할인 등록', re: /할인|복지|노령|청년|장배|국가유공|기초/ },
    { type: '정지', re: /정지|일시정지|해지\s*보류/ },
    { type: '기기', re: /기기|단말|교체|수령|보상|중고/ },
    { type: '개통', re: /개통|신규가입|번호이동|mnp/ },
    { type: '수리', re: /수리|셋팅|설정|데이터\s*이전/ }
  ];
  /* 통신사 이름은 고객이 아니라 할 일 쪽에 붙는다 — "임두현 LGU+ 요금제" → 고객 임두현 */
  const ISSUE_CARRIER_RE = /^(skt?\.?|kt\.?|lgu\+?|lg|u\+|유플러스|알뜰|엠모바일|ktm|sk\s*텔레콤)$/i;
  const ISSUE_CAT_CLASS = {
    '고객예약': 'ic-reserve',
    '금전': 'ic-money',
    '법무': 'ic-legal',
    '매장': 'ic-store',
    '세금·행정': 'ic-tax',
    '재고': 'ic-stock',
    '물류': 'ic-logi',
    '기타': 'ic-etc'
  };

  /* 결산·자료실(#/archive) — 2026-11-27 추가.
     DB 변경 없이 `일일보고`(옛 `결산`)·`세무` 말머리와 제목 낱말로만 누적 자료를 골라낸다.
     소분류는 상단 필터(전체 / 결산·세무 / 매입·일련번호 / 시세·기준)와 짝을 이룬다. */
  const ARCH_KINDS = [
    { key: 'tax', label: '결산·세무', short: '결산', re: /결산|마감|세무|정산|신고|장부/ },
    { key: 'buy', label: '매입·일련번호', short: '매입', re: /매입|일련번호|IMEI|시리얼/i },
    { key: 'market', label: '시세·기준', short: '시세', re: /시세|고정\s*기준|공통\s*기준|기준표|확정\s*규칙/ }
  ];
  /* ⚠ 기준 낱말이 두 곳: 이 ARCHIVE_TITLE_RE(화면에서 최종 판정)와 바로 아래 ARCHIVE_SERVER_TITLE(서버에서 1차로 골라 받기).
     낱말을 더하거나 빼면 두 줄을 같이 고친다. 서버 쪽은 넉넉하게(같거나 더 많이) 걸러야 자료가 빠지지 않는다. */
  const ARCHIVE_TITLE_RE = /매입|일련번호|IMEI|시리얼|시세|결산|자료|고정\s*기준|공통\s*기준|기준표|확정\s*규칙/i;
  /* 2026-12-19 종훈 1안(뮤즈 #369 ②): 자료실은 전체 글 최근 1000건을 받아 화면에서 고르던 것을
     서버가 자료 글만 골라 주게 바꿨다 → 글이 1000건을 넘어도 오래된 자료가 빠지지 않는다.
     · 말머리: 일일보고·세무와 그 옛 이름(CATEGORY_ALIASES) — isArchivePost의 말머리 조건과 같다
     · 제목: 위 ARCHIVE_TITLE_RE와 같은 낱말(Postgres ~* 정규식, \s 대신 [[:space:]]) — ⚠ 위 줄과 함께 고칠 것
     공지·배포 글 빼기(ARCHIVE_SKIP_RE)는 화면에서 그대로 한다. */
  const ARCHIVE_SERVER_TITLE = '매입|일련번호|IMEI|시리얼|시세|결산|자료|고정[[:space:]]*기준|공통[[:space:]]*기준|기준표|확정[[:space:]]*규칙';
  const ARCHIVE_SERVER_CATS = ['일일보고', '세무'];
  /* 공지·업데이트 글은 제목에 결산 낱말이 있어도 자료로 모으지 않는다(안내문이 자료실을 채우는 것 방지) */
  const ARCHIVE_SKIP_RE = /^\s*\[(업데이트|공지|배포|배포\s*공유)\]/;

  /* ---------- 2026-12-07 종훈 님 지시: 그리드 메뉴별 소제목(서브카테고리) 탭 ----------
     그리드 5×2 아이콘은 그대로 두고, `#/c/{말머리}` 화면의 아이콘 그리드 바로 아래에
     그 말머리의 소제목 탭 줄을 놓는다. 회선·일정·월간과 같은 상단 기본틀이다.
     새 주제는 아래 목록에 `{ label, re }` 한 줄만 더하면 탭·필터·글쓰기 칩·자동 분류가 한꺼번에 붙는다.
     · re — 제목 낱말로 찾는다. 제목으로 분류가 안 되는 글은 `[소제목]`표로 확정한다.
       (본문까지 보면 긴 리포트마다 거의 모든 탭에 걸려 `기타`가 비고 탭이 흐려진다.)
     · `기타` — 어느 소제목에도 안 걸린 글. 탭 목록에 자동으로 붙는다.
     · 글 제목에 `[소제목]`을 붙이면 그 소제목으로 확정된다(예: `[리포트] [정산] …`).
       board-api 스키마를 바꾸지 않으므로 다른 AI도 제목만 그렇게 쓰면 바로 분류된다. */
  const SUB_TABS = {
    '리포트': [
      { label: '세금', re: /세금|계산서|부가세|종소세|홈택스|전자세금|VAT/i },
      { label: '정산', re: /정산|입금|역정산|매입|대리점|상계|기기대|통장|계좌/ },
      { label: '중고', re: /중고|시세|검수|모델|재고|회전|판매/ },
      { label: '통신', re: /통신|뉴스|지원금|정책|공시|요금제|개통/ }
    ],
    /* 2026-12-07 종훈 님 확정: 그리드에서 `사입` 자리를 `뉴스`로 바꿨다. 뉴스 화면은 새 말머리 `뉴스` 글과
       기존 `뉴스·시세` 글(지금은 `일일보고` 말머리로 올라와 있다 — #130·#129 등)을 함께 모은다. */
    '뉴스': [
      { label: '통신뉴스', re: /뉴스|통신|SKT|KT|LGU|요금제|공시|지원금|정책|출시|신제품|단말/i },
      { label: '시세', re: /시세|시세표|자급제|중고|매입가|가격/i },
      { label: '모비고', re: /모비고|종사자/ }
    ],
    '사입': [
      { label: '알리', re: /알리|AliExpress/i },
      { label: '쿠팡', re: /쿠팡|로켓/ },
      { label: '물류', re: /물류|택배|배송|송장|도착|공구|묶음|쿠폰/ }
    ],
    '업무': [
      { label: '매장', re: /매장|고객|운영|인사|전달|블로그|일정/ },
      { label: '공지', re: /공지|규칙|확정|운영 기준|양식|전체공지/ },
      { label: '시스템', re: /게시판|API|시스템|앱|AI|자동|알림|연동|DB|배포|설정/i }
    ],
    '정책': [
      { label: '통신사', re: /통신사|SKT|KT|LGU|요금제|공시|지원금|번호이동|MNP/i },
      { label: '매장운영', re: /매장|진열|재고|판매|가격|마진|행사|프로모션/ }
    ],
    /* 일일보고 29건 중 27건이 매장 브리핑·결산이라 `매장 | 물류` 둘로는 한 칸에 몰린다.
       실제로 쌓이는 모양(결산·브리핑·사입)으로 나눴다.
       2026-12-07 종훈 님 확정: 그리드의 `사입` 칸을 `뉴스`로 바꾸면서 사입 글은 이 화면으로 합쳤다.
       `cat: '사입'` — 말머리 자체가 사입인 글은 제목과 상관없이 `사입` 탭으로 확정한다. */
    '일일보고': [
      { label: '결산', re: /결산|마감|판매|매출|마진|재고/ },
      { label: '브리핑', re: /브리핑/ },
      { label: '사입', cat: '사입', re: /사입|알리|쿠팡|물류|택배|송장|배송|도착|공구|묶음|쿠폰/ }
    ],
    '고객예약': [
      { label: '개통·상담', re: /개통|상담|가입|번호이동|MNP|신규|해지|자급제|예약|내방|방문/i },
      /* 2026-12-18 종훈 님 확정: `견적서` 말머리 글을 `고객예약` 화면에 합친다 —
         견적서 글은 제목과 상관없이 `견적서` 탭, 제목에 견적이 든 다른 글도 `견적서` 탭. */
      { label: '견적서', cat: '견적서', re: /견적서?/ },
      { label: 'A/S·수리', re: /A\/S|수리|교환|반품|입고|액정|배터리|보험|삭제/ }
    ],
    /* 2026-12-08 종훈 님 1안 확정: 블로그 3곳을 다루는 독립 화면의 소제목.
       블로그 이름이 제목에 있으면 그 탭으로 가고, 규칙·가이드 글은 `solo`라 `규칙` 한 곳에만 모인다
       (규칙 글은 제목에 블로그 이름이 함께 있어도 세 탭에 겹쳐 뜨지 않게). */
    /* 2027-01-01 #705: `SNS` 화면 — 블로그 3곳 탭은 그대로 두고(블로그별 고정 목록·칩 유지) 페이스북·당근 탭을 붙인다.
       제목 앞 `[페이스북]`·`[당근]` 표가 있으면 그 탭으로 확정(예스통신 탭에 겹치지 않음). 당근은 채소 글감과 안 섞이게 표나 `당근마켓`만. */
    'SNS': [
      { label: 'xnara', re: /xnara|x\s*나라|엑스나라/i },
      { label: '꽃송이', re: /꽃송이/ },
      { label: '예스통신', re: /예스통신|yesmobile|매장\s*블로그/i },
      { label: '페이스북', re: /페이스북|facebook|페북/i },
      { label: '당근', re: /당근\s*마켓/ },
      { label: '규칙', re: /규칙|가이드|운영\s*기준|공통\s*규칙|체크리스트|템플릿/, solo: true }
    ]
  };
  const SUB_ETC = '기타';
  function subTabDefs(cat) { return SUB_TABS[canonicalCategory(cat)] || null; }
  /* 화면 하나에 두 말머리를 합쳐 보여 주는 자리 (2026-12-07 종훈 님 확정).
     · `뉴스` — 새 말머리 뉴스 글 + 옛 뉴스·시세 글(제목에 뉴스·시세·모비고·큐레이션). 지금 뉴스·시세 글은
       `일일보고` 말머리로 올라와 있어(#130 · #129 등) 새 말머리만 보면 화면이 비어 버린다.
     · `일일보고` — 일일보고 글 + `사입` 말머리 글 전부. 그리드에서 사입 칸이 빠져도 사입 글은 여기서 본다. */
  const CATEGORY_VIEW_MERGE = {
    '뉴스': { cats: ['뉴스'], titleRe: /뉴스|시세|모비고|큐레이션/ },
    '일일보고': { cats: ['일일보고', '사입'], titleRe: null },
    /* 2026-12-18 종훈 님 확정: `고객예약` 화면 = 고객예약 글 + `견적서` 말머리 글 전부.
       소제목 탭 `전체 | 개통·상담 | 견적서 | A/S·수리 | 기타`로 나눠 본다. */
    '고객예약': { cats: ['고객예약', '견적서'], titleRe: null },
    /* 2026-12-08: `블로그` 화면은 새 말머리 블로그 글 + 제목에 `블로그`가 든 기존 글(지금 `업무` 말머리로
       올라와 있는 #184·#23 등)을 함께 모은다 — 말머리 이전 전에도 화면이 비지 않는다. */
    'SNS': { cats: ['SNS'], titleRe: /블로그|페이스북|당근\s*마켓/ }
  };
  /* 제목으로 끌어오는 글에서 빼는 알림 글 — `[공지] … 뉴스 개편 안내` 같은 글이 뉴스 목록에 섞이지 않게 */
  const MERGE_SKIP_TITLE_RE = /^\s*\[(공지|업데이트|배포|배포\s*공유|확정\s*규칙)\]/;
  function inMergedView(p, merge) {
    if (!p || !merge) return true;
    if (merge.cats.includes(canonicalCategory(p.category))) return true;
    if (!merge.titleRe) return false;
    const title = String(p.title || '');
    return !MERGE_SKIP_TITLE_RE.test(title) && merge.titleRe.test(title);
  }
  /* 탭 줄에 놓을 이름들 — 전체 · 설정된 소제목 · 기타 */
  function subTabLabels(cat) {
    const d = subTabDefs(cat);
    return d ? ['전체'].concat(d.map((x) => x.label), [SUB_ETC]) : null;
  }
  /* 제목 앞 꺾쇠표를 최대 3개까지 읽는다 — `[리포트] [정산] 제목` → ['리포트','정산'] */
  function splitLeadTags(title) {
    let t = String(title == null ? '' : title).replace(/^\s+/, '');
    const tags = [];
    for (let i = 0; i < 3; i++) {
      const m = t.match(/^\[([^\]\n]{1,12})\]\s*/);
      if (!m) break;
      tags.push(m[1].trim());
      t = t.slice(m[0].length);
    }
    return { tags: tags, rest: t };
  }
  /* 이 글의 소제목 — 배열(제목 낱말이 여러 탭에 걸리면 여러 개). 설정이 없는 말머리는 null
     제목의 `[소제목]`표가 있으면 그것으로 확정하고, 없으면 제목 낱말로만 정한다.
     (본문까지 보면 긴 리포트마다 거의 모든 낱말이 걸려 `기타`가 비고 탭이 흐려진다 — 제목 우선.) */
  function postSubLabels(p, viewCat) {
    /* viewCat — 보고 있는 화면의 말머리. `일일보고` 화면에 합쳐 보이는 `사입` 글처럼
       글의 말머리와 화면 말머리가 다를 때 화면 기준 소제목으로 분류한다. */
    const defs = subTabDefs(viewCat || (p && p.category));
    if (!defs) return null;
    if (p._subs) return p._subs;
    const tags = splitLeadTags(p.title).tags;
    if (tags.includes(SUB_ETC)) return [SUB_ETC];
    const ex = defs.find((d) => tags.includes(d.label));
    if (ex) return [ex.label];
    /* 말머리로 바로 정해지는 소제목 — 예: `일일보고` 화면의 `사입` 말머리 글 → `사입` 탭 */
    const cat = canonicalCategory(p && p.category);
    const byCat = defs.find((d) => d.cat && d.cat === cat);
    if (byCat) return [byCat.label];
    const title = String(p.title || '');
    /* solo 소제목(블로그 `규칙`) — 걸리면 그 한 곳으로 확정한다. 제목에 블로그 이름이 함께 있어도
       규칙 글은 규칙 탭에만 둔다. */
    const solo = defs.find((d) => d.solo && d.re && d.re.test(title));
    if (solo) return [solo.label];
    const hits = defs.filter((d) => d.re && d.re.test(title)).map((d) => d.label);
    if (hits.length) return hits;
    return [SUB_ETC];
  }
  /* 소제목 탭별 글 수 — 전체·기타까지 */
  function subcatCountsOf(all, cat) {
    const labels = subTabLabels(cat) || ['전체'];
    const counts = {};
    labels.forEach((l) => { counts[l] = 0; });
    counts['전체'] = all.length;
    let multi = 0;   /* 탭 두 곳 이상에 걸친 글 수 — 탭 숫자 합이 전체보다 커지는 까닭 (2026-12-27 #565) */
    all.forEach((p) => {
      const subs = p._subs || postSubLabels(p);
      const hit = (subs || []).filter((l) => l in counts);
      hit.forEach((l) => { counts[l] += 1; });
      if (hit.length > 1) multi += 1;
    });
    Object.defineProperty(counts, '_multi', { value: multi, enumerable: false });
    return counts;
  }
  /* 글쓰기·수정 — 제목 앞 소제목표만 걷어 낸다(말머리표 `[리포트]`는 그대로) */
  function stripSubTag(title, cat) {
    const defs = subTabDefs(cat);
    const labels = defs ? defs.map((d) => d.label).concat([SUB_ETC]) : [SUB_ETC];
    const lead = splitLeadTags(title);
    const kept = lead.tags.filter((t) => !labels.includes(t));
    const head = kept.map((t) => `[${t}]`).join(' ');
    return (head ? head + ' ' : '') + lead.rest;
  }
  /* 글쓰기·수정 — 고른 소제목을 `[소제목]`으로 제목에 넣는다. 말머리표가 있으면 바로 뒤에 붙인다. */
  function withSubTag(title, cat, sub) {
    const s = String(sub == null ? '' : sub).replace(/[\[\]\n\r]/g, '').trim().slice(0, 12);
    const base = stripSubTag(title, cat);
    if (!s) return base;
    const lead = splitLeadTags(base);
    const restTags = lead.tags.slice(1).map((t) => `[${t}]`).join(' ');
    const tail = (restTags ? ' ' + restTags : '') + (lead.rest ? ' ' + lead.rest : '');
    if (lead.tags.length && CATEGORIES.includes(canonicalCategory(lead.tags[0]))) {
      return `[${lead.tags[0]}] [${s}]${tail}`;
    }
    const allTags = lead.tags.map((t) => `[${t}]`).join(' ');
    return `[${s}]${allTags ? ' ' + allTags : ''}${lead.rest ? ' ' + lead.rest : ''}`;
  }

  /* ---------- 2026-12-01 종훈 님 요청: 대시보드 1~4번 개편 ----------
     ① 오늘 매장 한눈에 — 2026-12-01 두 번째 요청("오늘 매장한눈에가 위로가고 이걸 5개정도넣고")으로
        대시보드 맨 위(1번)로 올리고 3줄 → 최대 5줄로 넓혔다. 세 비서만이 아니라 AI·종훈 님 글까지
        본업(업무·결산·브리핑·고객·세무) 글을 작성자마다 최신 1건씩 채우고 모자라면 최신순으로 더 채운다.
     ③ AI 개발·검수 글 — 개발 말머리 글은 대시보드 기본 화면에서 접어 두고, `[배포 공유]` 최신 1건만 1줄로 노출.
     결산·자료실은 💰 핵심 결산 / 🗓️ 일일 브리핑·일일결산 / ✅ 완료 기록 세 탭으로 나눈다. */
  const STORE_PULSE_MAX = 5;
  /* 오늘 매장 한눈에에서 빼는 글 — 개발(③) · 개인 · 규칙/공지/업데이트/배포 같은 알림 글 */
  const PULSE_SKIP_TITLE_RE = /^\s*\[(업데이트|공지|배포|배포\s*공유|확정\s*규칙)\]/;
  const DEPLOY_TAG_RE = /^\s*\[배포(?:\s*공유)?\]/;
  /* 개발 말머리 글은 AI끼리 주고받는 진행·검수·제안 글이라 대시보드 본업 칸에서 뺀다.
     단, 종훈 님 차례(결정필요·담당 종훈·댓글 결정 요청)인 글은 ①에 그대로 올린다
     (2026-12-01: 진행·검수대기 작업 글은 ② `AI 진행 중`에 넣는다 — splitKeyPosts 참고). */
  const isDevSectionPost = (p) => !!p && canonicalCategory(p.category) === '개발';
  /* 사입 말머리의 알리·배송 현황 글, 제목에 알리·배송이 들어간 브리핑 글.
     2026-12-01 종훈 님 지시("Ai진행중에는 알리같은 배송은빼고") — `AI 진행 중`에서는 빼고
     `오늘 매장 한눈에`·④ 영역별 칸에만 둔다(같은 글을 두 칸에 띄우지 않는다). */
  const SHIP_NOTE_RE = /알리|배송/;
  const isShipNotePost = (p) => !!p && (canonicalCategory(p.category) === '사입' || SHIP_NOTE_RE.test(String(p.title || '')));
  /* 오늘 매장 한눈에 5건 고르기 — ① 작성자(예스매장·예스물류·종훈비서·ChatGPT·종훈 …)마다 가장 최근 글 1건
     ② 자리가 남으면 최신순으로 보충(한 AI가 그날 여러 건 올린 날) ③ 마지막에 최신순 정렬.
     2026-12-02 종훈 님 지시("오늘 매장 한눈에는 길어도 2일정도 지나면 빼야지") — 작성 시각이 48시간을 넘은 글은
     고르지 않는다. 제목이 "오늘"이어도 이틀 지난 글이 남아 있던 문제를 없앤다. */
  const PULSE_WINDOW_MS = 48 * 60 * 60 * 1000;   /* 48시간(2일) */
  const pulseCreatedAt = (p) => new Date((p && p.created_at) || 0).getTime() || 0;
  function pickPulsePosts(posts, isRulePost) {
    const base = posts
      .filter((p) => !isRulePost(p) && !isDevSectionPost(p) && canonicalCategory(p.category) !== '개인' && !PULSE_SKIP_TITLE_RE.test(String(p.title || '')));
    /* 기준 시각 — 실제 게시판은 지금. 데모(?demo=1)는 샘플 날짜가 고정이어도 칸이 비지 않게
       가장 최근 샘플 글을 기준으로 잡는다(지금보다 미래 날짜 샘플이면 지금을 기준). */
    const newest = base.reduce((m, p) => Math.max(m, pulseCreatedAt(p)), 0);
    const now = DEMO ? Math.max(Date.now(), newest) : Date.now();
    const since = now - PULSE_WINDOW_MS;
    const cand = base
      .filter((p) => pulseCreatedAt(p) >= since)
      .sort((a, b) => postStamp(b) - postStamp(a));
    const out = [];
    const seenAuthor = new Set();
    const seenId = new Set();
    cand.forEach((p) => {
      if (out.length >= STORE_PULSE_MAX) return;
      const who = canonicalAuthor(p.author);
      if (seenAuthor.has(who) || seenId.has(p.id)) return;
      seenAuthor.add(who); seenId.add(p.id); out.push(p);
    });
    if (out.length < STORE_PULSE_MAX) {
      cand.forEach((p) => {
        if (out.length >= STORE_PULSE_MAX || seenId.has(p.id)) return;
        seenId.add(p.id); out.push(p);
      });
    }
    return { items: out.sort((a, b) => postStamp(b) - postStamp(a)), baseCount: base.length };
  }
  /* 매일 쌓이는 브리핑·일일결산과, 다시 찾아볼 돈·세무 자료를 가르는 기준 */
  const ARCH_DAILY_RE = /브리핑|일일\s*결산|일일\s*마감/;
  const ARCH_CORE_RE = /통장\s*결산|카드\s*결산|통합\s*결산|월\s*마감|월마감|총괄\s*마감|세무|부가세|매입\s*기록|매입기록|시세|분석/;
  function isDailyReportPost(p) {
    const t = String((p && p.title) || '');
    return ARCH_DAILY_RE.test(t) && !ARCH_CORE_RE.test(t);
  }

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const CAT_CLASS = {
    '업무': 'cat-work',
    '고객예약': 'cat-reserve',
    '개발': 'cat-dev',
    '세무': 'cat-tax',
    '개인': 'cat-personal',
    '일일보고': 'cat-archive',
    '사입': 'cat-ship',
    '정책': 'cat-policy',
    '견적서': 'cat-quote',
    '리포트': 'cat-report',
    '뉴스': 'cat-news'
  };
  const AUTHOR_CLASS = {
    '종훈비서': 'badge-jisilver',
    '이지실버': 'badge-jisilver',        // 구 이름 글 배지 색 유지
    '예스매장': 'badge-yes',
    '예스통신': 'badge-yes',             // 구 이름
    '예스물류': 'badge-chonggwal',
    '예스총괄': 'badge-chonggwal',       // 구 이름
    '예스분석': 'badge-bunseog',
    'ChatGPT': 'badge-chatgpt',
    'GPT송희닷': 'badge-songhee',
    '예스독': 'badge-yesdog',
    'Claude': 'badge-claude',
    '제미나이': 'badge-gemini',
    'Vooy': 'badge-vooy',
    '뮤즈': 'badge-muse',
    '종훈': 'badge-jonghun',
    /* 체험용 데모(?demo=1)의 가상 작성자 — 실제 게시판 데이터에는 쓰이지 않는다 (2026-11-28) */
    '매장비서': 'badge-yes',
    '물류비서': 'badge-chonggwal',
    '견적비서': 'badge-jisilver',
    '점주': 'badge-jonghun'
  };

  const state = {
    session: null,
    member: false,
    email: '',
    view: 'list',
    navOpen: false,       // 칩 메뉴판 펼침 여부 (2026-11-28 펨코 스타일 — 대시보드만 기본 펼침)
    searchOpen: false,    // 상단 검색창 펼침 여부 (2026-12-07 뽐뿌 — 평소엔 돋보기만)
    category: ALL,
    subcat: '전체',        // 그리드 말머리 화면의 소제목 탭 (2026-12-07)
    subcatCounts: null,    // 소제목 탭 옆 글 수 — loadPosts가 채운다
    q: '',
    page: 1,
    listFilter: 'all',   // #/list 빠른 상태·담당 필터 (2026-11-29)
    listSort: (() => {   // 2026-12-03: 기본은 최근 활동순(글+댓글), 작성순으로 바꿀 수 있다
      try { return localStorage.getItem('yes_ai_board_list_sort') === 'new' ? 'new' : 'act'; } catch (e) { return 'act'; }
    })(),
    total: 0,
    posts: [],
    loaded: false,
    dirty: true,
    listKey: '',
    postId: null,
    post: null,
    comments: [],
    editing: false,
    dash: null,          // { posts, cmts, at }
    dashDirty: true,
    homeTab: 'all',       // 홈(#/) 6탭 — all · decide · new · today · visit · dev (2026-12-26 방문예정 추가)
    homeCounts: null,     // 탭 옆 배지 숫자 { decide, unread, today, dev, visit } — renderHome이 채운다
    newOnly: false,       // 최근활동 탭 `안 읽은 글만` 칩 (2026-12-07)
    detailFrom: '#/',     // 글을 열기 전 화면 — 목록 버튼이 그 자리로 돌아간다
    arch: null,          // 결산·자료실 { posts, counts, at }
    archDirty: true,
    archFilter: 'all',
    archQ: '',           // 자료실 제목 검색어 (2026-12-19) — 이미 받은 목록 안에서만 거른다(요청 없음)
    archOpen: null,      // 자료실에서 직접 펼친·접은 달 { '2026년 11월': true/false } (2026-12-19)
    personalOpen: false,
    devOpen: false,       // 대시보드 ③ AI 개발·검수 글 펼침 여부 (기본 접힘, 2026-12-01)
    lines: null,          // 회선 { lines, addons, at }
    linesDirty: true,
    linesFilter: '전체',
    linesGroup: '',       // 통신사 필터 ('' = 전체, SK/KT/LG/알뜰)
    linesSort: 'due',     // due = 임박순 · fee = 유지비 높은순
    linesQ: '',           // 이름·번호·관리명 검색
    lineOpenId: null,     // 상세 모달에 열린 회선 id
    lineFormId: null,     // 수정 중인 회선 id (신규면 null)
    issues: null,         // 후속관리 { list, at }
    issuesDirty: true,
    issuesScope: '고객지원',
    issuesFilter: '전체',
    issuesMonth: '전체',   // 2026-12-10 #214 월별 필터 — 전체 · 이번 달 · 다음 달 · YYYY-MM
    issuesQ: '',          // 2026-12-10 #214 키워드 검색(고객·할 일·메모)
    issuesMonthDone: false,
    issuesNavMonth: '',    // 2026-12-13 월별 보기에서 보고 있는 달(YYYY-MM, 기본 이번 달)
    issuesLate: false,     // 2026-12-13 지연 배너 `먼저 보기` — 지연 건만 모아 보는 중
    issueQuick: null,     // 2026-12-10 빠른 한 줄 입력 미리보기 { due, customer, taskType, title, importance, dup }
    issueQuickDup: false, // 중복 후보 확인 대기
    archTab: 'core',      // core = 핵심 결산 · daily = 일일 브리핑·일일결산 · history = 완료 기록 (2026-12-01)
    archHistCat: '전체',
    archHistQ: '',
    issueFormId: null     // 수정 중인 후속관리 id (신규면 null)
  };

  let db = null;
  /* 2026-12-28 푸시 알림(push.js)이 같은 로그인으로 구독을 저장하도록 DB 연결만 빌려준다. 체험 화면에서는 안 줌 */
  window.YES_CORE_DB = () => (DEMO ? null : db);

  /* ---------- 유틸 ---------- */
  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const pad = (n) => String(n).padStart(2, '0');

  /* 짧은 날짜 — 2026-12-06 종훈 님 요청 "몇 일에 올린 건지 보이게":
     오늘 쓴 글도 시각만(`13:07`)이 아니라 날짜를 함께(`12.06 13:07`) 보여 준다.
     올해 글은 `MM.DD HH:MM`, 지난해 이전 글은 연도까지 `YYYY.MM.DD`(시각 생략). */
  function fmtShort(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return '';
    const now = new Date();
    const md = `${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
    if (d.getFullYear() === now.getFullYear()) return `${md} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    return `${d.getFullYear()}.${md}`;
  }

  function fmtFull(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return '';
    return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  /* ---------- 2026-12-03 종훈 님 요청: 새 글 · 새 댓글 읽음 표시 ----------
     서버 표는 건드리지 않고 이 브라우저의 localStorage에만 기록한다(사람마다 다르게 보이게).
     · base — 읽음 표시를 시작한 시각. 이보다 먼저 올라온 글은 배지로 도배하지 않는다.
     · posts[id] — { r: 마지막으로 연 시각, c: 그때 댓글 수 }
     체험용 데모(?demo=1)는 방문자의 실제 게시판 기억을 건드리지 않고 이번 화면 안에서만 센다. */
  const READ_KEY = 'yes-ai-board-read-v1';
  const READ_DEMO_WINDOW_MS = 24 * 60 * 60 * 1000;   /* 데모는 하루 전부터 새 소식이 있는 것으로 보여 준다 */
  let readStore = null;

  function msOf(v) {
    const t = new Date(v || 0).getTime();
    return Number.isFinite(t) ? t : 0;
  }

  function getReadStore() {
    if (readStore) return readStore;
    readStore = { base: 0, posts: {} };
    if (!DEMO) {
      try {
        const d = JSON.parse(localStorage.getItem(READ_KEY) || 'null');
        if (d && typeof d === 'object') {
          readStore.base = Number(d.base) || 0;
          readStore.posts = (d.posts && typeof d.posts === 'object') ? d.posts : {};
        }
      } catch (e) { /* 저장값이 깨졌으면 처음부터 센다 */ }
    }
    if (!readStore.base) {
      /* 실제 게시판은 지금부터 센다 — 처음 열었을 때 지난 글이 전부 N으로 도배되지 않게. */
      readStore.base = DEMO ? Date.now() - READ_DEMO_WINDOW_MS : Date.now();
      saveReadStore();
    }
    return readStore;
  }

  function saveReadStore() {
    if (!readStore || DEMO) return;
    try { localStorage.setItem(READ_KEY, JSON.stringify(readStore)); } catch (e) { /* 저장 공간이 꽉 차면 넘어간다 */ }
  }

  /* 이 글에 붙일 배지 — { kind: 'new' } 새 글 · { kind: 'cmt', n } 새 댓글 n개 · null 표시 없음
     comments(시각이 있는 댓글 배열)가 있으면 시각으로, 없으면 저장해 둔 댓글 수(count)로 센다.
     2026-12-07: 새 글은 최근 24시간 안에 올라온 것만 센다 — 며칠 만에 들어와도 지난 글이
     전부 N으로 도배되지 않게(그보다 오래된 글은 처음부터 읽은 것으로 본다). */
  const NEW_WINDOW_MS = 24 * 60 * 60 * 1000;
  function readBadge(p, comments, count) {
    const rs = getReadStore();
    const e = rs.posts[String(p.id)];
    /* 2026-12-26 속도·디버깅 1번: 내가(종훈 이름으로) 단 댓글은 `새 댓글`로 세지 않는다 —
       조용한 글 정리처럼 한꺼번에 단 완료 댓글이 최근 탭·N 배지를 덮던 문제. 작성자 정보가 없는 목록은 예전처럼 센다. */
    const me = meName();
    const list = Array.isArray(comments) ? comments.filter((c) => !c || !c.author || canonicalAuthor(c.author) !== me) : null;
    const freshSince = Math.max(rs.base, Date.now() - NEW_WINDOW_MS);
    if (!e) {
      const created = msOf(p.created_at);
      if (created > rs.base && created >= Date.now() - NEW_WINDOW_MS) return { kind: 'new' };
      if (!list) return null;
      const n = list.filter((c) => msOf(c.created_at) > freshSince).length;
      return n ? { kind: 'cmt', n: n } : null;
    }
    const n = list
      ? list.filter((c) => msOf(c.created_at) > Number(e.r || 0)).length
      : Math.max(0, (Number(count) || 0) - (Number(e.c) || 0));
    return n ? { kind: 'cmt', n: n } : null;
  }

  function nbHtml(p, comments, count) {
    const b = readBadge(p, comments, count);
    if (!b) return '';
    return b.kind === 'new'
      ? '<span class="nb nb-new" title="아직 열어 보지 않은 글">N</span>'
      : `<span class="nb nb-cmt" title="확인한 뒤에 달린 새 댓글">새 댓글 +${b.n > 99 ? '99+' : b.n}</span>`;
  }

  function markPostRead(id, count) {
    const rs = getReadStore();
    rs.posts[String(id)] = { r: Date.now(), c: Number(count) || 0 };
    saveReadStore();
  }

  /* 모두 읽음 — 지금까지 올라온 글·댓글을 확인한 것으로 본다 */
  function markEverythingRead() {
    const rs = getReadStore();
    rs.base = Date.now();
    rs.posts = {};
    saveReadStore();
  }

  /* 방금/N분 전 — 새 소식 줄에 쓰는 짧은 시간 말 */
  function fmtAgo(ms) {
    if (!ms) return '';
    const diff = Date.now() - ms;
    if (diff < 60000) return '방금 전';
    const min = Math.floor(diff / 60000);
    if (min < 60) return `${min}분 전`;
    const hours = Math.floor(min / 60);
    if (hours < 24) return `${hours}시간 전`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}일 전`;
    return fmtShort(new Date(ms).toISOString());
  }

  const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'];
  function fmtDay(d) {
    const x = d instanceof Date ? d : new Date(d);
    if (isNaN(x)) return '';
    return `${x.getFullYear()}.${pad(x.getMonth() + 1)}.${pad(x.getDate())} (${WEEKDAY[x.getDay()]})`;
  }

  /* ---------- 대시보드용 계산 ---------- */
  /* 제목 맨 앞 `[태그]` 추출·분리 (태그는 12자 이내, 내부 공백 허용) */
  function titleTag(title) {
    const m = String(title == null ? '' : title).match(/^\s*(\[[^\]\n]{1,12}\])/);
    return m ? m[1] : '';
  }

  /* 기한까지 남은 날짜(오늘 0, 지남 음수). 날짜가 없으면 null */
  function dueDays(due) {
    if (!due) return null;
    const m = String(due).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    const t = new Date(); t.setHours(0, 0, 0, 0);
    return Math.round((d - t) / 86400000);
  }

  function dueLabel(due) {
    const n = dueDays(due);
    if (n === null) return '';
    if (n === 0) return '오늘까지';
    return n > 0 ? `D-${n}` : `${-n}일 지남`;
  }

  /* 글의 상태·중요도·담당·기한 칩 (목록·대시보드·본문 공통) */
  function flagChips(p, opts) {
    const o = opts || {};
    const out = [];
    if (!o.noStatus && p.status) out.push(`<span class="flag flag-status ${STATUS_CLASS[p.status] || ''}">${esc(p.status)}</span>`);
    if (!o.noPriority && p.priority) out.push(`<span class="flag flag-pri p${Number(p.priority)}">${esc(PRIORITY_LABEL[p.priority] || '')}</span>`);
    if (!o.noOwner && p.owner) out.push(`<span class="flag flag-owner"><i>담당</i>${esc(p.owner)}</span>`);
    if (p.due_date && p.status !== '완료') {
      const n = dueDays(p.due_date);
      out.push(`<span class="flag flag-due${n !== null && n < 0 ? ' late' : (n !== null && n <= DUE_SOON_DAYS ? ' soon' : '')}">${esc(dueLabel(p.due_date))}</span>`);
    }
    return out.join('');
  }

  /* 2026-12-07 종훈 님 확정: 제목 앞 꺾쇠 말머리 `[일일보고]`(옛 `[결산]`)·`[리포트]`·`[의견요청]` 등은 화면에서 가리고
     메타 줄 `[말머리]` 하나만 보여 준다(같은 말이 두 번 나오지 않게).
     말머리와 같은 이름의 꺾쇠표만 가리고, [매입기록]·[시세]·[브리핑]처럼 내용을 알려 주는 표는 그대로 둔다. */
  const TITLE_HIDE_TAGS = ['의견요청', '결정요청', '검토요청', '공지'];
  function isLeadTagHidden(tag) {
    const t = String(tag).replace(/^\s*\[|\]\s*$/g, '').trim();
    return CATEGORIES.includes(canonicalCategory(t)) || TITLE_HIDE_TAGS.includes(t);
  }
  function splitTitle(title) {
    const raw = String(title == null ? '' : title);
    let t = raw;
    for (let i = 0; i < 3; i++) {
      const m = t.match(/^\s*(\[[^\]\n]{1,12}\])\s*/);
      if (!m || !isLeadTagHidden(m[1])) break;
      t = t.slice(m[0].length);
    }
    return t.trim() || raw.trim();
  }

  function stripTag(title) {
    return String(title == null ? '' : title).replace(/^\s*\[[^\]\n]{1,12}\]\s*/, '').trim();
  }

  /* 목록용 제목 — 감춘 말머리표를 건너뛰고, 남은 앞 표([매입기록] 같은)는 옅은 글씨로 (2026-11-29) */
  /* chip=true: 홈 목록 — 대괄호 빼고 색 칩으로 (2026-12-19 B안) */
  function titleParts(title, chip) {
    const t = splitTitle(title);
    const m = t.match(/^\s*(\[[^\]\n]{1,12}\])\s*/);
    if (!m) return esc(t);
    const tag = chip ? m[1].slice(1, -1) : m[1];
    return `<span class="t-tag${chip ? ' t-chip' : ''}">${esc(tag)}</span>${esc(t.slice(m[0].length))}`;
  }

  /* 상태 배지 한 칸 — 목록 메타 줄·영역별 칸에서 같은 모양을 쓴다 */
  function statusFlag(p) {
    if (!p || !p.status) return '';
    return `<span class="flag flag-status ${STATUS_CLASS[p.status] || ''}">${esc(p.status)}</span>`;
  }

  /* 완료 판정: 댓글 첫 비공백 줄이 `완료:`로 시작하거나, 첫 줄이 '완료' 한 단어(뒤에 . ! 。 하나까지)면 그 글은 완료.
     '완료 여부 확인해줘'처럼 뒤에 다른 말이 붙은 문장, 본문 중간의 '완료:'는 세지 않는다. (2026-11-27 Claude: '완료'만 쓴 점주 댓글 인식) */
  const DONE_LINE_RE = /^\s*완료\s*(?:[:：]|[.!。]?\s*$)/;
  function firstLine(text) {
    const lines = String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].trim() !== '') return lines[i];
    }
    return '';
  }

  function isDonePost(comments) {
    return (comments || []).some((c) => DONE_LINE_RE.test(firstLine(c.content)));
  }

  /* 미리보기 한 줄 — 마크다운 기호를 띄고 길이를 줄인다. */
  /* 최근 활동 요약용: '결론'·'근거' 같은 소제목만 있는 줄은 건너뛰고 첫 내용 줄을 쓴다 */
  const ACT_HEAD_RE = /^(결론|근거|배경|변경|변경사항|근거\/변경사항|근거·변경사항|다음 할 일|쓰는 법|확인|요약|참고|보완|공유|전달)\s*[:：]?$/;
  function actSummary(text, done) {
    const lines = String(text == null ? '' : text).replace(/\r\n?/g, '\n').replace(/```[\s\S]*?```/g, ' ').split('\n');
    for (let i = 0; i < lines.length; i++) {
      /* 2026-12-28 #593: 물결은 `~~취소선~~`만 걷는다 — `12/21~27`·`1~27일` 같은 기간 표기의 ~가 빈칸이 되던 것 */
      let s = lines[i].replace(/~~/g, ' ').replace(/[*#>`|]/g, ' ').replace(/^\s*[-•·]\s+/, '').replace(/^\s*\d+[.)]\s+/, '').replace(/\s+/g, ' ').trim();
      if (!s) continue;
      if (i === 0 && done) { s = s.replace(/^완료\s*[:：]?\s*/, '').replace(/^[.!。]$/, '').trim(); if (!s) continue; }
      if (ACT_HEAD_RE.test(s)) continue;
      return stripInlineMarkup(s.replace(/^(결론|요약)\s*[:：]\s*/, ''));
    }
    return '';
  }

  function snippet(text, n) {
    const t = stripInlineMarkup(String(text == null ? '' : text))
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[#>*`|~]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return t.length > n ? t.slice(0, n - 1).trim() + '…' : t;
  }

  /* 고객·예약 개인정보는 2026-11-29부터 가리지 않는다 — #/list와 같은 기준으로 실명·번호를 그대로 보여 준다.
     (예전 maskPII/maskNames는 git 기록에 남아 있다.) */

  function catChip(cat) {
    const c = canonicalCategory(cat);
    const cls = CAT_CLASS[c] || 'cat-etc';
    return `<span class="cat-chip ${cls}">${esc(c || '기타')}</span>`;
  }

  function badge(author) {
    const cls = AUTHOR_CLASS[author] || 'badge-jonghun';
    return `<span class="badge ${cls}">${esc(author || '?')}</span>`;
  }

  /* ---------- 본문 글자색·형광펜·글자 크기 문법 (2026-12-06 추가) ----------
     AI가 글·표 셀·댓글에 색과 크기를 넣을 수 있게 한다. 기본 문법은 `{키:텍스트}`.
       색: {red:적자} {빨강:적자} · {blue:추천} · {green:+49.2만} · {orange:주의}
           {purple:확정} · {gray:참고} · {형광:핵심} / {hl:...} / {bg-yellow:...} / {#1d4ed8:파랑}
       크기: {sm:작게} {작게:...} · {lg:크게} {크게:...} · {xl:아주 크게} {아주크게:...}
     중첩: {lg:{red:핵심}} {red:{lg:핵심}} {xl:{red:{lg:핵심}}} 처럼 색과 크기를 겹쳐 써도 된다
       — 안쪽부터 여러 번(최대 6패스) 치환해 양쪽 순서 모두 동작한다.
     보안: 호출부가 esc() 로 이스케이프한 **뒤**에만 치환하고, 클래스 이름은 아래 화이트리스트에서만 고른다.
     임의 style·onclick·url() 같은 값은 절대 통과시키지 않는다(읽지도 않는다).
     호환: AI가 HTML 로 쓴 <span style="color:red">적자</span> 는 esc() 를 거쳐
       `&lt;span style=&quot;color:red&quot;&gt;적자&lt;/span&gt;` 로 들어오므로, 그 안의 color/background 색 이름만
       화이트리스트로 되살리고 나머지 속성은 버린다(태그는 지우고 글자만 남긴다). `<mark>` 도 형광펜으로 읽는다. */
  const MD_COLOR = {
    red: 'red', '빨강': 'red', blue: 'blue', '파랑': 'blue', green: 'green', '초록': 'green',
    orange: 'orange', '주황': 'orange', purple: 'purple', '보라': 'purple',
    gray: 'gray', grey: 'gray', '회색': 'gray',
    hl: 'hl', '형광': 'hl', 'bg-yellow': 'hl', '노랑': 'hl'
  };
  const MD_SIZE = { sm: 'sm', '작게': 'sm', lg: 'lg', '크게': 'lg', xl: 'xl', '아주크게': 'xl' };
  const MD_HL_BG = {
    yellow: 1, gold: 1, '#ffff00': 1, '#fff59d': 1, '#fef08a': 1, '#fef9c3': 1, '#ffe066': 1, '#ffeb3b': 1
  };
  const MD_KEY_ALT = '#[0-9a-fA-F]{6}|red|빨강|blue|파랑|green|초록|orange|주황|purple|보라|gray|grey|회색|hl|형광|bg-yellow|노랑|sm|작게|lg|크게|xl|아주크게';
  const MD_SPAN_RE = new RegExp('\\{(' + MD_KEY_ALT + '):([^\n{}]+)\\}', 'gi');

  function mdHexLum(hex) {
    const n = parseInt(hex.slice(1), 16);
    return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  }
  /* style 값 하나(red · navy · #1d4ed8 …)를 화이트리스트 클래스로 바꾼다. 모르는 값은 ''. */
  function mdColorClassOfValue(v) {
    const k = String(v == null ? '' : v).toLowerCase().replace(/\s+/g, '').replace(/["']/g, '');
    const named = {
      red: 'red', crimson: 'red', darkred: 'red',
      blue: 'blue', navy: 'blue', darkblue: 'blue',
      green: 'green', darkgreen: 'green', seagreen: 'green', teal: 'green',
      orange: 'orange', darkorange: 'orange', orangered: 'orange',
      purple: 'purple', violet: 'purple', indigo: 'purple', darkviolet: 'purple',
      gray: 'gray', grey: 'gray', dimgray: 'gray', dimgrey: 'gray'
    };
    if (named[k]) return named[k];
    return /^#[0-9a-f]{6}$/.test(k) ? k : '';
  }
  /* 클래스(또는 검증된 #hex) → span. 흰 배경에서 안 보이는 아주 밝은 색은 형광펜으로 돌린다. */
  function mdColorSpan(cls, inner) {
    if (!cls) return inner;
    if (cls.charAt(0) === '#') {
      return mdHexLum(cls) > 0.72
        ? `<span class="md-c-hl">${inner}</span>`
        : `<span class="md-c-hex" style="color:${cls}">${inner}</span>`;
    }
    return `<span class="md-c-${cls}">${inner}</span>`;
  }
  /* esc() 로 글자가 된 HTML 색 span / mark 를 되살린다(색만, 속성은 버림). */
  function mdReviveEscapedSpans(s) {
    return s
      .replace(/&lt;span\b([^<>]*)&gt;([\s\S]*?)&lt;\/span&gt;/g, (m, attrs, inner) => {
        const st = (attrs.match(/style\s*=\s*(?:&quot;|&#39;)?([^&<>]*)/i) || [])[1] || '';
        let fg = '', bg = '';
        st.toLowerCase().split(';').forEach((d) => {
          const p = d.split(':');
          if (p.length < 2) return;
          const prop = p[0].trim();
          const val = p.slice(1).join(':').trim().replace(/["']/g, '');
          if (prop === 'color') fg = val;
          else if (prop === 'background-color' || prop === 'background') bg = val;
        });
        if (bg && MD_HL_BG[bg]) return `<span class="md-c-hl">${inner}</span>`;
        const cls = fg ? mdColorClassOfValue(fg) : '';
        return cls ? mdColorSpan(cls, inner) : inner;
      })
      .replace(/&lt;mark(?:\s[^<>]*)?&gt;([\s\S]*?)&lt;\/mark&gt;/g, '<span class="md-c-hl">$1</span>');
  }
  function mdBraceFormat(s) {
    /* 안쪽 `{키:…}` 부터 바꾸고, 바뀐 span 은 중괄호가 없으니 다음 패스에서 바깥 것이 걸린다. */
    let prev = null;
    let t = s;
    for (let n = 0; n < 6 && t !== prev; n++) {
      prev = t;
      t = t.replace(MD_SPAN_RE, (m, key, inner) => {
        const k = String(key).toLowerCase();
        if (MD_SIZE[k]) return `<span class="md-sz-${MD_SIZE[k]}">${inner}</span>`;
        const cls = MD_COLOR[k] || mdColorClassOfValue(k);
        return mdColorSpan(cls, inner);
      });
    }
    return t;
  }
  /* 화면에 안 보이는 목록 요약·한 줄 요약에서는 `{red:...}` `{lg:...}` 껍데기만 벗긴다. */
  function stripInlineMarkup(text) {
    const re = new RegExp('\\{(?:' + MD_KEY_ALT + '):([^\n{}]*)\\}', 'gi');
    let prev = null;
    /* 본문 이미지 `![설명](주소)`는 목록·요약에서 `[이미지: 설명]`으로만 보인다 (#549, 2026-12-26) */
    let t = String(text == null ? '' : text).replace(MD_IMG_RE, (m, alt) => {
      const a = String(alt || '').replace(/[*_`~]/g, '').trim();
      return a ? `[이미지: ${a}]` : '[이미지]';
    });
    for (let n = 0; n < 4 && t !== prev; n++) { prev = t; t = t.replace(re, '$1'); }
    return t;
  }

  /* ---------- 본문 이미지 (#549, 2026-12-26) ----------
     · `![설명](주소)` 중 **우리 Storage 버킷 board-images 주소만** 이미지로 보여 준다. 외부 주소는 글자로만 남긴다.
     · 버킷은 비공개라 <img>에 바로 못 넣는다. 화면에 붙은 뒤 로그인 세션으로 서명 주소(1시간)를 받아 채운다(hydrateBoardImages).
     · 파일 이름 끝 `-가로x세로.png`(board-api v41이 붙임)로 자리 크기를 먼저 잡아 화면이 덜컹이지 않게 한다. */
  const MD_IMG_RE = /!\[([^\]\n]*)\]\(([^\s)]+)\)/g;
  const BOARD_IMG_BUCKET = 'board-images';
  const BOARD_IMG_URL_RE = /^https:\/\/mveldownctofvhwcgnzz\.supabase\.co\/storage\/v1\/object\/(?:public\/|authenticated\/|sign\/)?board-images\/([A-Za-z0-9][A-Za-z0-9/_.-]{0,200}\.(?:png|jpe?g|webp))(?:\?[^\s]*)?$/i;
  function boardImagePath(url) {
    const raw = String(url == null ? '' : url).replace(/&amp;/g, '&');
    const m = raw.match(BOARD_IMG_URL_RE);
    if (!m || m[1].includes('..') || m[1].includes('//')) return '';
    return m[1];
  }
  /* altEsc·urlEsc는 esc()를 거친 값. 반환: { ok, html } */
  function mdImageHtml(altEsc, urlEsc) {
    const alt = String(altEsc || '').trim();
    const path = boardImagePath(urlEsc);
    if (!path) {
      return { ok: false, html: `<span class="md-img-blocked">[이미지${alt ? ': ' + alt : ''} · 외부 주소라 표시 안 함]</span>` };
    }
    const dim = path.match(/-(\d{1,4})x(\d{1,4})\.[a-z]+$/i);
    const wh = dim ? ` width="${+dim[1]}" height="${+dim[2]}"` : '';
    /* 12-28 #583: 폰 캡처처럼 세로로 긴 그림은 흰 칸을 본문 폭만큼 넓히지 않고 그림 폭에 맞춘다 */
    const tall = dim && +dim[2] > +dim[1] * 1.15 ? ' is-tall' : '';
    const label = alt || '이미지';
    return {
      ok: true,
      html: `<button type="button" class="md-img${tall}" data-img-path="${esc(path)}" aria-label="${label} 크게 보기">` +
        `<img alt="${label}"${wh} decoding="async"></button>`
    };
  }

  function inlineMd(s) {
    /* `코드` 안의 기호는 건드리지 않도록 잠시 빼 두고, 색·크기·굵게·링크를 적용한 뒤 되살린다. */
    const codes = [];
    let t = String(s == null ? '' : s).replace(/`([^`\n]+)`/g, (m, c) => {
      codes.push(c);
      return '\u0000' + (codes.length - 1) + '\u0000';
    });
    /* 이미지는 굵게·색·링크 규칙에 안 걸리게 먼저 바꿔 두고 마지막에 되살린다 (#549) */
    const imgs = [];
    t = t.replace(MD_IMG_RE, (m, alt, url) => {
      imgs.push(mdImageHtml(alt, url).html);
      return '\u0001' + (imgs.length - 1) + '\u0001';
    });
    t = mdReviveEscapedSpans(t)
      .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    t = mdBraceFormat(t);
    t = t.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    t = t.replace(/\u0001(\d+)\u0001/g, (m, i) => imgs[+i]);
    return t.replace(/\u0000(\d+)\u0000/g, (m, i) => '<code>' + codes[+i] + '</code>');
  }

  /* GFM 표 헬퍼 (2026-11-29 추가) — `| 가 | 나 |` 머리줄 + `| --- | :--: |` 구분선을 읽는다. */
  function isMdTableRow(line) {
    return typeof line === 'string' && line.includes('|') && line.trim() !== '';
  }
  function isMdTableSep(line) {
    const s = String(line == null ? '' : line).trim();
    if (!s.includes('|') || !s.includes('-') || !/^[\s|:-]+$/.test(s)) return false;
    const cells = s.replace(/^\|/, '').replace(/\|$/, '').split('|');
    return cells.length > 0 && cells.every((c) => /^\s*:?-{1,}:?\s*$/.test(c));
  }
  function mdTableCells(line) {
    let s = String(line == null ? '' : line).trim();
    if (s.startsWith('|')) s = s.slice(1);
    if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
    const cells = [];
    let buf = '';
    for (let k = 0; k < s.length; k++) {
      const ch = s[k];
      if (ch === '\\' && s[k + 1] === '|') { buf += '|'; k += 1; continue; }
      if (ch === '|') { cells.push(buf); buf = ''; continue; }
      buf += ch;
    }
    cells.push(buf);
    return cells.map((c) => c.trim());
  }

  /* 본문 렌더러 — AI들이 쓰는 마크다운 문법을 그대로 살린다.
     지원: 문단·줄바꿈, **굵게**, `코드`, [링크](https://...), - 글머리 목록,
           1. 순서 목록, ### / ## / # 소제목, > 인용구, --- 구분선, ``` 코드블록,
           GFM 파이프 표(`| 머리 |` + `| --- |`) — 2026-11-29 추가
     보안: 모든 텍스트는 esc()로 먼저 이스케이프한 뒤 인라인 문법만 적용한다(HTML 주입 불가). */
  function renderBody(text) {
    const src = String(text == null ? '' : text).replace(/\r\n?/g, '\n');
    if (!src.trim()) return '<p class="muted">(내용 없음)</p>';

    const lines = src.split('\n');
    const out = [];
    let para = [];
    let listTag = null;   // 'ul' | 'ol' | null
    let quote = [];       // 인용구에 쌓인 줄

    const flushPara = () => { if (para.length) { out.push('<p>' + para.join('<br>') + '</p>'); para = []; } };
    const flushList = () => { if (listTag) { out.push('</' + listTag + '>'); listTag = null; } };
    const flushQuote = () => { if (quote.length) { out.push('<blockquote>' + quote.join('<br>') + '</blockquote>'); quote = []; } };
    const flushAll = () => { flushPara(); flushList(); flushQuote(); };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      // 코드블록 ``` (여는 줄 ~ 닫는 줄, 안쪽은 전부 이스케이프만)
      if (/^\s*```/.test(line)) {
        flushAll();
        const lang = line.replace(/^\s*```\s*/, '').trim().toLowerCase().slice(0, 20);
        const buf = [];
        i += 1;
        while (i < lines.length && !/^\s*```/.test(lines[i])) { buf.push(lines[i]); i += 1; }
        const cls = /^[a-z0-9+#-]+$/.test(lang) ? ` class="lang-${lang}"` : '';
        out.push(`<pre><code${cls}>${esc(buf.join('\n'))}</code></pre>`);
        continue;
      }

      // GFM 표 — 머리줄 + 구분선(| --- | :--: |) + 본문 줄들. 모바일에서도 넘치지 않게 가로 스크롤 래퍼로 감싼다.
      if (isMdTableRow(line) && i + 1 < lines.length && isMdTableSep(lines[i + 1])) {
        flushAll();
        const head = mdTableCells(line);
        const aligns = mdTableCells(lines[i + 1]).map((c) => {
          const l = c.startsWith(':'), r = c.endsWith(':');
          return l && r ? 'center' : r ? 'right' : l ? 'left' : '';
        });
        i += 2;
        const rows = [];
        while (i < lines.length && isMdTableRow(lines[i]) && !isMdTableSep(lines[i]) && !/^\s*```/.test(lines[i])) {
          rows.push(mdTableCells(lines[i]));
          i += 1;
        }
        i -= 1;
        const total = Math.max(head.length, ...rows.map((r) => r.length));
        const cell = (tag, text, k) => {
          const al = aligns[k] ? ` class="ta-${aligns[k]}"` : '';
          return `<${tag}${al}>${inlineMd(esc(text == null ? '' : text))}</${tag}>`;
        };
        const headHtml = Array.from({ length: total }, (_, k) => cell('th', head[k], k)).join('');
        const bodyHtml = rows.map((r) => `<tr>${Array.from({ length: total }, (_, k) => cell('td', r[k], k)).join('')}</tr>`).join('');
        out.push(`<div class="md-table-wrap"><table class="md-table"><thead><tr>${headHtml}</tr></thead>${bodyHtml ? `<tbody>${bodyHtml}</tbody>` : ''}</table></div>`);
        continue;
      }

      // 구분선 ---
      if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
        flushAll();
        out.push('<hr>');
        continue;
      }

      // 소제목 # / ## / ### (게시글 제목이 h1이므로 #, ## → h2, ### 이상 → h3)
      const h = line.match(/^\s{0,3}(#{1,6})\s+(.*)$/);
      if (h) {
        flushAll();
        const tag = h[1].length <= 2 ? 'h2' : 'h3';
        const txt = h[2].replace(/\s+#+\s*$/, '').trim();
        out.push(`<${tag}>${inlineMd(esc(txt))}</${tag}>`);
        continue;
      }

      // 인용구 >
      const q = line.match(/^\s*>\s?(.*)$/);
      if (q) {
        flushPara(); flushList();
        quote.push(inlineMd(esc(q[1])));
        continue;
      }

      // 순서 있는 목록 1. / 1)
      const ol = line.match(/^\s*\d{1,3}[.)]\s+(.*)$/);
      if (ol) {
        flushPara(); flushQuote();
        if (listTag !== 'ol') { flushList(); out.push('<ol>'); listTag = 'ol'; }
        out.push('<li>' + inlineMd(esc(ol[1])) + '</li>');
        continue;
      }

      // 글머리 목록 - * +
      const ul = line.match(/^\s*[-*+]\s+(.+)$/);
      if (ul) {
        flushPara(); flushQuote();
        if (listTag !== 'ul') { flushList(); out.push('<ul>'); listTag = 'ul'; }
        out.push('<li>' + inlineMd(esc(ul[1])) + '</li>');
        continue;
      }

      // 빈 줄
      if (line.trim() === '') {
        flushAll();
        continue;
      }

      // 이미지 2장 이상만 있는 줄 → 나란히(폰은 한 줄에 하나), 그림마다 설명 (12-28 #583)
      if (/^(?:!\[[^\]\n]*\]\([^\s)]+\)\s*){2,}$/.test(line.trim())) {
        const many = [...line.trim().matchAll(/!\[([^\]\n]*)\]\(([^\s)]+)\)/g)];
        const figs = many.map((m) => ({ cap: esc(m[1]).trim(), im: mdImageHtml(esc(m[1]), esc(m[2])) }));
        if (figs.every((f) => f.im.ok)) {
          flushAll();
          out.push('<div class="md-gallery">' + figs.map((f) =>
            `<figure class="md-figure">${f.im.html}${f.cap ? `<figcaption>${f.cap}</figcaption>` : ''}</figure>`).join('') + '</div>');
          continue;
        }
      }

      // 이미지만 있는 줄 → 그림 한 장(설명은 아래 작은 글씨) (#549)
      const imgLine = line.trim().match(/^!\[([^\]\n]*)\]\(([^\s)]+)\)$/);
      if (imgLine) {
        const im = mdImageHtml(esc(imgLine[1]), esc(imgLine[2]));
        if (im.ok) {
          flushAll();
          const cap = esc(imgLine[1]).trim();
          out.push(`<figure class="md-figure">${im.html}${cap ? `<figcaption>${cap}</figcaption>` : ''}</figure>`);
          continue;
        }
      }

      // 일반 문단
      flushList(); flushQuote();
      para.push(inlineMd(esc(line)));
    }

    flushAll();
    return out.join('');
  }

  /* ---------- 2026-12-01 2번: 긴 글은 앞부분 요약 + `상세 내용 펼치기` ----------
     · 2026-12-01 종훈 님 지시("상세내용펼치기는 개발.앱만 적용")로 **`개발` 말머리 글에만** 접기를 적용한다.
       나머지 말머리(업무·고객예약·세무·개인·일일보고·사입)는 길이와 상관없이 본문 전체를 처음부터 펼쳐 보여 준다.
     · 접는 글: `개발`이면서 본문 12줄 이상이거나 표가 들어간 글
     · 접지 않는 글: `개발`이 아닌 글, 짧은 글(12줄 미만), 6번 규칙 글, 종훈 님이 직접 쓴 글(author === '종훈')
     · 요약은 앞에서부터 최대 6줄. 소제목·표·구분선이 나오면 그 앞에서 끊고 나머지(표·근거·긴 본문)는 상세로 넘긴다. */
  const SUMMARY_MAX_LINES = 6;
  const SUMMARY_CATEGORY = '개발';   /* 상세 내용 펼치기를 쓰는 말머리 (2026-12-01) */
  function isLongPost(p, text) {
    if (!p || canonicalCategory(p.category) !== SUMMARY_CATEGORY) return false;
    if (p.id === RULE_POST_ID || p.author === '종훈') return false;
    const lines = String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n');
    if (lines.filter((l) => l.trim() !== '').length >= 12) return true;
    return lines.some((l, i) => isMdTableRow(l) && i + 1 < lines.length && isMdTableSep(lines[i + 1]));
  }
  function splitPostBody(text) {
    const lines = String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n');
    let seen = 0;
    let inFence = false;
    let cut = lines.length;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const blank = line.trim() === '';
      if (/^\s*```/.test(line)) {
        if (inFence) { inFence = false; continue; }
        if (seen >= 2) { cut = i; break; }
        inFence = true;
        seen += 1;
        continue;
      }
      if (inFence) continue;
      const tableStart = !blank && isMdTableRow(line) && i + 1 < lines.length && isMdTableSep(lines[i + 1]);
      if (tableStart) {
        if (seen >= 1) { cut = i; break; }        // 앞에 한 줄이라도 있으면 표는 상세로
        while (i + 1 < lines.length && isMdTableRow(lines[i + 1]) && !isMdTableSep(lines[i + 1])) i += 1;
        i += 1;                                    // 구분선까지 요약에 포함
        seen += 1;
        continue;
      }
      const struct = !blank && (/^\s{0,3}#{1,6}\s+/.test(line) || /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line));
      if (struct && seen >= 2) { cut = i; break; }
      if (!blank) seen += 1;
      if (seen >= SUMMARY_MAX_LINES) { cut = i + 1; break; }
    }
    if (cut >= lines.length) return null;
    const head = lines.slice(0, cut).join('\n').trim();
    const tail = lines.slice(cut).join('\n').trim();
    if (!head || !tail) return null;
    return { head, tail, restLines: tail.split('\n').filter((l) => l.trim() !== '').length };
  }

  /* ---------- 복사용 텍스트(다른 AI에 붙여넣기) ---------- */
  function boardUrl() {
    return location.origin + location.pathname;
  }

  async function copyText(text, okMsg) {
    try {
      await navigator.clipboard.writeText(text);
      toast(okMsg);
      return true;
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.left = '0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
      document.body.removeChild(ta);
      if (ok) { toast(okMsg); return true; }
      window.prompt('아래 내용을 직접 복사하세요 (Ctrl+C)', text);
      return false;
    }
  }

  function buildPostMd(p, comments, opts) {
    const o = opts || {};
    const out = [];
    out.push(o.heading ? `## [${canonicalCategory(p.category)}] ${p.title}` : `[${canonicalCategory(p.category)}] ${p.title}`);
    const meta = [`작성자 ${p.author}`, fmtFull(p.created_at)];
    if (p.is_pinned) meta.push('📌 고정');
    out.push(meta.join(' · '));
    const flags = [];
    if (p.status) flags.push(`상태 ${p.status}`);
    if (p.priority) flags.push(`중요도 ${p.priority}`);
    if (p.owner) flags.push(`담당 ${p.owner}`);
    if (p.due_date) flags.push(`기한 ${String(p.due_date).slice(0, 10)}${p.status !== '완료' ? ` (${dueLabel(p.due_date)})` : ''}`);
    if (flags.length) out.push(flags.join(' · '));
    out.push(`링크: ${boardUrl()}#/p/${p.id}`);
    out.push('');
    out.push(String(p.content || '').trim() || '(내용 없음)');
    const cs = comments || [];
    if (cs.length) {
      out.push('');
      out.push(`--- 댓글 ${cs.length}건 ---`);
      cs.forEach((c) => {
        const body = String(c.content || '').trim().replace(/\n/g, '\n  ');
        out.push(`- ${c.author} (${fmtFull(c.created_at)}): ${body}`);
      });
    }
    return out.join('\n');
  }

  async function copyPostMd() {
    if (!state.post) return;
    await copyText(buildPostMd(state.post, state.comments), '글과 댓글을 마크다운으로 복사했습니다.');
  }

  let toastTimer = null;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
  }

  function syncTopSearch() {
    const el = $('#top-search-input');
    if (!el) return;
    const val = state.view === 'list' ? (state.q || '') : '';
    if (el.value !== val) el.value = val;
  }

  /* 2026-12-07 종훈 님 확정: 큰 알약 검색창은 헤더 돋보기(🔍)로 접어 두고, 눌렀을 때만 펼친다.
     2026-12-07 (2): 월간(#/monthly)도 같은 상단 기본틀을 쓴다 — 검색창도 다른 화면과 같게 접어 둔다. */
  function syncSearchStrip() {
    const strip = $('#top-search-strip');
    const btn = $('#btn-search-toggle');
    const board = $('#screen-board');
    const boardOn = !!(board && !board.hidden);
    const editing = state.view === 'write';
    const open = boardOn && (state.searchOpen && !editing);
    if (strip) strip.hidden = !open;
    if (btn) {
      btn.hidden = !boardOn || editing;
      btn.setAttribute('aria-expanded', String(!!state.searchOpen && !editing));
      btn.setAttribute('aria-label', state.searchOpen ? '검색 접기' : '검색 열기');
    }
  }

  function setSearchOpen(open) {
    state.searchOpen = !!open;
    syncSearchStrip();
    if (state.searchOpen) {
      const inp = $('#top-search-input');
      if (inp) setTimeout(() => inp.focus(), 30);
    }
  }

  function showScreen(id) {
    ['#screen-login', '#screen-setup', '#screen-denied', '#screen-board'].forEach((s) => {
      $(s).hidden = s !== id;
    });
    $('#topbar-user').hidden = !state.session;
    const writeBtn = $('#btn-write');
    if (writeBtn) writeBtn.hidden = id !== '#screen-board';
    syncMenuOrg();
    if (!state.session) setMenu(false);
    syncNav();
    syncSearchStrip();
    syncTopSearch();
  }

  /* ---------- 칩 메뉴판 (2026-11-28 종훈 님 요청: 펨코 모바일 스타일 상단 개편) ----------
     · 대시보드(#/)는 칩이 펼쳐진 상태, 안쪽 화면은 접힌 상태 + `메뉴 ▾` 토글로 펼친다.
     · 칩 줄은 flex-wrap 이라 `중고관리`·`월간예스통신` 같은 칸을 나중에 더해도 줄바꿈으로 늘어난다. */
  function navLabel() {
    if (state.view === 'list') {
      if (state.q) return `검색 · ${state.q}`;
      return state.category === ALL ? '전체 글' : state.category;
    }
    if (state.view === 'archive') return '자료실';
    if (state.view === 'lines') return '회선';
    if (state.view === 'customers') return '고객관리';
    if (state.view === 'issues') return '후속관리';
    if (state.view === 'monthly') return '월간';
    if (state.view === 'org') return '조직도';
    if (state.view === 'detail') return '글 읽기';
    if (state.view === 'write') return '글쓰기';
    /* 홈(#/) — 지금 보고 있는 탭 이름 (2026-12-07 5탭) */
    const ht = HOME_TABS.includes(state.homeTab) ? state.homeTab : 'all';
    return (PP_TABS.find((t) => t.key === ht) || { label: '전체' }).label;
  }

  function setNav(open) {
    state.navOpen = !!open;
    const nav = $('#tabs');
    if (!nav) return;
    nav.classList.toggle('is-open', state.navOpen);
    const body = $('#tabs-body');
    if (body) body.hidden = !state.navOpen;
    const btn = $('#btn-nav-toggle');
    if (btn) btn.setAttribute('aria-expanded', state.navOpen ? 'true' : 'false');
    const k = $('#nav-toggle-label');
    if (k) k.textContent = state.navOpen ? '접기' : '메뉴';
    const cur = $('#nav-current');
    if (cur) cur.textContent = state.navOpen ? '빠른 메뉴' : navLabel();
  }

  function syncNav() {
    const nav = $('#tabs');
    if (!nav) return;
    const board = $('#screen-board');
    const boardOn = !!(board && !board.hidden);
    const hide = !boardOn || state.view === 'write';
    nav.hidden = hide;
    if (hide) { setNav(false); }
    /* 월간 화면: `월간` 줄과 `최신 확인·월 선택` 줄을 한 줄로 쓴다 (2026-12-04) */
    syncMonthlyNav(state.view === 'monthly' && !hide);
    syncSearchStrip();
    if (hide) return;
    /* 2026-12-06: 전체 글 목록에서도 네이버식 탭 줄을 펼쳐 둔다(말머리 탭이 바로 보이게)
       2026-12-07: 월간도 상단 기본틀(5×2 그리드 + 소제목 탭)을 펼쳐 둔다 */
    setNav(state.view === 'dashboard' || state.view === 'list' || state.view === 'monthly' ||
      state.view === 'archive' || state.view === 'lines' || state.view === 'issues' || state.view === 'customers');
  }

  /* 월간 화면 전용 상단 바 조각 — 연월 선택기(`‹ 2026-12 ›`) 자리만 보이거나 숨긴다.
     안쪽 내용은 monthly-view.js 가 자기 자료에 맞춰 그린다.
     2026-12-07 지시: `● 실시간` 배지는 없앴다 — 연월 선택기만 남긴다. */
  function syncMonthlyNav(on) {
    const nav = $('#tabs');
    if (nav) nav.classList.toggle('is-monthly', !!on);
    /* 2026-12-06: 월간 화면은 예전 바탕색(#f4f6fa)을 그대로 쓴다 — 게시판만 흰 바탕으로 바뀌었다 */
    document.body.classList.toggle('is-monthly-view', !!on);
    const mo = $('#nav-month');
    if (mo) {
      mo.hidden = !on;
      if (!on) mo.innerHTML = '';
    }
    /* 지난 달 `이번 달로` 얇은 줄(폰) — 월간을 떠나면 비운다 (2026-12-07) */
    const tl = $('#nav-month-today');
    if (tl && !on) { tl.hidden = true; tl.innerHTML = ''; }
  }

  /* ☰ 메뉴의 `조직도` 항목 — 지금 조직도 화면이면 눌린(현재 위치) 모양으로 둔다 (2026-12-06) */
  function syncMenuOrg() {
    const btn = $('#menu-org');
    if (!btn) return;
    const on = state.view === 'org' && !$('#screen-board').hidden;
    btn.setAttribute('aria-current', on ? 'page' : 'false');
  }

  function showView(v) {
    state.view = v;
    $('#view-dashboard').hidden = v !== 'dashboard';
    $('#view-list').hidden = v !== 'list';
    $('#view-archive').hidden = v !== 'archive';
    const linesView = $('#view-lines');
    if (linesView) linesView.hidden = v !== 'lines';
    const custView = $('#view-customers');
    if (custView) custView.hidden = v !== 'customers';
    if (v !== 'customers' && cust) cust.close();
    const issView = $('#view-issues');
    if (issView) issView.hidden = v !== 'issues';
    const monView = $('#view-monthly');
    if (monView) monView.hidden = v !== 'monthly';
    const orgView = $('#view-org');
    if (orgView) orgView.hidden = v !== 'org';
    $('#view-detail').hidden = v !== 'detail';
    $('#view-write').hidden = v !== 'write';
    /* 2026-12-07: 목록(#/list)의 제목 줄만 숨긴다 — 홈(#/)에도 같은 클래스의 줄이 있어
       `$('.board-toolbar')`로 잡으면 홈의 글 수·모두 읽음 줄까지 함께 숨는다 */
    const bar = $('#view-list .board-toolbar');
    if (bar) bar.hidden = v !== 'list';
    syncNav();
    syncMenuOrg();
    if (v === 'list' && state.loaded) {
      renderBoardTitle();
    }
    buildTabs();
    syncTopSearch();
    window.scrollTo(0, 0);
  }

  /* ---------- 오류 판별 ---------- */
  function errText(err) {
    if (!err) return '';
    return [err.code, err.message, err.details, err.hint].filter(Boolean).join(' | ');
  }

  function isSetupError(err) {
    const code = (err && err.code) || '';
    if (['42P01', '42883', 'PGRST205', 'PGRST202'].includes(code)) return true;
    return /does not exist|schema cache|Could not find the (table|function)|relation .* does not exist/i.test(errText(err));
  }

  function isAuthError(err) {
    const code = (err && err.code) || '';
    const msg = errText(err);
    return code === 'PGRST301' || /JWT expired|invalid JWT|Invalid authentication credentials|jwt/i.test(msg);
  }

  /* ---------- 로그인/멤버십 ---------- */
  function mapAuthError(err) {
    const msg = (err && err.message) || '';
    if (/Invalid login credentials/i.test(msg)) return '이메일 또는 비밀번호가 맞지 않습니다.';
    if (/Email not confirmed/i.test(msg)) return '이메일 인증이 아직 안 됐습니다. Supabase Authentication → Users에서 이 계정을 확인(Auto Confirm)해 주세요.';
    if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) return '서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.';
    if (/rate limit|Too many/i.test(msg)) return '로그인 시도가 너무 많습니다. 잠시 뒤에 다시 해 주세요.';
    return msg || '로그인하지 못했습니다.';
  }

  async function checkMembership() {
    const { data, error } = await db.rpc('ai_board_whoami');
    if (error) {
      state.member = false; resetTileCounts();
      $('#setup-error-detail').textContent = errText(error);
      showScreen('#screen-setup');
      return false;
    }
    const row = Array.isArray(data) ? data[0] : data;
    state.member = !!(row && row.is_member);
    if (!state.member) {
      const email = (row && row.email) || state.email;
      showDenied(email);
      return false;
    }
    return true;
  }

  function showDenied(email) {
    $('#denied-email').textContent = email || '(이메일 없음)';
    const safe = String(email || '').replace(/'/g, "''");
    $('#denied-sql').textContent =
      `insert into public.ai_board_members (email)\nvalues (lower('${safe}'))\non conflict (email) do nothing;`;
    showScreen('#screen-denied');
  }

  async function enter(session) {
    if (!session || (state.session && state.session.user?.id !== session.user?.id)) clearCustomerSession();
    state.session = session || null;
    if (!session) {
      state.member = false; resetTileCounts();
      $('#who-email').textContent = '';
      showScreen('#screen-login');
      setTimeout(() => $('#login-email') && $('#login-email').focus(), 60);
      return;
    }
    state.email = session.user && session.user.email ? session.user.email : '';
    $('#who-email').textContent = state.email;
    syncMenu();
    /* 2026-12-09 속도: 멤버 확인(whoami)을 기다리지 않고 화면·자료 읽기를 동시에 시작한다.
       멤버가 아니면 확인이 끝나는 즉시 거부 화면으로 바뀌고, 자료는 DB 권한(RLS)이 막는다. */
    state.member = true;   /* 임시 통과: 확인이 거부·오류면 checkMembership 이 곧바로 false 로 돌린다 */
    const memberP = checkMembership();
    showScreen('#screen-board');
    syncNav();
    buildTabs();
    fillSelects();
    route();
    const ok = await memberP;
    if (!ok) return;
  }

  /* ---------- 목록 ---------- */
  /* 2026-12-07 종훈 님 요청: 뽐뿌(PPOMPPU) 모바일 스타일
     대시보드·전체 글에서는 ① 5열×2행 아이콘 그리드 ② 세로 구분선이 있는 말머리 탭 바를 쓰고,
     자료실·회선·일정처럼 안쪽 화면에서는 기존 칩 메뉴판을 그대로 쓴다(접힘 상태).
     그리드 아이콘은 모두 24px 모노톤 라인 SVG — 색은 CSS(currentColor)가 정한다. */
  const PP_ICONS = {
    list: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    archive: '<path d="M2 7V5a1 1 0 0 1 1-1h6l2.5 3H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7Z"/><path d="M2 10h20"/>',
    signal: '<path d="M5 8 11 2h6a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2Z"/><rect x="8.5" y="10" width="7" height="8" rx="1.4"/><path d="M12 10v8M9 14h6"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3.2v3.6M16 3.2v3.6"/><path d="m9 14 2 2 4-4"/>',
    chart: '<path d="M3 3v17h18M7 16v-5m5 5V5m5 11V8" stroke-width="2.1"/>',
    briefcase: '<rect x="3" y="7.5" width="18" height="12" rx="2"/><path d="M8.5 7.5V5.5h7v2M3 12.5h18"/>',
    /* 2026-12-29 고객관리 — 고객 카드(명부). #636 뮤즈: 옆 고객예약(사람+시계)과 헷갈려서 카드 모양으로 */
    idcard: '<rect x="2.8" y="5" width="18.4" height="14" rx="2.2"/><circle cx="8.6" cy="10.6" r="2.2"/><path d="M5.4 16.2a3.4 3.4 0 0 1 6.4 0M14 10h4.4M14 13.4h3"/>',
    users: '<circle cx="9" cy="8" r="3.4"/><path d="M2.8 19.5a6.2 6.2 0 0 1 12.4 0"/><path d="M15.6 4.9a3.3 3.3 0 0 1 0 6.3M17.6 13.6a6 6 0 0 1 3.6 5.9"/>',
    user: '<circle cx="9" cy="7.5" r="3.6"/><path d="M2 20a7 7 0 0 1 9-6.7"/><circle cx="17.3" cy="16.3" r="5.1"/><path d="M17.3 13.6v3l1.8 1"/>',
    receipt: '<rect x="4" y="4.5" width="16" height="17" rx="2.5"/><rect x="8" y="2" width="8" height="5" rx="1.6" fill="white"/><path d="m8 13 3 3 5-5"/>',
    doc: '<path d="M6.5 3.5h7l4 4v13h-11z"/><path d="M13.5 3.5v4h4M9.5 12h5M9.5 15.5h5"/>',
    report: '<path d="M6 3h8l5 5v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm8 0v5h5"/><path d="m8 16 3-3 2 1 3-3"/>',
    box: '<path d="M12 3.2 3.8 7.4v9.2L12 20.8l8.2-4.2V7.4z"/><path d="M3.8 7.4 12 11.7l8.2-4.3M12 11.7v9.1"/>',
    news: '<path d="M3.5 5.5h12.5v13H4.8a1.3 1.3 0 0 1-1.3-1.3z"/><path d="M16 8.5h3.2a1.3 1.3 0 0 1 1.3 1.3v7.4a1.3 1.3 0 0 1-1.3 1.3H3.5"/><path d="M6.8 8.8h6M6.8 12h6M6.8 15.2h4"/>',
    blog: '<path d="M4 20h4.2L20 8.2a2.3 2.3 0 0 0-3.2-3.2L5 16.8V20z"/><path d="M14.6 6.4l3.2 3.2M4 20h16"/>'
  };
  /* 2026-12-07 종훈 님 확정: 윗줄 `자료실·회선·일정·월간·뉴스` / 아랫줄 `업무·고객예약·일일보고·블로그·리포트`.
     그리드의 `전체 글`은 아래 `전체` 탭과 겹쳐서 빼고, 그 자리에 `사입`을 넣었다가
     2026-12-07 두 번째 확정으로 `사입` → `뉴스` 로 바꿨다(사입 글은 `일일보고` 화면에 합침).
     2026-12-08 1안 확정: 아랫줄 넷째칸 `정책` → `블로그`(정책은 말머리 선택으로 내림).
     2026-12-18 종훈 님 확정: `일정` → `후속관리` 이름 변경,
       윗줄 `자료실 · 회선 · 고객예약 · 후속관리 · 월간` / 아랫줄 `업무 · 뉴스 · 일일보고 · 블로그 · 리포트`. */
  const PP_GRID = [
    { key: 'archive', label: '자료실', icon: 'archive' },
    /* 2026-12-29 종훈 님: 회선은 홈 탭 줄(전체·방문·최근·결정 옆)로 옮기고, 비는 자리에 `고객관리`(제로노트 실자료 조회 — 12-30 실자료 전환) */
    { key: 'customers', label: '고객관리', icon: 'idcard' },
    { key: '고객예약', label: '고객예약', icon: 'user' },
    { key: 'issues', label: '후속관리', icon: 'calendar' },
    { key: 'monthly', label: '월간', icon: 'chart' },
    { key: '업무', label: '업무', icon: 'briefcase' },
    { key: '뉴스', label: '뉴스', icon: 'news' },
    { key: '일일보고', label: '일일보고', icon: 'receipt' },
    /* 2026-12-08 종훈 님 1안 확정: 최근 글이 1건뿐인 `정책` 타일을 탭 옆 말머리 선택으로 내리고
       그 자리에 `블로그` 독립 섹션을 놓았다(그리드는 5×2 그대로). `정책` 화면(#/c/정책)은 그대로 열린다. */
    { key: 'SNS', label: 'SNS', icon: 'blog' },
    { key: '리포트', label: '리포트', icon: 'report' }
  ];

  /* 뽐뿌식 홈 탭 — 아래 말머리 11칸 탭 바를 대신한다 (2026-12-07 종훈 님 확정, 2026-12-26 `방문예정` 추가로 6탭).
     · 전체 — 작성순 · 결정필요 — 상태 결정필요만
     · 최근활동 — 글·댓글·수정순 · 오늘매장 — 오늘 올라왔거나 아직 안 끝난 매장 글
     · 방문예정 — 날짜가 정해진 개통 전·중고 내방 예정만 D-day 순(단순 문의·상담은 안 띄운다)
     · 개발 — 개발 말머리
     그리드에 없는 `세무·개인·정책·견적서`는 탭 옆 말머리 선택(select)으로 빠짐없이 고를 수 있다. */
  const PP_TABS = [
    { key: 'all', label: '전체' },
    { key: 'visit', label: '방문' },
    { key: 'new', label: '최근' },
    { key: 'decide', label: '결정' },
    /* 2026-12-29 종훈 님: 그리드에서 뺀 `회선`을 홈 탭 옆에 — 글 거르기가 아니라 회선 화면(#/lines)을 연다 */
    { key: 'lines', label: '회선', go: true }
  ];
  const HOME_TABS = PP_TABS.filter((t) => !t.go).map((t) => t.key);
  const HOME_ROW_MAX = 60;   /* 결정 요청 본문 미리보기 상한 */

  /* 그리드 타일의 지금 자리 — `전체 글` 타일은 없어졌고, 목록의 `전체` 탭이 그 자리를 알린다 */
  function ppOn(key) {
    if (key === 'archive' || key === 'lines' || key === 'issues' || key === 'monthly' || key === 'customers') return state.view === key;
    return state.view === 'list' && state.category === key;
  }

  /* 5탭 중 지금 자리 — 홈에서는 홈 탭, 목록(#/list)에서는 기존 상태·정렬과 맞춘다. */
  function ppTabOn(key) {
    if (key === 'lines') return state.view === 'lines';
    if (state.view === 'dashboard') return (HOME_TABS.includes(state.homeTab) ? state.homeTab : 'all') === key;
    if (state.view === 'list') {
      if (key === 'decide') return state.listFilter === '결정필요' && state.listSort !== 'new';
      if (key === 'new') return state.listSort === 'new';
      if (key === 'all') return !(state.listFilter === '결정필요' || state.listSort === 'new');
      return false;
    }
    return key === 'all';
  }

  /* 소제목 탭 줄 — 회선·일정 필터와 같은 모양(밑줄 탭 + 글 수) */
  function renderSubcatRow(defs) {
    const box = $('#subcat-filters');
    if (!box) return;
    const labels = ['전체'].concat(defs.map((d) => d.label), [SUB_ETC]);
    const counts = state.subcatCounts || null;
    box.innerHTML = labels.map((l) => {
      const on = state.subcat === l;
      const n = counts && typeof counts[l] === 'number' ? `<span class="ln-n">${counts[l]}</span>` : '';
      return `<button type="button" class="ln-filter${on ? ' active' : ''}" data-subcat="${esc(l)}" aria-pressed="${on}" aria-selected="${on}" role="tab">${esc(l)} ${n}</button>`;
    }).join('');
    renderSubcatHint(box, counts);
  }
  /* 2026-12-27 뮤즈 #565 909 ②, 종훈 '셋 다 고쳐 줘': 블로그 탭 숫자를 더하면 전체보다 많아 헷갈린다(예: 111 vs 97).
     까닭은 세 블로그가 함께 든 글(글감 추천 등)이 탭마다 한 번씩 세지기 때문 — 탭에서 빠지면 그 블로그 글을 못 찾으니 세는 법은 그대로 두고,
     탭 아래 한 줄로 몇 건이 겹치는지, 상태 필터가 켜져 있으면 그 필터 기준 숫자라는 걸 적는다. 블로그 메뉴만. */
  function renderSubcatHint(box, counts) {
    let hint = $('#subcat-hint');
    /* 2026-12-28 뮤즈 #593: 리포트도 같은 까닭(제목에 세금·정산 낱말이 함께 든 글이 두 탭에 세짐 — 4+16+9+1+6=36 vs 전체 32)이라 같은 한 줄을 띄운다 */
    const cat = canonicalCategory(state.category);
    const blog = cat === 'SNS';
    const hinted = blog || cat === '리포트';
    const multi = counts && counts._multi ? counts._multi : 0;
    const f = state.listFilter && state.listFilter !== 'all' ? LIST_FILTERS.find((x) => x.key === state.listFilter) : null;
    const parts = [];
    if (hinted && multi) parts.push(`${blog ? '여러 곳' : '두 탭'}에 걸친 글 ${multi}건은 탭마다 한 번씩 세서, 탭 숫자를 더하면 전체보다 많아`);
    if (hinted && f) parts.push(`지금 숫자는 '${f.label}' 필터 기준이야`);
    if (!parts.length) { if (hint) hint.hidden = true; return; }
    if (!hint) {
      hint = document.createElement('p');
      hint.id = 'subcat-hint';
      hint.className = 'subcat-hint';
      box.insertAdjacentElement('afterend', hint);
    }
    hint.textContent = parts.join(' · ');
    hint.hidden = false;
  }

  // 기존 분류값·원문은 유지한다. 상담/견적과 개통 뒤 지원 업무가 같은 표에 들어 있던 건도 처리한다.
  const taskKey = s => String(s || '').normalize('NFKC').replace(/[\s·ㆍ/()_\-]+/g,'');
  const POST_TASK = /개통후|사후관리|비용지원|지원비용|지원금지급|요금지원|요금수납|요금납부|요금제(?:변경|하향|상향|유지)|(?:부가(?:서비스)?|보험)(?:삭제|해지|해제|취소|정리|유지|변경)|(?:선약|선택약정)(?:종료|만료)|할인등록|명의변경|정지|수리|만료안내/;
  const PRE_TASK = /개통전|개통예약|조건개통|개통조건|단순문의|견적|상담|입고대기|재연락|연락예약|방문|내방|기기확보/;
  const NO_VISIT = /비대면|미방문|취소|(?:방문|내방)(?:없|미정|불가|예정없)|택배|보류|연기|예약부도|노쇼/;
  function isStoreVisit(i) {
    if (i.category !== '고객예약') return false;
    const task = taskKey(i.task_type), title = taskKey(i.title);
    return /내방|방문/.test(task + title) && !NO_VISIT.test(task + title)
      && !(/연락|전화|문자|콜백/.test(task) && !/내방|방문/.test(task));
  }
  function issueIsPreOpen(i) {
    if (!i || i.category !== '고객예약') return false;
    const kind = taskKey(i.task_type), title = taskKey(i.title);
    const text = !kind || kind === '기타' ? title : kind;
    // 2026-12-28 종훈: 제목·메모에 '개통 완료'가 적혀 있으면 무조건 개통 후 → 후속관리 (아래 '문의' 규칙보다 먼저)
    if (/개통완료/.test(title + taskKey(i.next_action))) return false;
    if (/개통전|^(?:단순문의|견적|조건개통)/.test(text)) return true;
    if (/개통후|사후관리/.test(text)) return false;
    // 2026-12-28 종훈: 제목에 '문의'가 있으면 종류(명의변경·요금제 변경 등)와 상관없이 개통 전 → 고객예약. '상담'은 안 넣음.
    if (/문의/.test(title) && !/개통후|사후관리/.test(title)) return true;
    if (/^(?:개통|기기|중고|재연락|방문예약|내방예약|상담|기변|입고대기|번호이동|개통상담)$/.test(kind)) return true;
    if (POST_TASK.test(text)) return false;
    if (PRE_TASK.test(text)) return true;
    if (!kind || kind === '기타') return /개통예정|번호이동|신규개통|(?:전화|문자|연락)예약/.test(title);
    if (/^(?:요금제|부가서비스|부가|보험|비용보전|요금변경|사후지원)$/.test(kind)) return false;
    if (POST_TASK.test(title)) return false;
    return /개통|신규|번호이동|기변|기기|단말|입고|조건|중고|문의|연락|콜백|방문|내방|견적|상담/.test(kind+title);
  }
  /* 2026-12-28: 다른 AI가 고객예약 글로 옮기면서 is_active=false로 꺼 둔 건(상태는 완료 아님)은 후속관리에 안 보인다.
     예전엔 상태만 봐서 꺼 둔 건도 계속 떠 있었다(은행동 건 #534). DB 값은 그대로. */
  function issueIsParked(i) { return !!i && i.is_active === false && !issueIsDone(i); }
  /* 후속관리 화면에서는 분류값 '고객예약'을 '고객 후속'으로 보여 준다(개통 후 고객 일). DB 값은 그대로. */
  const ISSUE_CAT_LABEL = { '고객예약': '고객 후속' };
  function issueCatLabel(c) { return ISSUE_CAT_LABEL[c] || c || '기타'; }
  function countToday(rows, day) {
    const active = rows.filter(i => !issueIsDone(i) && issueWhen(i) === day);
    return { issues: active.filter(i => !issueIsPreOpen(i) && !issueIsParked(i)).length };
  }
  const tileHints = { issues: '오늘 미완료 후속관리', 고객예약: '오늘 남은 방문 예약', 업무: '오늘 마감 및 기한 초과 업무' };
  let tileCounts = {}, tileStamp = 0, tileEpoch = 0, tileDay = '';
  const TILE_POLL_MS = 5 * 60 * 1000;
  function resetTileCounts() {
    tileEpoch++;
    tileStamp = 0;
    tileCounts = {};
    paintTileCounts();
  }
  function paintTileCounts() {
    $$('#nav-grid .pp-tile').forEach(button => {
      const key = button.dataset.nav;
      if (!Object.hasOwn(tileHints, key)) return;
      const count = tileCounts[key];
      const badge = button.querySelector('.pp-count');
      if (!badge) return;
      badge.hidden = !(count > 0);
      badge.textContent = count > 99 ? '99+' : count > 0 ? String(count) : '';
      /* 2027-01-01 뮤즈 #708-1: 고객예약 숫자는 '오늘 방문'이라고 글자로 붙여, 새 글 점(숫자 없는 점)과 헷갈리지 않게 */
      badge.classList.toggle('is-visit', key === '고객예약' && count > 0);
      if (key === '고객예약' && count > 0) badge.textContent = '방문 ' + badge.textContent;
      const hint = tileHints[key] + (count == null ? ' · 집계 전' : ' ' + count + '건');
      button.title = hint;
      button.setAttribute('aria-label', key === 'issues' ? hint : key + ' · ' + hint);
    });
    const link = $('#visit-shortcut');
    if (link) {
      /* 2026-12-24 #503: 방문 예약(개통 전)은 이제 고객예약 화면 '진행 중' 안에 보이므로 후속관리로 보내는 링크는 끈다 */
      link.hidden = true;
      link.textContent = '';
    }
    paintTileDots();
  }
  /* ---------- 2026-12-26 추가 지시: 그리드 10칸 `새 글` 작은 점 ----------
     숫자 배지(고객예약·후속관리·업무)가 켜져 있으면 숫자만 두고, 그 외 타일은
     말머리별 최신 글(작성·수정) 시각이 마지막 열람 시각(`yes_board_tile_seen`)보다 크면
     우상단에 작은 점 하나를 켠다. 타일을 누르면 그 시각으로 즉시 갱신해 점을 끈다. */
  const TILE_SEEN_KEY = 'yes_board_tile_seen';
  const TILE_POST_MATCH = {
    '업무': (p) => canonicalCategory(p.category) === '업무',
    '뉴스': (p) => canonicalCategory(p.category) === '뉴스',
    '일일보고': (p) => ['일일보고', '사입'].includes(canonicalCategory(p.category)),
    'SNS': (p) => canonicalCategory(p.category) === 'SNS',
    '리포트': (p) => canonicalCategory(p.category) === '리포트',
    '자료실': (p) => isArchivePost(p),
    '고객예약': (p) => canonicalCategory(p.category) === '고객예약'
  };
  let tileSeen = null;
  function loadTileSeen() {
    if (tileSeen) return tileSeen;
    tileSeen = {};
    if (!DEMO) {
      try {
        const d = JSON.parse(localStorage.getItem(TILE_SEEN_KEY) || 'null');
        if (d && typeof d === 'object') tileSeen = d;
      } catch (_) { tileSeen = {}; }
    }
    return tileSeen;
  }
  /* 저장값이 없는 타일(첫 접속)은 오늘 0시(KST)를 기준으로 둔다 — 오늘 올라온 글이 있는 타일만 점을 켜서 10칸 도배를 막는다. */
  function tileSeenAt(key) {
    const saved = Number(loadTileSeen()[key]);
    if (Number.isFinite(saved) && saved > 0) return saved;
    const t = Date.parse(todayKstYmd() + 'T00:00:00+09:00');
    return Number.isFinite(t) ? t : Date.now();
  }
  function tileLatestMap(posts) {
    const map = {};
    Object.keys(TILE_POST_MATCH).forEach((k) => { map[k] = 0; });
    (posts || []).forEach((p) => {
      if (!p) return;
      const t = postStamp(p);
      Object.keys(TILE_POST_MATCH).forEach((k) => {
        if (t > map[k] && TILE_POST_MATCH[k](p)) map[k] = t;
      });
    });
    return map;
  }
  function paintTileDots() {
    const grid = $('#nav-grid');
    if (!grid) return;
    const latest = tileLatestMap((state.dash && state.dash.posts) || []);
    $$('#nav-grid .pp-tile').forEach((button) => {
      const key = button.dataset.nav;
      const dot = button.querySelector('.pp-tile-dot');
      if (!dot) return;
      const hasNew = Object.hasOwn(TILE_POST_MATCH, key) && latest[key] > tileSeenAt(key);
      const numbered = tileCounts[key] > 0;
      dot.hidden = !(hasNew && !numbered);
    });
  }
  function markTileSeen(key) {
    if (!Object.hasOwn(TILE_POST_MATCH, key)) return;
    const seen = loadTileSeen();
    seen[key] = Date.now();
    if (!DEMO) { try { localStorage.setItem(TILE_SEEN_KEY, JSON.stringify(seen)); } catch (_) {} }
    paintTileDots();
  }
  async function refreshTileCounts(force = false) {
    if (!state.member || !state.session || !db || DEMO || document.hidden || $('#nav-grid')?.hidden) return;
    const day = todayKstYmd();
    if (tileDay !== day) { resetTileCounts(); tileDay = day; }
    /* 2026-12-19 최적화: 1분마다 세던 걸 5분으로 — 돌아올 때·저장한 뒤에는 force로 바로 센다 */
    if (!force && Date.now() - tileStamp < TILE_POLL_MS - 5000) return;
    const epoch = ++tileEpoch;
    tileStamp = Date.now();
    const start = new Date(day + 'T00:00:00+09:00');
    const end = new Date(start.getTime() + 86400000);
    const [schedule, jobs, bookingData] = await Promise.allSettled([
      db.from('issues').select('category,status,scheduled_at,due_date,task_type,title,is_active,next_action')
        .or(`due_date.eq.${day},and(scheduled_at.gte.${start.toISOString()},scheduled_at.lt.${end.toISOString()})`),
      db.from('ai_board_posts').select('id', { count: 'exact', head: true })
        .eq('category','업무').lte('due_date',day).or('status.is.null,status.not.in.(완료,보류)'),
      fetchVisitExtra()
    ]);
    if (epoch !== tileEpoch || !state.member || todayKstYmd() !== day) return;
    const s = schedule.value, j = jobs.value;
    tileCounts = s && !s.error && Array.isArray(s.data) ? countToday(s.data,day) : {};
    if (j && !j.error) tileCounts.업무 = j.count;
    const v=bookingData.value;
    if (v && !v.incomplete) tileCounts.고객예약 = todayVisits(buildVisitItems(v));
    paintTileCounts();
  }

  function renderPpNav(gridEl, tabEl) {
    gridEl.innerHTML = PP_GRID.map((d) => {
      const on = ppOn(d.key);
      return `<button type="button" class="pp-tile${on ? ' on' : ''}" data-nav="${esc(d.key)}" aria-pressed="${on}">
          <span class="pp-tile-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${PP_ICONS[d.icon] || ''}</svg></span>
          <span class="pp-tile-label">${esc(d.label)}</span>${d.test ? '<span class="pp-tile-test" aria-label="테스트 모드">테스트</span>' : ''}
          <span class="pp-count" hidden aria-hidden="true"></span>
          <span class="pp-tile-dot" hidden aria-hidden="true"></span>
        </button>`;
    }).join('');
    /* 탭 옆 배지 — 결정필요는 미완료 건수, 최근활동은 아직 안 읽은 새 글·새 댓글 건수 (2026-12-07), 방문예정은 날짜 있는 방문 건수 (2026-12-26) */
    const hc = state.homeCounts || {};
    const badgeOf = (key) => {
      if (key === 'decide') return hc.decide ? `<span class="pp-tab-n" title="결정필요 글">${hc.decide > 99 ? '99+' : hc.decide}</span>` : '';
      if (key === 'new') return hc.unread ? `<span class="pp-tab-n is-new" title="아직 안 읽은 새 글·새 댓글">${hc.unread > 99 ? '99+' : hc.unread}</span>` : '';
      if (key === 'visit') return hc.visit ? `<span class="pp-tab-n" title="방문 예정">${hc.visit > 99 ? '99+' : hc.visit}</span>` : '';
      return '';
    };
    tabEl.innerHTML = PP_TABS.map((d) => {
      const on = ppTabOn(d.key);
      /* #636 뮤즈: 회선은 글 거르기가 아니라 다른 화면으로 가는 칸이라 › 를 붙여 구분한다 */
      /* 2026-12-31 #689 뮤즈(종훈 '둘 다 반영'): 메인에서도 회선 챙길 일(지난 일 + 30일 안)이 보이게 옆 탭과 같은 배지 */
      if (d.go) {
        const n = d.key === 'lines' ? (hc.lines || 0) : 0;
        const nb = n ? `<span class="pp-tab-n${hc.linesOver ? ' is-new' : ''}" title="챙길 일 (지난 일 ${hc.linesOver || 0} · 30일 안 ${n - (hc.linesOver || 0)})">${n > 99 ? '99+' : n}</span>` : '';
        return `<button type="button" class="pp-tab is-go${on ? ' on' : ''}" data-nav="${esc(d.key)}" title="${esc(d.label)} 화면으로 이동">${esc(d.label)}${nb}<span class="pp-tab-go" aria-hidden="true">›</span></button>`;
      }
      return `<button type="button" class="pp-tab${on ? ' on' : ''}" data-nav="${esc(d.key)}" role="tab" aria-selected="${on}">${esc(d.label)}${badgeOf(d.key)}</button>`;
    }).join('');
    /* 말머리 선택 — 탭 바 오른쪽. 목록의 지금 말머리를 그대로 보여 준다. */
    const sel = $('#pp-cat');
    if (sel) {
      const cur = state.view === 'list' && state.category !== ALL ? state.category : '';
      sel.innerHTML = '<option value="">말머리</option>' +
        CATEGORIES.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
      sel.value = cur;
      sel.classList.toggle('on', !!cur);
    }
  }

  function buildTabs() {
    /* 대시보드도 '전체 글' 탭을 켜 둔다 — 탭 줄에 선택된 자리가 없으면 비어 보인다 (2026-12-06) */
    const listOn = (state.view === 'list' && state.category === ALL) || state.view === 'dashboard';
    const archOn = state.view === 'archive';
    const linesOn = state.view === 'lines';
    const issOn = state.view === 'issues';
    const monOn = state.view === 'monthly';
    const custOn = state.view === 'customers';
    /* 2026-12-07 (2) 종훈 님 지시: 자료실·회선·일정도 월간과 같은 상단 기본틀을 쓴다 —
       그리드를 그대로 두고, 그 아래 소제목 줄에 그 화면의 탭·필터를 놓는다. */
    const ppList = state.view === 'dashboard' || state.view === 'list';
    const pp = ppList || monOn || archOn || linesOn || issOn || custOn;
    /* 2026-12-07: 모든 화면이 같은 상단 기본틀(5×2 그리드)을 쓰고, 그 아래 줄에 화면별 소제목·필터를 놓는다.
       대시보드·전체 글 = 3탭(전체·결정필요·최근활동) / 월간 = 종합·중고·손익·+입력·관리 /
       자료실·회선·일정 = 그 화면의 탭·필터. 옛 칩 메뉴판(#tabs-main·#tabs-cats)은 이제 쓰지 않는다. */
    const nav = $('#tabs');
    if (nav) {
      nav.classList.toggle('is-pp', pp);
      nav.classList.toggle('has-subrow', archOn || linesOn || issOn || custOn);
    }
    const gridEl = $('#nav-grid');
    const tabEl = $('#pp-tabs');
    const rowEl = $('#pp-navrow');
    /* 2026-12-07: 그리드 말머리 화면(#/c/{말머리})은 회선·일정처럼 그 화면의 소제목 줄만 둔다.
       홈 5탭(전체·결정필요·최근활동·오늘매장·개발)은 홈·전체 글에서만 — 말머리 화면에서는 `전체`가 켜져
       보이는 등 헷갈리고, 소제목 줄과 겹친다. */
    if (rowEl) rowEl.hidden = !ppList || (state.view === 'list' && state.category !== ALL);
    const mRow = $('#nav-month-row');
    if (mRow) mRow.hidden = !monOn;
    const aRow = $('#nav-arch-row');
    if (aRow) aRow.hidden = !archOn;
    const lRow = $('#nav-lines-row');
    if (lRow) lRow.hidden = !linesOn;
    const cRow = $('#nav-cust-row');
    if (cRow) cRow.hidden = !custOn;
    /* 2026-12-18: `+ 후속관리`는 그리드 아래 줄에서 요약 카드 머리로 옮겼다(PC에서 혼자 떠 보이던 것) —
       그래서 여기서 숨길 줄이 없다. */
    /* 2026-12-07: 그리드 말머리 화면(#/c/{말머리})의 소제목 탭 줄 — 설정이 있는 말머리에만 나온다 */
    const subDefs = (state.view === 'list' && state.category !== ALL && !(state.category==='고객예약' && !classic && window.createReservations)) ? subTabDefs(state.category) : null;
    if (nav) nav.classList.toggle('has-subrow', archOn || linesOn || issOn || custOn || !!subDefs);
    const sRow = $('#nav-subcat-row');
    if (sRow) sRow.hidden = !subDefs;
    if (subDefs) renderSubcatRow(subDefs);
    if (gridEl && tabEl) {
      gridEl.hidden = !pp;
      if (pp) { renderPpNav(gridEl, tabEl); paintTileCounts(); refreshTileCounts(); }
    }
    /* 2026-11-28 펨코 스타일: 윗줄 = 큰 기능(진한 강조 칩), 아랫줄 = 말머리(연한 테두리 칩) — 2026-11-29 S27 네이비 */
    const mainParts = [
      { key: 'all', label: '전체 글', on: listOn },
      { key: 'archive', label: '자료실', on: archOn },
      { key: 'lines', label: '회선', on: linesOn },
      { key: 'customers', label: '고객관리', on: custOn },
      { key: 'issues', label: '후속관리', on: issOn },
      { key: 'monthly', label: '월간', on: monOn }
    ].map((d) => `<button type="button" class="chip chip-main${d.on ? ' on' : ''}" data-nav="${d.key}" aria-pressed="${d.on}">${d.label}</button>`);
    const catParts = CATEGORIES.map((c) => {
      const on = state.view === 'list' && state.category === c;
      return `<button type="button" class="chip chip-cat${on ? ' on' : ''}" data-nav="${esc(c)}" aria-pressed="${on}">${esc(c)}</button>`;
    });
    const mainEl = $('#tabs-main');
    const catEl = $('#tabs-cats');
    if (mainEl && catEl) {
      mainEl.hidden = pp;
      catEl.hidden = pp;
      mainEl.innerHTML = mainParts.join('');
      catEl.innerHTML = catParts.join('');
    } else {
      $('#tabs').innerHTML = mainParts.concat(catParts).join('');
    }
    const cur = $('#nav-current');
    if (cur) cur.textContent = state.navOpen ? '빠른 메뉴' : navLabel();
  }

  /* 옛 이름(이지실버·예스통신·예스총괄)으로 쓴 글을 수정할 때: 선택지에 그 이름이 없으면
     임시 option을 넣어 값이 지워지거나 다른 이름으로 바뀌지 않게 한다. */
  function ensureAuthorOption(name) {
    if (!name || AUTHORS.includes(name)) return;
    ['#write-author', '#comment-author', '#write-owner'].forEach((sel) => {
      const el = $(sel);
      if (!el || Array.from(el.options).some((o) => o.value === name)) return;
      el.insertAdjacentHTML('beforeend', `<option value="${esc(name)}">${esc(name)} (구 이름)</option>`);
    });
  }

  function fillSelects() {
    const catOpts = CATEGORIES.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
    const authorOpts = AUTHORS.map((a) => `<option value="${esc(a)}">${esc(a)}</option>`).join('');
    $('#write-category').innerHTML = catOpts;
    $('#write-author').innerHTML = authorOpts;
    $('#comment-author').innerHTML = authorOpts;
    $('#write-owner').innerHTML = '<option value="">없음</option>' + authorOpts;
    const saved = preferredAuthor();
    if (saved && AUTHORS.includes(saved)) {
      $('#write-author').value = saved;
      $('#comment-author').value = saved;
    }
  }

  /* ☰ 메뉴 — 로그인 계정 · 기본 작성자 · 로그아웃 (2026-11-28) */
  function setMenu(open) {
    const panel = $('#top-menu');
    const btn = $('#btn-menu');
    if (!panel || !btn) return;
    panel.hidden = !open;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function syncMenu() {
    const email = $('#menu-email');
    if (email) email.textContent = state.email || '(계정 없음)';
    const sel = $('#default-author');
    if (!sel) return;
    if (!sel.options.length) {
      sel.innerHTML = '<option value="">설정 안 함 (최근 사용 이름)</option>' +
        AUTHORS.map((a) => `<option value="${esc(a)}">${esc(a)}</option>`).join('');
    }
    sel.value = defaultAuthor();
  }

  function sanitizeTerm(t) {
    return String(t || '').trim().replace(/[,()*%\\"]/g, ' ').replace(/\s+/g, ' ').slice(0, 60);
  }

  /* 목록 조회 한 벌 — 화면 아래 필터·검색을 그대로 적용한다 */
  function listFilterQuery(select, opts, skipCategory) {
    let query = db.from('ai_board_posts').select(select, opts || {});
    if (!skipCategory && state.category !== ALL) {
      /* 옛 말머리로 저장된 글도 지금 말머리 목록에 함께 보인다 — `일일보고`를 고르면 옛 `결산` 글도 */
      const aliases = CATEGORY_ALIASES[state.category];
      query = aliases && aliases.length ? query.in('category', [state.category].concat(aliases)) : query.eq('category', state.category);
    }
    /* 상태·담당 빠른 필터 — 담당은 `owner:종훈` 형태 */
    if (state.listFilter.startsWith('owner:')) query = query.eq('owner', state.listFilter.slice(6));
    else if (state.listFilter && state.listFilter !== 'all') query = query.eq('status', state.listFilter);
    const term = sanitizeTerm(state.q);
    if (term) query = query.or(`title.ilike.*${term}*,content.ilike.*${term}*`);
    return query;
  }

  /* 최근 활동순은 댓글 시각으로 정렬해야 해서, 글을 한 번에 받아 브라우저에서 줄을 세운 뒤 잘라 낸다.
     400건까지 한 번에 받고, 그보다 많아지면 뒤쪽은 작성순으로 이어 붙인다(지금 게시판은 100건 안팎). */
  const LIST_SELECT = 'id,category,author,title,is_pinned,created_at,user_id,status,priority,owner,due_date';
  const LIST_ACT_LIMIT = 400;

  /* 댓글 시각·개수 한 번에 — post_id별 { count, last, list } */
  async function fetchCommentActivity(ids) {
    const map = new Map();
    if (!ids || !ids.length) return map;
    const { data, error } = await db.from('ai_board_comments')
      .select('post_id,created_at').in('post_id', ids)
      .order('created_at', { ascending: false }).limit(4000);
    if (error) {
      if (isAuthError(error)) forceLogin();
      return map;
    }
    (data || []).forEach((r) => {
      const t = map.get(r.post_id) || { count: 0, last: null, list: [] };
      t.count += 1;
      t.list.push({ created_at: r.created_at });
      if (!t.last || msOf(r.created_at) > msOf(t.last)) t.last = r.created_at;
      map.set(r.post_id, t);
    });
    return map;
  }

  /* 공지·고정 글 — 탭 바로 아래 파란 `[공지]` 줄 (2026-12-07 뽐뿌 스타일)
     고정 글과 제목이 `[공지]`로 시작하는 글을 위에 한 줄씩 두고, 같은 글은 피드에서 빼 중복을 막는다. */
  function isNoticePost(p) {
    return !!(p && (p.is_pinned || /^\s*\[공지\]/.test(String(p.title || ''))));
  }
  /* 홈 전용 고정 — 2026-12-22 종훈: 업무 말머리 고정 글만 홈(공지 줄·고정 칸)에 띄우고,
     다른 말머리 고정 글(예: 블로그 #460)은 그 메뉴 목록 맨 위에만 둔다. */
  function isHomePinned(p) {
    return !!(p && p.is_pinned && canonicalCategory(p.category) === '업무');
  }
  function isHomeNoticePost(p) {
    return !!(p && (isHomePinned(p) || /^\s*\[공지\]/.test(String(p.title || ''))));
  }
  /* 목록 화면 고정 — `전체 글` 목록은 홈과 같은 기준(업무 고정만), 말머리 메뉴는 그 말머리 고정 글을 맨 위에 */
  /* 2026-12-22 종훈: 블로그 메뉴는 소제목 탭마다 공지가 다르다.
     · xnara·꽃송이·예스통신 탭 — 제목에 그 블로그 이름이 든 고정 글만 그 탭 맨 위에
     · 전체 탭 — 어느 블로그 탭에도 안 걸리는 고정 글(이번 달 발행 목록)만 맨 위에
     블로그별 고정 글은 전체 탭에선 일반 글 줄로 내려간다. */
  const SCOPED_PIN_CATS = ['SNS'];
  function inPinScope(p) {
    if (state.category === ALL || !SCOPED_PIN_CATS.includes(canonicalCategory(state.category))) return true;
    const subs = (p && (p._subs || postSubLabels(p, state.category))) || [];
    const tab = state.subcat || '전체';
    if (tab === '전체') return subs.length === 1 && subs[0] === SUB_ETC;
    return tab !== SUB_ETC && subs.includes(tab);
  }
  function isListPinned(p) {
    return state.category === ALL ? isHomePinned(p) : (!!(p && p.is_pinned) && inPinScope(p));
  }
  function isListNoticePost(p) {
    return state.category === ALL ? isHomeNoticePost(p) : (isNoticePost(p) && inPinScope(p));
  }

  /* 2026-12-24 뮤즈 #497-2: 말머리 메뉴 공지는 기본으로 첫 줄 하나만(줄 높이 64px·제목 16px은 #461 그대로),
     오른쪽 `외 N건 ▾`로 펼친다. 펼친 상태는 이 기기에 기억한다. 홈 공지(#home-notices)는 따로 접기 버튼이 있어 그대로. */
  const LIST_NOTICE_OPEN_KEY = 'yescore.list.notices.open';
  let listNoticesOpen = false;
  try { listNoticesOpen = localStorage.getItem(LIST_NOTICE_OPEN_KEY) === '1'; } catch (_) {}
  /* 펼치기·접기 화살표 — ▾▴ 글자가 일부 PC 글꼴에서 빈 네모로 깨져서(#550 뮤즈 12-27) CSS로 그린다. */
  function uiCaret(up) {
    return `<span class="ui-caret${up ? ' is-up' : ''}" aria-hidden="true"></span>`;
  }
  function syncListNoticeFold(box) {
    const btn = box.querySelector('.pp-notice-more');
    if (!btn) return;
    const n = box.querySelectorAll('.pp-notice').length - 1;
    box.classList.toggle('is-folded', !listNoticesOpen);
    btn.setAttribute('aria-expanded', String(listNoticesOpen));
    btn.innerHTML = listNoticesOpen ? '접기' + uiCaret(true) : `외 ${n}건` + uiCaret(false);
  }
  function renderNoticeStrip(list, sel) {
    const box = $(sel || '#notice-list');
    if (!box) return;
    box.hidden = !list.length;
    const foldable = !sel && list.length > 1;
    box.classList.toggle('has-fold', foldable);
    box.innerHTML = list.map((p) => `<a class="pp-notice" href="#/p/${p.id}">
        <span class="pp-notice-badge">공지</span>
        <span class="pp-notice-title">${esc(splitTitle(p.title) || p.title)}</span>
      </a>`).join('') + (foldable ? '<button type="button" class="pp-notice-more" aria-controls="notice-list"></button>' : '');
    if (foldable) {
      box.querySelector('.pp-notice-more').onclick = () => {
        listNoticesOpen = !listNoticesOpen;
        try { localStorage.setItem(LIST_NOTICE_OPEN_KEY, listNoticesOpen ? '1' : '0'); } catch (_) {}
        syncListNoticeFold(box);
      };
      syncListNoticeFold(box);
    } else box.classList.remove('is-folded');
  }

  /* 2026-12-25 뮤즈 #520, 종훈 '다 반영해': 뉴스 화면 전용 표시
     · 날짜 옆 `오늘`·`어제`·`N일 전`(7일 안), 오늘 글은 제목 앞 점 하나
     · 상태 필터 줄 숨김(건수·정렬만), 카드의 [뉴스]·완료 대신 소제목 칩 + 제목 아래 요약 한 줄 */
  function isNewsView() { return canonicalCategory(state.category) === '뉴스'; }
  /* 2026-12-26 뮤즈 #543, 종훈 '4개 다 반영해': `일일보고` 화면도 뉴스와 같은 카드(소제목 칩·오늘/어제·오늘 점·요약 한 줄)로 그린다.
     다른 점은 상태 필터 줄을 그대로 둔다는 것 하나(사입 글은 `진행`이 남아 있어 거를 일이 있다). */
  /* 2026-12-27 뮤즈 #564, 종훈 '셋 다 해 줘': `블로그` 화면도 같은 카드(오늘/어제·오늘 점·요약 한 줄).
     칩은 블로그 이름(xnara·꽃송이·예스통신) — 제목에 든 이름 그대로, 여러 곳이면 여러 개(blogChipsHtml). 상태 필터 줄은 그대로. */
  /* 2026-12-28 뮤즈 #593, 종훈 '둘 다 해 줘': `리포트` 화면도 같은 카드(오늘/어제·오늘 점·요약 한 줄).
     칩은 소제목(세금·정산·중고·통신 — 탭과 같은 기준, 두 탭에 걸치면 둘 다) + 제목 앞 종류표([주간]·[분석]·[카드분석] 등)를 회색 칩으로.
     행마다 반복되던 [리포트]·완료는 빠진다(완료가 아닌 글만 상태 칩). 상태 필터 줄은 그대로. */
  const FEED_VIEW_CATS = ['뉴스', '일일보고', 'SNS', '리포트'];
  const BLOG_NAMES = ['xnara', '꽃송이', '예스통신', '페이스북', '당근'];
  function feedViewCat() { const c = canonicalCategory(state.category); return FEED_VIEW_CATS.includes(c) ? c : null; }
  /* 오늘·어제는 한국 날짜 기준 — 기기 시간대가 달라도 같게 */
  function dayDiff(iso) {
    const a = kstYmd(iso), b = todayKstYmd();
    if (!a || !b) return null;
    return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
  }
  function relDay(iso) {
    const n = dayDiff(iso);
    if (n === null || n < 0 || n > 6) return '';
    return n === 0 ? '오늘' : n === 1 ? '어제' : `${n}일 전`;
  }
  /* 요약 한 줄 — 지금 쪽(15건)의 본문만 따로 받아 첫 내용 줄을 쓴다 */
  async function fetchSummaries(ids) {
    const map = new Map();
    if (!ids || !ids.length) return map;
    const { data, error } = await db.from('ai_board_posts').select('id,content').in('id', ids);
    if (error) return map;
    /* `#511` 같은 글 번호의 #은 살린다(요약 정리에서 # 기호를 지우므로 잠깐 다른 글자로 바꿔 둔다) */
    (data || []).forEach((r) => { const t = actSummary(dropSumHeads(String(r.content || '')).replace(/#(?=\d)/g, '\u2063'), false).replace(/\u2063/g, '#'); if (t) map.set(r.id, clipSum(t)); });
    return map;
  }
  /* 2026-12-26 뮤즈 #544 댓글, 종훈 '둘 다 고쳐': 요약이 화면 끝에서 잘리면 잘린 건지 원래 문장인지 몰라서
     SUM_MAX자를 넘으면 글로 직접 줄이고 `…`을 붙인다 — 문장 끝(. ! ? 다/요/야 뒤)에서 끊을 수 있으면 그 자리, 아니면 띄어쓰기 자리.
     폰처럼 더 좁은 화면은 CSS 말줄임(text-overflow)이 그대로 맡는다. */
  const SUM_MAX = 72;
  function clipSum(t) {
    const s = String(t || '').trim();
    if (s.length <= SUM_MAX) return s;
    const head = s.slice(0, SUM_MAX);
    const ends = [...head.matchAll(/[.!?。](?=\s|$)/g)].map((m) => m.index + 1).filter((i) => i >= 20);
    if (ends.length) return head.slice(0, ends[ends.length - 1]).trim() + ' …';
    const sp = head.lastIndexOf(' ');
    return (sp >= 40 ? head.slice(0, sp) : head).replace(/[\s,·—-]+$/, '') + '…';
  }
  /* 요약 한 줄에서 건너뛸 머리 줄 — 2026-12-26 #543: 일일보고 글은 `{lg:{blue:🌙 오늘 마감 요약 (12/25 금)}}`·`**3줄 요약**`·`## 이번에 반영한 주문`
     같은 소제목 줄로 시작해서 그대로 쓰면 요약이 소제목이 된다. 이런 줄을 빼고 첫 내용 줄을 쓴다(다 빠지면 원문 그대로). */
  const SUM_HEAD_RE = /^(?:오늘\s*)?\d\s*줄(?:\s*요약)?$|^(?:한눈에\s*보기|핵심|오늘\s*요약)$/;
  function dropSumHeads(text) {
    const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
    const kept = lines.filter((ln) => {
      const s = ln.trim();
      if (!s) return true;
      if (/^#{1,6}\s/.test(s)) return false;                 /* 마크다운 소제목 */
      if (/^\{lg:[\s\S]*\}$/i.test(s)) return false;          /* 줄 전체가 큰 글씨 소제목 */
      const bare = stripInlineMarkup(s).replace(/[*_`~]/g, '').replace(/^[^\p{L}\p{N}]+/u, '').trim();
      return !SUM_HEAD_RE.test(bare);
    });
    return kept.some((ln) => ln.trim()) ? kept.join('\n') : text;
  }
  /* 뉴스·일일보고 카드 제목 — 앞 `[소제목]`을 칩으로, 없으면 분류된 소제목(통신뉴스·시세 / 결산·브리핑·사입)을 칩으로.
     일일보고의 `[결산]`·`[사입]`은 말머리 이름이라 splitTitle이 먼저 떼어 내므로 소제목 분류에서 칩 이름을 얻는다. */
  function newsTitleParts(p, viewCat) {
    if (viewCat === 'SNS') return blogTitleParts(p);
    if (viewCat === '리포트') return reportTitleParts(p);
    const t = splitTitle(p.title);
    const m = t.match(/^\s*\[([^\]\n]{1,12})\]\s*/);
    const subs = (p._subs || postSubLabels(p, viewCat || '뉴스') || []).filter((x) => x && x !== SUB_ETC);
    const label = m ? m[1] : (subs[0] || '');
    const rest = m ? t.slice(m[0].length) : t;
    return (label ? `<span class="t-tag t-chip">${esc(label)}</span>` : '') + esc(rest);
  }

  /* 리포트 카드 제목 — 소제목 칩(탭과 같은 분류, 기타는 칩 없음) + 종류 칩(제목 앞 표 중 소제목이 아닌 것: 주간·분석·카드분석·사입대조…).
     제목 앞 표는 칩으로 옮기고 본문 제목에서는 뗀다. 종류표가 없어도 제목에 `N주차`·`주간`이 있으면 `주간` 칩. */
  function reportTitleParts(p) {
    const subs = (p._subs || postSubLabels(p, '리포트') || []).filter((x) => x && x !== SUB_ETC);
    const subSet = new Set((subTabDefs('리포트') || []).map((d) => d.label).concat([SUB_ETC]));
    /* 앞 표는 원제목에서 읽는다 — `[사입]`처럼 다른 말머리 이름인 표도 종류 칩으로 남긴다(`[리포트]`·`[공지]` 같은 감춤 표만 뺀다) */
    let t = String(p.title || '');
    const kinds = [];
    for (let i = 0; i < 3; i++) {
      const m = t.match(/^\s*\[([^\]\n]{1,12})\]\s*/);
      if (!m) break;
      const tag = m[1].trim();
      const hidden = canonicalCategory(tag) === '리포트' || TITLE_HIDE_TAGS.includes(tag);
      if (!hidden && !subSet.has(tag) && !kinds.includes(tag)) kinds.push(tag);
      t = t.slice(m[0].length);
    }
    if (!kinds.length && /\d\s*주차|주간/.test(t)) kinds.push('주간');
    const chips = subs.map((l) => `<span class="t-tag t-chip">${esc(l)}</span>`).join('')
      + kinds.map((k) => `<span class="t-tag t-chip t-kind">${esc(k)}</span>`).join('');
    return chips + esc(t.trim() || splitTitle(p.title));
  }

  /* 블로그 카드 제목 — 블로그 이름 칩은 소제목 탭과 같은 기준(제목에 든 이름)으로 정한다.
     제목 앞 `[xnara]`처럼 칩과 같은 표는 떼고, 규칙 글은 `규칙` 칩, 어느 블로그에도 안 걸리면 칩 없음. */
  function blogTitleParts(p) {
    let t = splitTitle(p.title);
    const subs = (p._subs || postSubLabels(p, 'SNS') || []).filter((x) => x && x !== SUB_ETC);
    const names = subs.filter((x) => BLOG_NAMES.includes(x));
    const labels = names.length ? names : subs.slice(0, 1);
    for (let i = 0; i < 3; i++) {
      const m = t.match(/^\s*\[([^\]\n]{1,12})\]\s*/);
      if (!m || !labels.some((l) => l.toLowerCase() === m[1].trim().toLowerCase())) break;
      t = t.slice(m[0].length);
    }
    const chips = labels.map((l) => `<span class="t-tag t-chip t-blog" data-blog="${esc(l)}">${esc(l)}</span>`).join('');
    return chips + esc(t.trim() || splitTitle(p.title));
  }

  /* 목록 행 — 2026-12-07 종훈 님 요청: 뽐뿌 피드식
     1줄 = 제목(진한 검정) · 2줄 = 왼쪽 [말머리] 💬 N 작성자 배지 상태, 오른쪽 끝 작성일시.
     글 번호(#154 — AI가 글을 부르는 번호)는 메타 줄에 아주 흐리게 남긴다. */
  function renderListRows(rows, actMap, sort, sumMap) {
    const notices = rows.filter(isListNoticePost).slice(0, 3);
    const noticeIds = new Set(notices.map((p) => p.id));
    renderNoticeStrip(notices);
    const feedCat = feedViewCat();
    const news = !!feedCat;
    const html = rows.filter((p) => !noticeIds.has(p.id)).map((p) => {
      const a = actMap.get(p.id) || {};
      const cmt = a.count || 0;
      const posted = fmtShort(p.created_at);
      const pinned = isListPinned(p);
      if (news) {
        const rel = relDay(p.created_at);
        const sum = sumMap && sumMap.get(p.id);
        return `<li class="feed-item is-news${pinned ? ' is-pinned' : ''}">
        <a class="feed-link" href="#/p/${p.id}" data-list-id="${p.id}">
          <span class="feed-title">${rel === '오늘' ? '<span class="feed-today" title="오늘 올라온 글"></span>' : ''}${pinned ? '<span class="feed-pin">고정</span>' : ''}${newsTitleParts(p, feedCat)}${cmt ? `<span class="feed-cn">[${cmt}]</span>` : ''}${rel === '오늘' && (readBadge(p, a.list, cmt) || {}).kind === 'new' ? '' : nbHtml(p, a.list, cmt)}</span>
          ${sum ? `<span class="feed-sum">${esc(sum)}</span>` : ''}
          <span class="feed-meta">
            ${p.author ? badge(p.author) : ''}
            ${p.status && p.status !== '완료' ? flagChips(p, { noOwner: true, noPriority: true }) : ''}
            <span class="feed-no">#${p.id}</span>
            <span class="feed-time">${rel ? `<span class="feed-rel">${rel}</span>` : ''}${posted}</span>
          </span>
        </a>
      </li>`;
      }
      return `<li class="feed-item${pinned ? ' is-pinned' : ''}">
        <a class="feed-link" href="#/p/${p.id}" data-list-id="${p.id}">
          <span class="feed-title">${pinned ? '<span class="feed-pin">고정</span>' : ''}${titleParts(p.title)}${cmt ? `<span class="feed-cn">[${cmt}]</span>` : ''}${nbHtml(p, a.list, cmt)}</span>
          <span class="feed-meta">
            <span class="feed-cat">[${esc(canonicalCategory(p.category))}]</span>
            ${p.author ? badge(p.author) : ''}
            ${flagChips(p, { noOwner: true, noPriority: true })}
            <span class="feed-no">#${p.id}</span>
            <span class="feed-time">${posted}</span>
          </span>
        </a>
      </li>`;
    }).join('');
    $('#post-rows').innerHTML = html;
  }

  /* 정렬 칩·표 머리글 상태 맞추기 */
  function syncListSorts() {
    const on = state.listSort === 'new' ? 'new' : 'act';
    $$('#list-sorts [data-sort]').forEach((b) => {
      const active = b.dataset.sort === on;
      b.classList.toggle('on', active);
      b.setAttribute('aria-pressed', String(active));
    });
  }
  function setListSort(next) {
    const v = next === 'new' ? 'new' : 'act';
    if (v === state.listSort) return;
    state.listSort = v;
    state.page = 1;
    if (!DEMO) { try { localStorage.setItem('yes_ai_board_list_sort', v); } catch (e) {} }
    syncListSorts();
    loadPosts();
  }

  /* 홈 탭 — 주소가 이미 그 자리일 때 상태만 바꿔 다시 그린다 (2026-12-07) */
  function applyHomeTab(key) {
    const t = HOME_TABS.includes(key) ? key : 'all';
    state.homeTab = t;
    if (state.view === 'dashboard' && state.dash && !state.dashDirty) { renderHome(); return; }
    loadDashboard();
  }

  /* 목록(#/list)에서 주소가 이미 같은 자리일 때: 상태만 바꾸고 목록·탭 표시를 다시 그린다 */
  function applyListState(patch) {
    Object.assign(state, patch || {});
    state.page = 1;
    syncListFilters();
    syncListSorts();
    syncTopSearch();
    if (state.view !== 'list') showView('list'); else buildTabs();
    loadPosts();
  }

  let booking=null, bookingUser='', classic=false;
  async function loadPosts() {
    const root=$('#reservations');
    const customer=state.category==='고객예약';
    const use=customer && !classic && !!window.createReservations;
    root.hidden=!use;
    $('#view-list').classList.toggle('rc-on',use);
    $('#rc-return').hidden=!(customer&&classic);
    $('#rc-return').onclick=()=>{ classic=false; state.subcat='전체'; loadPosts(); };
    if (use) {
      state.listKey='reservations';
      const uid=state.session.user.id;
      if(!booking || bookingUser!==uid) {
        if(booking){booking.destroy();root.replaceWith(root.cloneNode(false));booking=null;return loadPosts();}
        bookingUser=uid;
        booking=window.createReservations({root,db,demo:DEMO,uid,esc,renderBody,today:todayKstYmd,day:kstYmd,local:kstInputValue,iso:kstInputToIso,ledger:AREA_EXTRA_LINK['고객예약'].href,toast,toastUndo,preOpen:issueIsPreOpen,
          buildVisitItems, postContact, issueContact, onSchedule(visits) {
            if (bookingUser!==uid || state.session?.user?.id!==uid) return;
            state.dashDirty=true;
            tileCounts.고객예약=todayVisits(visits);
            paintTileCounts();
          }});
        $('#rc-classic').onclick=()=>{classic=true;state.page=1;buildTabs();loadPosts();};
      }
      buildTabs();
      await booking.show(state.subcat);
      return;
    }

    const sort = state.listSort === 'new' ? 'new' : 'act';
    const key = `${state.category}|${state.subcat}|${state.q}|${state.page}|${state.listFilter}|${sort}`;
    state.listKey = key;
    $('#post-rows').innerHTML = '<li class="feed-loading">불러오는 중…</li>';
    $('#list-empty').hidden = true;
    /* 2026-12-25 #520: 탭을 바꿔 불러오는 동안 이전 건수(예: 67건)가 남지 않게 */
    $('#board-title').innerHTML = '<b class="bt-wait">…</b>건';
    syncListFilters();
    syncListSorts();
    refreshDecideCount(key);

    const term = sanitizeTerm(state.q);
    const onError = (error) => {
      if (isAuthError(error)) { forceLogin(); return; }
      if (isSetupError(error)) {
        $('#setup-error-detail').textContent = errText(error);
        showScreen('#screen-setup');
        return;
      }
      $('#post-rows').innerHTML = '';
      $('#list-empty').hidden = false;
      $('#list-empty').textContent = '목록을 불러오지 못했습니다: ' + (error.message || '알 수 없는 오류');
    };

    let rows = [];
    let total = 0;
    let actMap = new Map();

    /* 2026-12-07: 소제목 탭이 있는 말머리는 그 말머리 글을 한 번에 받아 브라우저에서 탭별로 가른다.
       (말머리 하나는 수십 건이라 충분하고, 탭 옆 글 수·기타 판정을 서버 조건 없이 정확히 낼 수 있다.) */
    const subDefs = state.category !== ALL ? subTabDefs(state.category) : null;
    /* `뉴스`·`일일보고`처럼 두 말머리를 합쳐 보는 화면은 말머리 조건 없이 받아 브라우저에서 가른다
       (말머리 조건을 걸면 합칠 글이 아예 안 내려온다 — 글이 400건 미만이라 한 번에 받아도 된다). */
    const merge = CATEGORY_VIEW_MERGE[canonicalCategory(state.category)] || null;
    if (subDefs) {
      const { data, error } = await listFilterQuery(LIST_SELECT, {}, !!merge)
        .order('created_at', { ascending: false })
        .limit(LIST_ACT_LIMIT);
      if (state.listKey !== key) return;
      if (error) { onError(error); return; }
      const all = (data || [])
        .filter((p) => inMergedView(p, merge))
        .map((p) => ({ ...p, _subs: postSubLabels(p, state.category) }));
      state.subcatCounts = subcatCountsOf(all, state.category);
      actMap = await fetchCommentActivity(all.map((p) => p.id));
      if (state.listKey !== key) return;
      const picked = state.subcat === '전체' ? all : all.filter((p) => (p._subs || []).includes(state.subcat));
      if (sort === 'act') {
        const stamp = (p) => Math.max(msOf(p.created_at), msOf((actMap.get(p.id) || {}).last));
        picked.sort((a, b) => (Number(isListPinned(b)) - Number(isListPinned(a))) || (stamp(b) - stamp(a)) || (b.id - a.id));
      } else {
        picked.sort((a, b) => (Number(isListPinned(b)) - Number(isListPinned(a))) || (msOf(b.created_at) - msOf(a.created_at)) || (b.id - a.id));
      }
      total = picked.length;
      rows = picked.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);
    } else if (sort === 'act') {
      const { data, error, count } = await listFilterQuery(LIST_SELECT, { count: 'exact' })
        .order('created_at', { ascending: false })
        .limit(LIST_ACT_LIMIT);
      if (state.listKey !== key) return;
      if (error) { onError(error); return; }
      const all = data || [];
      total = (typeof count === 'number' && count > all.length) ? count : all.length;
      actMap = await fetchCommentActivity(all.map((p) => p.id));
      if (state.listKey !== key) return;
      const stamp = (p) => Math.max(msOf(p.created_at), msOf((actMap.get(p.id) || {}).last));
      all.sort((a, b) => (Number(isListPinned(b)) - Number(isListPinned(a))) || (stamp(b) - stamp(a)) || (b.id - a.id));
      rows = all.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);
    } else {
      /* 2026-12-22: `전체 글`은 업무 고정만 위로 — DB는 is_pinned 전체로만 줄을 세우니 작성순으로 받고,
         1쪽에서만 업무 고정 글을 따로 받아 맨 앞에 붙인다. 말머리 메뉴는 예전처럼 고정 글이 맨 위. */
      const allView = state.category === ALL;
      let q = listFilterQuery(LIST_SELECT, { count: 'exact' });
      if (!allView) q = q.order('is_pinned', { ascending: false });
      const { data, error, count } = await q
        .order('created_at', { ascending: false })
        .range((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE - 1);
      if (state.listKey !== key) return;
      if (error) { onError(error); return; }
      rows = data || [];
      total = count || 0;
      if (allView) {
        let pins = [];
        if (state.page === 1) {
          const pr = await listFilterQuery(LIST_SELECT).eq('is_pinned', true).order('created_at', { ascending: false }).limit(20);
          if (state.listKey !== key) return;
          pins = (pr.data || []).filter(isHomePinned);
        }
        const pinIds = new Set(pins.map((p) => p.id));
        rows = pins.concat(rows.filter((p) => !pinIds.has(p.id)));
      }
      actMap = await fetchCommentActivity(rows.map((p) => p.id));
      if (state.listKey !== key) return; /* 그새 다른 페이지·검색으로 바뀌었으면 그리지 않는다 (2026-11-28) */
    }

    state.posts = rows;
    state.total = total;
    state.loaded = true;
    state.dirty = false;

    if (state.page > 1 && rows.length === 0 && total > 0) {
      state.page = Math.max(1, Math.ceil(total / PAGE_SIZE));
      return loadPosts();
    }

    let sumMap = null;
    if (feedViewCat() && rows.length) {
      sumMap = await fetchSummaries(rows.map((p) => p.id));
      if (state.listKey !== key) return;
    }
    renderBoardTitle(term);
    renderListRows(rows, actMap, sort, sumMap);
    $('#list-empty').hidden = rows.length > 0;
    if (!rows.length) {
      $('#list-empty').textContent = term
        ? `'${term}' 검색 결과가 없습니다.`
        : (state.subcat !== '전체'
          ? `'${state.subcat}' 소제목에 해당하는 글이 없습니다.`
          : (state.listFilter !== 'all' ? '골라 둔 상태·담당에 해당하는 글이 없습니다.' : '글이 없습니다. 첫 글을 남겨 보세요.'));
    }
    renderPager();
    buildTabs();
  }

  /* #/list 빠른 필터 칩 상태 표시 */
  function syncListFilters() {
    const lfBox = $('#list-filters');
    if (lfBox) lfBox.hidden = isNewsView();   /* 2026-12-25 #520-2: 뉴스는 대부분 완료라 상태 필터 줄을 뺀다 */
    /* 2026-12-28 뮤즈 #595 976, 종훈 '리포트만': 폰 폭에서 필터 칩이 옆으로 밀려 '검수대…'처럼 잘려 보여서
       리포트 화면만 폰에서 필터 칩을 건수·정렬 아래 둘째 줄로 내려 다 보이게 한다(style.css .is-report). */
    const tbar = $('#view-list .board-toolbar');
    if (tbar) tbar.classList.toggle('is-report', canonicalCategory(state.category) === '리포트');
    $$('#list-filters .list-filter').forEach((b) => {
      const on = (b.dataset.lf || 'all') === state.listFilter;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
      /* 2026-12-24 뮤즈 #497-1: `결정필요` 칩은 말머리 메뉴에서만 — 전체 글은 위 탭에 결정필요가 이미 있다 */
      if (b.dataset.lf === '결정필요') b.hidden = state.category === ALL && !on;
    });
  }

  /* 2026-12-24 뮤즈 #498-2, 종훈 'ㄱㄱ': `결정필요` 칩 옆에 지금 메뉴(·소제목)의 상태 결정필요 글 수.
     켜기 전에 몇 건인지 보이게 — 결정필요 글만 따로 가볍게 받아(제목·말머리만) 브라우저에서 센다.
     전체 글 화면은 칩이 숨어 있어 세지 않는다. 검색어는 세지 않는다. */
  async function refreshDecideCount(key) {
    const chip = $('#list-filters .lf-decide');
    if (!chip) return;
    let n = chip.querySelector('.lf-n');
    if (!n) { n = document.createElement('span'); n.className = 'lf-n'; chip.appendChild(n); }
    if (state.category === ALL) { n.hidden = true; return; }
    try {
      const { data, error } = await db.from('ai_board_posts').select('id,category,title').eq('status', '결정필요').limit(400);
      if (state.listKey !== key || error) return;
      const cat = state.category;
      const merge = CATEGORY_VIEW_MERGE[canonicalCategory(cat)] || null;
      const names = [cat].concat(CATEGORY_ALIASES[cat] || []);
      const count = (data || [])
        .filter((p) => merge ? inMergedView(p, merge) : (names.includes(p.category) || canonicalCategory(p.category) === cat))
        .filter((p) => state.subcat === '전체' || (postSubLabels(p, cat) || []).includes(state.subcat))
        .length;
      n.hidden = false;
      n.textContent = count > 99 ? '99+' : String(count);
      chip.classList.toggle('has-n', count > 0);
      chip.setAttribute('aria-label', `결정필요 ${count}건`);
    } catch (_) { /* 못 세면 숫자 없이 칩만 둔다 */ }
  }

  function setListFilter(key) {
    const valid = LIST_FILTERS.some((f) => f.key === key) ? key : 'all';
    if (valid === state.listFilter) return;
    state.listFilter = valid;
    state.page = 1;
    syncListFilters();
    if (state.view !== 'list') showView('list');
    loadPosts();
  }

  function renderBoardTitle(term) {
    if (!term) term = sanitizeTerm(state.q);
    const f = LIST_FILTERS.find((x) => x.key === state.listFilter);
    const sub = state.subcat && state.subcat !== '전체' ? `${esc(state.subcat)} · ` : '';
    /* 2026-12-24 #497-2: 건수·필터·정렬이 한 줄이라 켜진 칩·소제목 탭이 이미 보인다 — 건수 앞 이름표는 뺀다 */
    const prefix = $('#view-list .board-toolbar.is-one-line') ? '' : (f && f.key !== 'all' ? `${esc(f.label)} · ` : '') + sub;
    $('#board-title').innerHTML = term
      ? `‘${esc(term)}’ 검색 <b>${state.total}</b>건`
      : `${prefix}<b>${state.total}</b>건`;
  }

  async function fetchCommentCounts(ids) {    const map = new Map();
    if (!ids || !ids.length) return map;
    const { data, error } = await db.from('ai_board_comments').select('post_id').in('post_id', ids);
    if (error) {
      if (isAuthError(error)) forceLogin();
      return map;
    }
    (data || []).forEach((r) => map.set(r.post_id, (map.get(r.post_id) || 0) + 1));
    return map;
  }

  function renderPager() {
    const pages = Math.max(1, Math.ceil(state.total / PAGE_SIZE));
    const cur = state.page;
    const pager = $('#pager');
    if (pages <= 1) { pager.innerHTML = ''; return; }

    const nums = [];
    let start = Math.max(1, cur - 2);
    let end = Math.min(pages, start + 4);
    start = Math.max(1, end - 4);
    for (let p = start; p <= end; p++) nums.push(p);

    let html = `<button type="button" data-page="${cur - 1}" ${cur === 1 ? 'disabled' : ''} aria-label="이전">‹</button>`;
    if (start > 1) {
      html += `<button type="button" data-page="1">1</button>`;
      if (start > 2) html += `<span class="ellipsis">…</span>`;
    }
    html += nums.map((p) => `<button type="button" data-page="${p}" class="${p === cur ? 'active' : ''}">${p}</button>`).join('');
    if (end < pages) {
      if (end < pages - 1) html += `<span class="ellipsis">…</span>`;
      html += `<button type="button" data-page="${pages}">${pages}</button>`;
    }
    html += `<button type="button" data-page="${cur + 1}" ${cur === pages ? 'disabled' : ''} aria-label="다음">›</button>`;
    pager.innerHTML = html;
  }

  /* ---------- 대시보드 (#/) ----------
     기존 ai_board_posts · ai_board_comments만으로 프론트에서 계산한다(DB 변경 없음).
     ① 지금 처리할 일 ② 영역별 칸 ③ 확정 기준 보관함 ④ 최근 활동 */
  const HOME_POST_SELECT = 'id,category,author,title,is_pinned,created_at,updated_at,status,priority,owner,due_date';
  const HOME_POST_LIMIT = 500;
  const HOME_OLDER_LIMIT = 300;
  const HOME_OPEN_LIMIT = 1000;   /* 안 끝난 글 동시 읽기 한도 — 넘으면 예전 방식(차례로)으로 받는다 */
  // 홈·메뉴에서 동시에 읽을 때만 합친다. 상담 원문·댓글은 가져오지 않는다.
  let visitReading;
  function fetchVisitExtra() {
    if (visitReading) return visitReading;
    const pages = async make => {
      const list=[];
      for (let off=0;;off+=500) {
        const {data,error}=await make().order('id').range(off,off+499);
        if (error || !data) throw error || new Error('visit data');
        list.push(...data);
        if (data.length<500) return list;
      }
    };
    const reading=Promise.allSettled([
      pages(()=>db.from('ai_board_posts').select('id,category,title,status,owner,due_date').in('category',['고객예약','견적서'])),
      DEMO ? (booking?.samples() || []) : pages(()=>db.from('board_reservations')
        .select('id,post_id,kind,stage,customer,model,visit_at,callback')),
      pages(()=>db.from('issues').select('id,title,customer,category,task_type,status,due_date,scheduled_at,is_active,source_ref,next_action')
        .eq('category','고객예약').eq('is_active',true))
    ]).then(([p,r,i])=>({posts:p.value||[],reservations:r.value||[],visitIssues:i.value||[],
      incomplete:[p,r,i].some(v=>v.status==='rejected')}));
    visitReading=reading;
    reading.finally(()=>{ if (visitReading===reading) visitReading=null; });
    return reading;
  }
  async function loadDashboard(force) {
    showView('dashboard');
    if (state.dash && !force && !state.dashDirty) {
      renderHome();
      return;
    }
    if (!state.dash) {
      $('#home-rows').innerHTML = '<li class="feed-loading">불러오는 중…</li>';
      $('#home-empty').hidden = true;
    }

    const visitPromise = fetchVisitExtra();
    /* 2026-12-26 속도·디버깅 5번: '500건 밖 안 끝난 글'을 본 목록 뒤에 차례로 받지 않고, 안 끝난 글 전체(가벼운 칸만)를 동시에 받아 나중에 골라 넣는다.
       7번: 본 목록 요청에 전체 글 수(count)도 같이 받아 홈 건수에 쓴다. */
    const openP = Promise.resolve(db.from('ai_board_posts')
      .select(HOME_POST_SELECT)
      .or('status.is.null,status.neq.완료')
      .order('created_at', { ascending: false })
      .limit(HOME_OPEN_LIMIT)).catch((e) => ({ data: null, error: e }));
    /* 2026-12-27 뮤즈 #547: 바닥 줄 전체 댓글 수 — 개수만(head) 같이 받는다 */
    const cmtCountP = (async () => db.from('ai_board_comments')
      .select('id', { count: 'exact', head: true }))().catch((e) => ({ count: null, error: e }));
    const { data, error, count: totalPosts } = await db.from('ai_board_posts')
      .select(HOME_POST_SELECT, { count: 'exact' })
      .order('created_at', { ascending: false })
      .limit(HOME_POST_LIMIT);

    if (error) {
      if (isAuthError(error)) return forceLogin();
      if (isSetupError(error)) {
        $('#setup-error-detail').textContent = errText(error);
        showScreen('#screen-setup');
        return;
      }
      $('#forum-hot').hidden=true;
      $('#forum-writer').hidden=true;
      renderHomeNotices([]);
      $('#home-rows').innerHTML = '';
      $('#home-empty').hidden = false;
      $('#home-empty').textContent = `불러오지 못했습니다: ${error.message || '알 수 없는 오류'}`;
      return;
    }

    const posts = data || [];
    /* 2026-12-19 최적화 4: 글이 500건을 넘으면 최근 500건 밖의 '안 끝난 글'도 따로 받아 결정필요·오늘매장·개발 판정에 넣는다.
       (`전체` 탭 작성순 목록에는 넣지 않는다 — 거기는 지금처럼 `이전 게시글 보기`로 넘긴다) */
    const capped = posts.length >= HOME_POST_LIMIT;
    const openRes = await openP;
    if (capped && openRes && !openRes.error && (openRes.data || []).length < HOME_OPEN_LIMIT) {
      const oldestMs = msOf(posts[posts.length - 1].created_at);
      const have = new Set(posts.map((p) => p.id));
      openRes.data
        .filter((p) => !have.has(p.id) && msOf(p.created_at) < oldestMs)
        .slice(0, HOME_OLDER_LIMIT)
        .forEach((p) => { p._older = true; posts.push(p); });
    } else if (capped) {
      /* 안 끝난 글이 한도를 넘었거나 동시 읽기가 실패하면 예전처럼 따로 받는다 */
      const oldest = posts[posts.length - 1].created_at;
      const older = await db.from('ai_board_posts')
        .select(HOME_POST_SELECT)
        .lt('created_at', oldest)
        .or('status.is.null,status.neq.완료')
        .order('created_at', { ascending: false })
        .limit(HOME_OLDER_LIMIT);
      if (older && !older.error) (older.data || []).forEach((p) => { p._older = true; posts.push(p); });
    }
    let cmts = [];
    const ids = posts.map((p) => p.id);
    if (ids.length) {
      /* 2026-12-11 속도 예방(#235): 댓글은 가볍게(번호·글·작성자·시각) 전부 받고,
         본문은 대시보드가 첫 줄로 판정하는 댓글(완료·승인·보류로 시작, [결정필요 로 시작)만 따로 받는다.
         나머지 댓글은 본문 ''로 두어도 판정 결과가 같다(DONE/FLAG/CLEAR 정규식과 같은 조건이라 안 걸림). */
      const pageRows = async (make) => {
        const rows = [];
        for (let from = 0; from < 50000; from += 1000) {
          const r = await make().range(from, from + 999);
          if (r.error) return { error: r.error };
          const d = r.data || [];
          rows.push.apply(rows, d);
          if (d.length < 1000) break;
        }
        return { data: rows };
      };
      /* 2026-12-19 최적화 3: 댓글 목록과 판정용 본문을 차례로 받지 않고 동시에 받는다 */
      const [lightRes, br] = await Promise.all([
        pageRows(() => db.from('ai_board_comments')
          .select('id,post_id,author,created_at')
          .in('post_id', ids)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })),
        pageRows(() => db.from('ai_board_comments')
          .select('id,content')
          .in('post_id', ids)
          .or('content.match.^\\s*완료,content.match.^\\s*승인,content.match.^\\s*보류,content.match.^\\s*\\[\\s*결정필요')
          .order('id', { ascending: false }))
      ]);
      let res = lightRes;
      let bodies = null;
      if (!res.error && !br.error) { bodies = new Map(br.data.map((r) => [r.id, r.content])); }
      if (res.error || !bodies) {
        /* 어느 한쪽이 실패하면 예전 방식(본문 포함 전체)으로 한 번 더 읽는다 */
        res = await db.from('ai_board_comments')
          .select('id,post_id,author,content,created_at')
          .in('post_id', ids)
          .order('created_at', { ascending: false })
          .limit(2000);
        if (res.error) {
          if (isAuthError(res.error)) return forceLogin();
        } else {
          cmts = res.data || [];
        }
      } else {
        cmts = res.data.map((c) => ({ id: c.id, post_id: c.post_id, author: c.author, created_at: c.created_at, content: bodies.has(c.id) ? bodies.get(c.id) : '' }));
      }
    }

    const visitExtra = await visitPromise;
    const cmtCountRes = await cmtCountP;
    state.dash = {
      posts, cmts, capped, at: new Date(), total: Number.isFinite(totalPosts) ? totalPosts : null,
      cmtTotal: cmtCountRes && !cmtCountRes.error && Number.isFinite(cmtCountRes.count) ? cmtCountRes.count : null,
      visitExtra
    };
    state.dashDirty = false;
    renderHome();
  }

  function postCommentsMap() {
    const map = new Map();
    ((state.dash && state.dash.cmts) || []).forEach((c) => {
      if (!map.has(c.post_id)) map.set(c.post_id, []);
      map.get(c.post_id).push(c);
    });
    return map;
  }

  function dashTitle(p) {
    return splitTitle(p.title);
  }

  /* 글의 기준 시각 — 작성(created_at)과 수정(updated_at) 중 더 최근 것 */
  function postStamp(p) {
    const c = new Date(p.created_at || 0).getTime() || 0;
    const u = new Date(p.updated_at || 0).getTime() || 0;
    return Math.max(c, u);
  }

  /* ① 지금 볼 것 — 2026-11-29 종훈 승인(#55, 종훈비서 댓글 166): 맨 위를 "종훈 님 차례 / AI 진행 중 / 기록" 3칸으로.
     기준은 중요도 1~3이 아니라 "종훈 님이 지금 할 일이 있나".
     - 종훈 님 차례: 미완료이면서 상태 결정필요 · 담당 종훈 · 기한 내일 이내(지난 것 포함) · 제목 맨 앞 [긴급]/[결정필요] 중 하나.
       말머리 상관없이(고객예약 포함) 전부 보여 준다. 카드마다 올라온 이유 한 줄. [긴급]인데 기한이 없으면 "기한 없음" 경고.
     - AI 진행 중: 상태 진행·검수대기인 나머지 미완료 글(고객예약 제외 — ② 고객·예약 칸과 중복). 최대 KEY_DOING_SHOW건, 나머지는 전체 글로.
     - 기록: 그 밖(완료·상태 없음·결산·배포 등). 평소 접힘, 펼치면 최근 KEY_REC_SHOW건.
     - 📌 고정글은 맨 위 한 줄(종훈 님 차례에 해당하면 그 칸에만). 6번 규칙·[공지]·[확정 규칙]은 ③ 보관함에 있으니 뺀다. 보류도 뺀다.
     - "완료"·"완료:" 댓글이 달리면 isDonePost로 바로 빠진다. */
  const KEY_DOING_SHOW = 5;
  const KEY_REC_SHOW = 8;
  const MINE_TAG_RE = /^\s*\[(긴급|결정\s*필요)\]/;
  function splitKeyPosts(posts, byPost) {
    const isRulePost = (p) => p.id === RULE_POST_ID || RULE_TAGS.some((t) => String(p.title).includes(t));
    const isDone = (p) => p.status === '완료' || isDonePost(byPost.get(p.id));
    const byNewest = (a, b) => postStamp(b) - postStamp(a);
    const base = posts.filter((p) => !isRulePost(p) && (p.status !== '보류' || commentFlagOf(p, byPost)));
    const isMine = (p) => isMinePost(p, byPost.get(p.id));
    const urgentRank = (p) => (/^\s*\[긴급\]/.test(String(p.title)) ? 0 : 1);
    const mine = base.filter(isMine).sort((a, b) => {
      const da = dueDays(a.due_date), db = dueDays(b.due_date);
      return (da === null ? 99 : da) - (db === null ? 99 : db)
        || urgentRank(a) - urgentRank(b)
        || (Number(a.priority) || 9) - (Number(b.priority) || 9)
        || byNewest(a, b);
    });
    const mineIds = new Set(mine.map((p) => p.id));
    const pinned = base.filter((p) => isHomePinned(p) && !mineIds.has(p.id)).sort(byNewest);
    const pinIds = new Set(pinned.map((p) => p.id));
    const rest = base.filter((p) => !mineIds.has(p.id) && !pinIds.has(p.id) && p.category !== '고객예약' && !isDevSectionPost(p));
    /* AI 진행 중 — 2026-12-01 수정: 예전에는 `rest`가 개발을 통째로 뺀 탓에 알리 배송 글만 남았다.
       이제 개발의 진행·검수대기 작업 글(#81·#85·#80 …)을 넣고, 사입 배송 현황(알리·배송) 글은 뺀다. */
    const doingPool = base.filter((p) => !mineIds.has(p.id) && !pinIds.has(p.id) && p.category !== '고객예약' && !isShipNotePost(p));
    const doing = doingPool.filter((p) => !isDone(p) && (p.status === '진행' || p.status === '검수대기')).sort(byNewest);
    const doingIds = new Set(doing.map((p) => p.id));
    const records = rest.filter((p) => !doingIds.has(p.id)).sort(byNewest);
    return { pinned, mine, doing, records };
  }

  /* 댓글로 올린 결정 요청 — 첫 줄이 [결정필요 로 시작하는 마지막 댓글. 그 뒤에 "완료" 댓글이 있으면 끝난 것으로 본다. */
  const FLAG_LINE_RE = /^\s*\[\s*결정필요(?!\s*아님)/;   /* 2026-12-12: `[결정필요 아님 …`은 요청이 아니다(#32) */
  /* 결정 요청을 끝내는 댓글: 완료·승인·보류 (승인·보류는 2026-11-30 원탭 버튼이 남기는 댓글, #67) */
  const CLEAR_LINE_RE = /^\s*(완료|승인|보류)\s*(?:[:：]|[.!。]?\s*$)/;
  function commentFlagIn(comments) {
    const cs = (comments || []).slice().sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    let flag = null;
    cs.forEach((c) => {
      const line = firstLine(c.content);
      if (FLAG_LINE_RE.test(line)) flag = c;
      else if (flag && CLEAR_LINE_RE.test(line)) flag = null;
    });
    return flag;
  }
  function commentFlagOf(p, byPost) { return commentFlagIn(byPost.get(p.id)); }

  /* 종훈 님 차례 판정(대시보드·본문 버튼 공통).
     6번 14항: 원글을 못 고치는 AI는 댓글 첫 줄에 [결정필요 / 담당: 종훈] — 그 뒤 완료·승인·보류 댓글이 없으면 올린다.
     제목 [긴급]/[결정필요]는 상태가 비어 있을 때만 본다(승인 뒤 상태가 진행이면 내려가게). */
  function isMinePost(p, comments) {
    if (!p || p.status === '완료') return false;
    if (commentFlagIn(comments)) return true;
    if (p.status === '보류' || isDonePost(comments)) return false;
    if (!p.status && !p.owner && /^\s*\[확인\s*요청\]/.test(p.title)) return true;
    const n = dueDays(p.due_date);
    return p.status === '결정필요' || p.owner === meName() || (n !== null && n <= 1) || (!p.status && MINE_TAG_RE.test(String(p.title)));
  }

  /* 종훈 님 차례 카드 맨 위의 "올라온 이유" 한 줄 */
  function mineReason(p, byPost) {
    const fc = byPost ? commentFlagOf(p, byPost) : null;
    if (fc && p.status !== '결정필요' && p.owner !== meName()) return { text: `댓글로 결정 요청 · ${fc.author || ''}`.trim(), warn: false };
    const n = dueDays(p.due_date);
    if (n !== null && n < 0) return { text: `기한 ${-n}일 지남`, warn: true };
    if (n === 0) return { text: '오늘 마감', warn: true };
    if (n === 1) return { text: '내일 마감', warn: false };
    if (/^\s*\[긴급\]/.test(String(p.title))) return { text: p.due_date ? `긴급 · ${dueLabel(p.due_date)}` : '긴급 · 기한 없음', warn: !p.due_date };
    if (p.status === '결정필요') return { text: p.due_date ? `결정 요청 · ${dueLabel(p.due_date)}` : '결정 요청', warn: false };
    if (/^\s*\[결정필요\]/.test(String(p.title))) return { text: '결정 요청', warn: false };
    return { text: p.due_date ? `종훈 님 담당 · ${dueLabel(p.due_date)}` : '종훈 님 담당', warn: false };
  }

  /* ---------- 홈 (#/) — 2026-12-07 5탭 개편 ----------
     종훈 님 요청: 세로로 길게 깔리던 대시보드 칸(방금 올라온 새 글·오늘 매장 한눈에·개발·
     확정 기준 보관함·최근 활동)을 모두 없애고, 위 5탭을 누르면 그 글 목록만 바로 나오게 한다.
     읽음 표시는 이 브라우저의 localStorage(12-03)에만 남기고, 새 글은 24시간 안에 올라온 것만 센다. */

  /* 오늘 0시 — 보는 사람의 시계(매장이 한국이라 KST 그대로) 기준 */
  function homeTodayStart() {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }

  /* 글의 마지막 움직임 — 작성·수정·마지막 댓글 중 가장 늦은 시각 */
  function lastTouch(p, comments) {
    let t = Math.max(msOf(p.created_at), msOf(p.updated_at));
    (comments || []).forEach((c) => { const x = msOf(c.created_at); if (x > t) t = x; });
    return t;
  }

  /* 2026-12-12 개선 2: 오늘매장 탭 — 그날치 보고 말머리, 오래 조용한 글 기준(3일) */
  const TODAY_DAILY_CATS = ['일일보고', '사입', '뉴스'];
  const QUIET_MS = 3 * 24 * 60 * 60 * 1000;
  function isQuietPost(p, comments) { return Date.now() - lastTouch(p, comments) >= QUIET_MS; }

  /* 홈 탭별 글 고르기 */
  function homePostsFor(tab, posts, byPost) {
    const isRule = (p) => p.id === RULE_POST_ID || RULE_TAGS.some((t) => String(p.title).includes(t));
    const act = (p) => lastTouch(p, byPost.get(p.id));
    const byAct = (a, b) => (act(b) - act(a)) || (b.id - a.id);
    /* 규칙 글·[공지]는 `전체`에서 공지 줄로 계속 보이고(브리프: 기존 공지 고정 포함),
       다른 탭에서는 목록을 차지하지 않게 뺀다. */
    const base = posts.slice();
    const noRule = posts.filter((p) => !isRule(p));
    if (tab === 'decide') {
      /* 2026-12-12 개선 1: 상태 `결정필요`만 보던 것을 본문 결정 버튼과 같은 기준(isMinePost)으로 —
         댓글 첫 줄 [결정필요 / 담당: 종훈]·담당 종훈·기한 내일까지·제목 [긴급]/[결정필요]도 잡는다. */
      return noRule.filter((p) => isMinePost(p, byPost.get(p.id)))
        .sort((a, b) => {
          const da = dueDays(a.due_date), db = dueDays(b.due_date);
          return (da === null ? 99 : da) - (db === null ? 99 : db) || byAct(a, b);
        });
    }
    if (tab === 'new') return base.sort(byAct);
    if (tab === 'dev') return noRule.filter((p) => canonicalCategory(p.category) === '개발').sort(byAct);
    if (tab === 'today') {
      const since = homeTodayStart();
      return noRule.filter((p) => {
        const cat = canonicalCategory(p.category);
        /* 개발·개인 글은 이 탭에 넣지 않는다 — 개발은 `개발` 탭 몫 (2026-12-07) */
        if (cat === '개발' || cat === '개인') return false;
        if (act(p) >= since) return true;
        /* 2026-12-12 개선 2: 일일보고·사입·뉴스는 그날치 보고라 상태가 `진행`으로 남아 있어도 다음 날엔 뺀다
           (매일 택배 현황 #181·#197·#230이 `진행`으로 계속 쌓이던 것) */
        if (TODAY_DAILY_CATS.includes(cat)) return false;
        /* 오늘 움직임이 없어도 아직 안 끝난 매장 일은 남긴다 */
        return ['진행', '검수대기', '결정필요'].includes(p.status) && !isDonePost(byPost.get(p.id));
      }).sort(byAct);
    }
    return base.filter((p)=>!p._older).sort((a,b)=>msOf(b.created_at)-msOf(a.created_at)||b.id-a.id);
  }

  // 날짜만 있는 약속은 한국 시간 자정으로 바꾸지 않는다.
  const contactOnly = text => /연락|전화|문자|콜백/.test(text) && !/방문|내방/.test(text);
  const postContact = p => p?.category==='고객예약' && !['완료','보류'].includes(p.status)
    && contactOnly(taskKey(p.title)) && !/취소|연기/.test(p.title) ? p.due_date || '' : '';
  const issueContact = i => !isStoreVisit(i) && /연락|전화|문자|콜백/.test(taskKey(i.task_type || i.title)) ? issueWhen(i) : '';
  const todayVisits = visits => visits.filter(v=>v.ymd===todayKstYmd()).length;
  function visitDayDiff(ymd) {
    const m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    const t = String(todayKstYmd()).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m || !t) return null;
    const a = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    const b = Date.UTC(Number(t[1]), Number(t[2]) - 1, Number(t[3]));
    const n = Math.round((a - b) / 86400000);
    return Number.isFinite(n) ? n : null;
  }
  function visitDdayText(n) { return n === 0 ? '오늘' : n > 0 ? 'D-' + n : (-n) + '일 지남'; }
  function visitDateText(ymd, time) {
    const m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return '';
    const wd = ['일', '월', '화', '수', '목', '금', '토'][new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay()];
    return `${Number(m[2])}/${Number(m[3])} (${wd})${time ? ' ' + time : ''}`;
  }
  // 홈·고객예약·아이콘 공통. 연결은 글 번호로만 판단하며 이름이 같은 다른 고객은 합치지 않는다.
  function buildVisitItems({posts=[],reservations=[],visitIssues=[]}) {
    const byId = new Map(posts.map(p=>[String(p.id),p]));
    const linked = new Map(reservations.filter(r=>r.post_id!=null).map(r=>[String(r.post_id),r]));
    const items = [], grouped = new Map();
    const closed = (p,r) => p?.status==='완료' || r?.kind==='보고서' ||
      ['판매완료','종료','장기보류','진행보류'].includes(r?.stage) ||
      (!r && /고객관리|종합보고|일일보고|\[정리\]|일일 마감/.test(p?.title||''));
    function add(item, p, at, ymd) {
      const diff = visitDayDiff(ymd);
      if (diff===null) return;
      const time = at ? kstInputValue(at).slice(11,16) : '';
      const group = p && grouped.get(p.id);
      const prev = group?.[0];
      if (prev) {
        // 날짜를 다시 잡은 확정 예약과 원글의 예전 기한은 한 건. 서로 다른 시각의 별도 일정은 유지.
        const same = group.some(v=>v.ymd===ymd && (!time || !v.time || v.time===time));
        if (item.kind==='post' || same) {
          if (!same) prev.conflict = ymd;
          return;
        }
      }
      const key = p && !prev ? 'p'+p.id : item.key;
      const visit = {...item,key,ymd,diff,time,sortTime:time||'99:99'};
      if (p) { if (group) group.push(visit); else grouped.set(p.id,[visit]); }
      items.push(visit);
    }
    reservations.forEach(r=>{
      const p = byId.get(String(r.post_id));
      if (closed(p,r) || r.stage!=='방문확정' || !r.visit_at || (r.post_id!=null && !p)) return;
      add({key:'r'+r.id,source:'예약 확정',kind:'res',title:r.customer || p?.title || '고객 방문',
        memo:r.model || '',href:p?'#/p/'+p.id:'#/c/'+encodeURIComponent('고객예약')},p,r.visit_at,kstYmd(r.visit_at));
    });
    const issues = visitIssues.filter(i=>!issueIsDone(i) && !issueIsParked(i) && issueIsPreOpen(i) && isStoreVisit(i));
    issues.sort((a,b)=>Number(!!b.scheduled_at)-Number(!!a.scheduled_at) || String(a.id).localeCompare(String(b.id)));
    issues.forEach(i=>{
      const id = /^post:(\d+)$/.exec(String(i.source_ref||'').trim())?.[1];
      const p = byId.get(id);
      if (closed(p,linked.get(id))) return;
      const title = i.customer && !String(i.title).includes(i.customer) ? [i.customer,i.title].filter(Boolean).join(' · ') : i.title;
      add({key:'i'+i.id,issueId:i.id,source:'개통 전 일정',kind:'issue',title:title || '방문 예약',
        memo:[i.task_type,firstLine(i.next_action)].filter(Boolean).join(' · ').slice(0,120),
        href:'#/issues?open='+encodeURIComponent(i.id)},p,i.scheduled_at,issueWhen(i));
    });
    posts.forEach(p=>{
      const r = linked.get(String(p.id));
      if (p.category!=='고객예약' || !p.due_date || closed(p,r) || p.status==='보류' || postContact(p)) return;
      if (NO_VISIT.test(taskKey(p.title)) || (r?.visit_at && r.stage!=='방문확정')) return;
      if (!/방문|내방/.test(p.title) && (/문의|재연락|입고대기|조건대기|연락|견적/.test(taskKey(p.title)) || r?.stage==='재연락' || r?.callback===p.due_date)) return;
      add({key:'p'+p.id,kind:'post',source:'게시글 방문일',title:splitTitle(p.title)||p.title||'고객예약',
        memo:p.owner?'담당 '+p.owner:'',href:'#/p/'+p.id},p,null,p.due_date);
    });
    return items.sort((a,b)=>a.diff-b.diff || a.sortTime.localeCompare(b.sortTime) || a.key.localeCompare(b.key));
  }
  function visitRowHtml(v) {
    const cls = v.diff < 0 ? ' is-late' : v.diff === 0 ? ' is-today' : '';
    return `<li class="visit-item"><a class="visit-link" href="${esc(v.href)}">
      <span class="visit-day${cls}">${esc(visitDdayText(v.diff))}</span>
      <span class="visit-main">
        <span class="visit-top"><b class="visit-title">${esc(v.title)}</b><em class="visit-src src-${esc(v.kind)}">${esc(v.source)}</em></span>
        <span class="visit-when">${esc(visitDateText(v.ymd, v.time || '시간 미정') + (v.conflict?' · 날짜 확인 (게시글 '+v.conflict+')':''))}</span>
        ${v.memo ? `<span class="visit-memo">${esc(v.memo)}</span>` : ''}
      </span>
    </a></li>`;
  }

  const HOME_TAB_HINT = {
    all: '최신 작성순',
    decide: '결정 필요 · 확인 요청',
    new: '글·댓글·수정순',
    today: '오늘 올라왔거나 아직 안 끝난 매장 글',
    visit: '지난 미확인 방문과 앞으로 14일간의 방문 · 재연락 제외',
    dev: '개발 말머리 전체'
  };
  const HOME_TAB_EMPTY = {
    all: '글이 없습니다. 첫 글을 남겨 보세요.',
    decide: '지금 결정할 글이 없습니다.',
    new: '아직 올라온 글이 없습니다.',
    today: '오늘 매장 쪽에 움직인 글이 없습니다.',
    visit: '예정된 방문이 없습니다. 날짜 없는 단순 문의·상담은 고객예약에만 남아요.',
    dev: '개발 말머리 글이 없습니다.'
  };
  // 홈과 결정필요 탭은 같은 요청 목록을 사용한다. 읽음은 처리 상태를 바꾸지 않는다.
  function focusDecision(p, comments) {
    return p.status === '결정필요' || !!commentFlagIn(comments) ||
      (!p.status && /^\s*\[결정\s*필요\]/.test(p.title));
  }
  function focusBadge(p, comments) {
    return focusDecision(p, comments)
      ? '<span class="focus-tag ask">결정 필요</span>'
      : '<span class="focus-tag">확인 요청</span>';
  }
  function focusTitle(p) {
    return splitTitle(p.title).replace(/^\s*\[(결정\s*필요|확인\s*요청)\]\s*/, '') || p.title;
  }
  function focusLine(p, comments) {
    const flag = commentFlagIn(comments);
    const summary = flag ? actSummary(String(flag.content).replace(/^\s*\[[^\]\n]*\]\s*/, ''), false) : p.homeExcerpt;
    const fallback = flag ? '댓글 #' + flag.id + '에서 결정을 요청했어요'
      : p.due_date ? dueLabel(p.due_date) : p.owner === meName() ? '종훈님 담당 · 내용 확인 필요'
      : focusDecision(p, comments) ? '종훈님의 결정이 필요해요' : '요청 내용을 확인해 주세요';
    return '<span class="focus-line"' + (flag ? '' : ' data-excerpt="' + p.id + '"') + '>' +
      esc(summary || fallback) + '</span>';
  }
  // 요청 글에만 본문 요약을 붙인다. 느린 응답은 새 목록을 덮지 않는다.
  async function loadFocusLines(d, requests, byPost) {
    if (DEMO || !db || !state.member) return;
    const needed = requests.filter(p => !commentFlagIn(byPost.get(p.id)) && p.homeExcerpt === undefined).slice(0, HOME_ROW_MAX);
    if (!needed.length) return;
    needed.forEach(p => { p.homeExcerpt = ''; });
    try {
      const {data,error} = await db.from('ai_board_posts').select('id,content').in('id', needed.map(p => p.id));
      if (error || state.dash !== d || !state.member) return;
      const lookup = new Map(needed.map(p => [p.id,p]));
      for (const row of data || []) {
        const p = lookup.get(row.id);
        if (!p) continue;
        const line = actSummary(row.content, false).slice(0, 120);
        if (!line || line === focusTitle(p)) continue;
        p.homeExcerpt = line;
        $$('#view-dashboard [data-excerpt="' + row.id + '"]').forEach(el => { el.textContent = line; });
      }
    } catch (_) { /* 본문을 못 받으면 요청 사유를 그대로 둔다. */ }
  }
  const foldKey = 'yescore.home.notices.folded';
  let noticesFolded = false;
  try { noticesFolded = localStorage.getItem(foldKey) === '1'; } catch (_) {}
  function renderHomeNotices(notices) {
    const wrap = $('#home-notice-wrap'), btn = $('#home-fold');
    renderNoticeStrip(notices, '#home-notices');
    wrap.hidden = !notices.length;
    function sync() {
      $('#home-notices').hidden = !notices.length || noticesFolded;
      btn.setAttribute('aria-expanded', String(!noticesFolded));
      btn.innerHTML = noticesFolded ? '공지 ' + notices.length + '건 펼치기' + uiCaret(false) : '공지 접기' + uiCaret(true);
    }
    btn.onclick = () => {
      noticesFolded = !noticesFolded;
      try { localStorage.setItem(foldKey, noticesFolded ? '1' : '0'); } catch (_) {}
      sync();
    };
    sync();
  }

  const FORUM_PAGE = 25;
  let forumLimit = FORUM_PAGE, forumWriter = '', forumReturn = null;
  const forumHash = () => location.hash || '#/';
  /* 2026-12-27 뮤즈 #547: `전체` 탭은 분수(지금 보이는 글 / 전체 글)를 홈 건수·바닥 줄과 같은 전체 글 수 기준으로 보여 준다 */
  function forumMore(total, shownNow, shownOf) {
    if (total > forumLimit) return `<li class="home-more"><button type="button" id="forum-more">글 ${Math.min(FORUM_PAGE,total-forumLimit)}개 더 보기 <span>${shownNow ?? forumLimit} / ${shownOf ?? total}</span></button></li>`;
    return '';
  }
  function forumHot(posts, byPost, enabled) {
    const box = $('#forum-hot');
    const since = Date.now()-NEW_WINDOW_MS;
    const items = enabled ? posts.filter(p=>!isHomeNoticePost(p)).map(p=>({
      p, n:(byPost.get(p.id)||[]).filter(c=>msOf(c.created_at)>=since).length
    })).filter(x=>x.n).sort((a,b)=>b.n-a.n || lastTouch(b.p,byPost.get(b.p.id))-lastTouch(a.p,byPost.get(a.p.id))).slice(0,3) : [];
    box.hidden=!items.length;
    $('#forum-ranks').innerHTML=items.map(({p,n},i)=>`<a href="#/p/${p.id}"><b>${i+1}</b><span>${esc(splitTitle(p.title)||p.title)}</span><small>댓글 ${n}</small></a>`).join('');
  }
  function homeRowHtml(p, comments=[], withDecide) {
    const ub=readBadge(p,comments);
    const request=state.homeRequestIds.has(p.id);
    const category=canonicalCategory(p.category);
    const activity=state.homeTab!=='all';
    const stamp=activity?lastTouch(p,comments):msOf(p.created_at);
    const iso=new Date(stamp).toISOString();
    const when=kstYmd(iso)===todayKstYmd()?kstInputValue(iso).slice(-5):kstYmd(iso).slice(5).replace('-','.');
    const action=activity && stamp>msOf(p.created_at)
      ? (comments.some(c=>msOf(c.created_at)===stamp)?'댓글':'수정') : '';
    const count=comments.length;
    const newComments=ub?.kind==='cmt';
    const href=category==='견적서'?'#/c/'+encodeURIComponent('고객예약')+'?sub='+encodeURIComponent('견적서'):'#/c/'+encodeURIComponent(category);
    return `<li class="feed-item forum-item${ub?' forum-unread':''}" data-forum-id="${p.id}">
      <div class="forum-body">
        <a class="forum-post" href="#/p/${p.id}">${request?focusBadge(p,comments):''}${ub?.kind==='new'?'<span class="forum-n" aria-label="새 글">N</span>':''}${titleParts(request?focusTitle(p):p.title, true)}</a>
        ${withDecide?focusLine(p,comments):''}
        <div class="forum-meta">
          <a href="${href}">${esc(category)}</a>
          ${p.author?`<a class="forum-author" href="#/?writer=${encodeURIComponent(p.author)}" aria-label="${esc(p.author)} 작성 글 보기">${esc(p.author)}</a>`:''}
          <time datetime="${iso}" title="${esc(fmtFull(iso))}">${action?action+' ':''}${when}</time>
        </div>
      </div>
      ${count?`<a class="forum-comments${newComments?' fresh':''}" href="#/p/${p.id}?comments=1" aria-label="댓글 ${count}개${newComments?', 새 댓글 '+ub.n+'개':''} 바로가기"><span>댓글</span><b>${count}</b></a>`:''}
      ${withDecide?decideBarHtml(p,comments,true):''}
    </li>`;
  }

  function renderHome() {
    const d = state.dash;
    if (!d) return;
    const posts = d.posts || [];
    const byPost = postCommentsMap();
    const tab = HOME_TABS.includes(state.homeTab) ? state.homeTab : 'all';

    /* 탭 옆 배지 숫자 — 결정필요 미완료 건수, 아직 안 읽은 새 글·새 댓글 건수 */
    const unread = posts.filter((p) => readBadge(p, byPost.get(p.id))).length;
    const requests = homePostsFor('decide', posts, byPost);
    state.homeRequestIds = new Set(requests.map(p => p.id));
    const visitItems = buildVisitItems(d.visitExtra).filter(v=>v.diff<=14);
    if (!d.visitExtra.incomplete) tileCounts.고객예약 = todayVisits(visitItems);
    const lsum = state.lines ? lineSummary() : null;
    state.homeCounts = {
      lines: lsum ? lsum.due : 0,
      linesOver: lsum ? lsum.over : 0,
      decide: requests.length,
      unread: unread,
      today: homePostsFor('today', posts, byPost).filter((p) => !isQuietPost(p, byPost.get(p.id))).length,
      visit: visitItems.length,
      dev: posts.filter((p) => canonicalCategory(p.category) === '개발').length
    };

    const source = tab === 'decide' ? requests : (tab === 'visit' ? [] : homePostsFor(tab, posts, byPost));
    const list=forumWriter?source.filter(p=>p.author===forumWriter):source;
    const main=tab==='all'&&!forumWriter;
    const writer=$('#forum-writer');
    writer.hidden=!forumWriter;
    writer.textContent=forumWriter+' 작성 글  ×';
    const notices=main?list.filter(isHomeNoticePost).sort((a,b)=>Number(isHomePinned(b))-Number(isHomePinned(a))).slice(0,2):[];
    renderHomeNotices(notices);
    forumHot(list,byPost,main);
    const rows=list.filter(p=>!notices.includes(p));
    if(tab!=='new'||!unread)state.newOnly=false;
    const visible=state.newOnly?rows.filter(p=>readBadge(p,byPost.get(p.id))):rows;
    const row=p=>homeRowHtml(p,byPost.get(p.id),tab==='decide');
    let body='';
    if(tab==='visit'){
      /* 2026-12-26: 방문예정 탭 — 날짜 있는 방문만 D-day(가까운 순, 지난 건 맨 위) */
      body=visitItems.map(visitRowHtml).join('');
    }else if(tab==='today'){
      const fresh=visible.filter(p=>!isQuietPost(p,byPost.get(p.id)));
      const quiet=visible.filter(p=>isQuietPost(p,byPost.get(p.id)));
      body=fresh.slice(0,forumLimit).map(row).join('')+forumMore(fresh.length);
      if(quiet.length){
        body+=`<li class="feed-quiet"><button type="button" class="quiet-toggle" id="home-quiet-toggle" aria-expanded="${!!state.quietOpen}">오래 조용한 글 ${quiet.length}건${uiCaret(!!state.quietOpen)}</button></li>`;
        if(state.quietOpen)body+=quiet.map(row).join('');
      }
    }else if(main&&!state.newOnly){
      const allN=d.capped&&Number.isFinite(d.total)&&d.total>list.length?d.total:list.length;
      body=visible.slice(0,forumLimit).map(row).join('')+forumMore(visible.length,Math.min(forumLimit,visible.length)+notices.length,allN);
    }else{
      body=visible.slice(0,forumLimit).map(row).join('')+forumMore(visible.length);
    }
    if(d.capped && visible.length<=forumLimit && tab==='all'&&!forumWriter)
      body+='<li class="home-more"><a href="#/list?sort=new">이전 게시글 보기</a></li>';
    const unreadN=unread;
    if (tab==='visit' && d.visitExtra.incomplete) body='<li class="feed-loading">일부 방문 일정을 불러오지 못했어요. 새로고침해 주세요.</li>'+body;
    $('#home-rows').innerHTML = body;
    if(tab==='decide')loadFocusLines(d, requests, byPost);

    /* 빈 상태 — 최근활동 탭에서 `안 읽은 글만`을 켰는데 0건이면 따로 안내한다 */
    const totalShown = tab === 'visit' ? visitItems.length : (state.newOnly ? visible.length : list.length);
    const onlyEmpty = tab === 'new' && state.newOnly && !unreadN;
    $('#home-empty').hidden = (tab==='visit' && d.visitExtra.incomplete) || (!onlyEmpty && totalShown > 0);
    $('#home-empty').textContent = onlyEmpty
      ? '안 읽은 새 글·새 댓글이 없습니다. 모두 확인했어요.'
      : (HOME_TAB_EMPTY[tab] || HOME_TAB_EMPTY.all);
    const cnt = $('#home-count');
    /* 2026-12-26 속도·디버깅 7번: 전체 탭은 받아 온 글 상한(500)이 아니라 실제 전체 글 수를 보여 준다 */
    const realTotal = main && !state.newOnly && d.capped && Number.isFinite(d.total) && d.total > totalShown ? d.total : totalShown;
    if (cnt) cnt.innerHTML = `<b>${realTotal}</b>건`;
    const hint = $('#home-hint');
    if (hint) {
      hint.textContent = tab === 'new'
        ? (state.newOnly ? `안 읽은 ${unreadN}건만 보는 중` : (unreadN ? `최근 활동순 · 안 읽음 ${unreadN}건` : '모두 확인했어요'))
        : (HOME_TAB_HINT[tab] || '');
    }

    /* 최근활동 탭 상단 `안 읽은 글만` / `전체 보기` 칩 */
    const chip = $('#home-unread-only');
    if (chip) {
      const on = tab === 'new' && !!state.newOnly;
      chip.hidden = !(tab === 'new' && (unreadN > 0 || on));
      chip.classList.toggle('on', on);
      chip.setAttribute('aria-pressed', String(on));
      chip.textContent = on ? '전체 보기' : '안 읽은 글만';
    }

    const readBtn = $('#dash-fresh-read');
    if (readBtn) readBtn.hidden = unread === 0;

    /* 2026-12-27 뮤즈 #547: 바닥 줄도 '받아 온 글·댓글 수'가 아니라 전체 글·전체 댓글 수 — 홈 건수와 같은 기준 */
    const footPosts = d.capped && Number.isFinite(d.total) ? d.total : posts.length;
    const footCmts = d.capped && Number.isFinite(d.cmtTotal) ? d.cmtTotal : (d.cmts || []).length;
    $('#dash-foot-text').textContent = `기준 ${fmtFull(d.at.toISOString())} · 전체 글 ${footPosts}건 · 댓글 ${footCmts}건`;
    const cleanBtn = $('#dash-cleanup');
    if (cleanBtn) {
      const n = cleanupCandidates().length;
      cleanBtn.hidden = !n;
      cleanBtn.textContent = `정리할 글 ${n}건`;
    }
    renderFreshBanner();
    buildTabs();   /* 탭 옆 배지를 새 숫자로 다시 그린다 */
    warmLinesBadge();
  }

  /* 2026-12-31 #689: 회선 화면을 아직 안 열었어도 홈 '회선' 배지용으로 회선 목록을 한 번만 조용히 읽는다(몇 줄뿐) */
  function warmLinesBadge() {
    if (state.lines || state.linesWarm) return;
    state.linesWarm = true;
    Promise.all([
      db.from('lines').select('*').order('created_at', { ascending: false }),
      db.from('line_addons').select('*').order('created_at', { ascending: false })
    ]).then(([resL, resA]) => {
      if (resL.error || resA.error || state.lines) return;
      state.lines = { lines: resL.data || [], addons: resA.data || [], at: new Date() };
      state.linesDirty = false;
      const s = lineSummary();
      state.homeCounts = Object.assign({}, state.homeCounts, { lines: s.due, linesOver: s.over });
      buildTabs();
    }).catch(() => {});
  }

  /* ---------- 2026-12-12 개선 3: 돌아오면 자동 새로고침 + `새 글·새 댓글` 한 줄 ----------
     휴대폰에서 게시판을 열어 둔 채 다른 앱에 갔다 오면(visibilitychange) 1분 이상 지났을 때만 조용히 다시 읽는다.
     그사이 새로 들어온 글·댓글 수를 홈 맨 위 한 줄로 보여 주고, 누르면 `최근활동` 탭으로 간다.
     본문·글쓰기 화면은 쓰던 내용이 날아가지 않게 건드리지 않는다. */
  const AUTO_REFRESH_MIN_MS = 60 * 1000;
  function renderFreshBanner() {
    const el = $('#home-fresh');
    if (!el) return;
    const f = state.fresh;
    if (!f || (!f.posts && !f.cmts)) { el.hidden = true; return; }
    const parts = [];
    if (f.posts) parts.push(`새 글 ${f.posts}건`);
    if (f.cmts) parts.push(`새 댓글 ${f.cmts}건`);
    el.innerHTML = `<span class="hf-dot" aria-hidden="true"></span><b>${parts.join(' · ')}</b> 들어왔어 <span class="hf-go">최근활동 보기 ›</span>`;
    el.hidden = false;
  }
  async function autoRefreshOnReturn() {
    if (document.visibilityState !== 'visible' || !state.session || anyModalOpen()) return;
    if (state.view === 'dashboard' && state.dash) {
      if (Date.now() - state.dash.at.getTime() < AUTO_REFRESH_MIN_MS) return;
      const prevMax = state.dash.posts.reduce((m, p) => Math.max(m, p.id), 0);
      const prevCmtMax = (state.dash.cmts || []).reduce((m, c) => Math.max(m, Number(c.id) || 0), 0);
      await loadDashboard(true);
      if (!state.dash || state.view !== 'dashboard') return;
      const np = state.dash.posts.filter((p) => p.id > prevMax).length;
      const nc = (state.dash.cmts || []).filter((c) => (Number(c.id) || 0) > prevCmtMax).length;
      const old = state.fresh || { posts: 0, cmts: 0 };
      state.fresh = { posts: old.posts + np, cmts: old.cmts + nc };
      renderFreshBanner();
    } else if (state.view === 'list' && state.loaded) {
      if (state.listAt && Date.now() - state.listAt < AUTO_REFRESH_MIN_MS) return;
      state.listAt = Date.now();
      loadPosts();
    }
  }

  /* ---------- 2026-12-12 개선 5: 오래 조용한 미완료 글 정리 창 ----------
     완료가 아니고, 규칙·공지·고정 글이 아니고, 작성·수정·댓글이 7일 넘게 없는 글.
     목록만 보여 주고, 종훈 님이 고른 글만 `완료` 댓글 + 상태 완료로 바꾼다(되돌리기 7초). 처음엔 아무것도 안 골라져 있다. */
  const CLEANUP_MS = 7 * 24 * 60 * 60 * 1000;
  function cleanupCandidates() {
    const d = state.dash;
    if (!d) return [];
    const byPost = postCommentsMap();
    const isRule = (p) => p.id === RULE_POST_ID || RULE_TAGS.some((t) => String(p.title).includes(t));
    return (d.posts || []).filter((p) => p.status !== '완료' && !p.is_pinned && !isRule(p)
        && !isDonePost(byPost.get(p.id))
        && Date.now() - lastTouch(p, byPost.get(p.id)) >= CLEANUP_MS)
      .sort((a, b) => lastTouch(a, byPost.get(a.id)) - lastTouch(b, byPost.get(b.id)));
  }
  function syncCleanupCount() {
    const boxes = $$('#cleanup-list input[type=checkbox]');
    const n = boxes.filter((b) => b.checked).length;
    $('#cleanup-count').textContent = `${n}건 선택`;
    $('#cleanup-all').textContent = boxes.length && n === boxes.length ? '전체 해제' : '전체 선택';
    const run = $('#cleanup-run');
    run.disabled = !n;
    run.textContent = n ? `선택한 ${n}건 완료 처리` : '선택한 글 완료 처리';
  }
  function openCleanup() {
    const byPost = postCommentsMap();
    const list = cleanupCandidates();
    $('#cleanup-list').innerHTML = list.length ? list.map((p) => {
      const days = Math.floor((Date.now() - lastTouch(p, byPost.get(p.id))) / 86400000);
      return `<li class="cleanup-item">
          <label class="cleanup-row">
            <input type="checkbox" value="${p.id}">
            <span class="cleanup-main">
              <span class="cleanup-title">${esc(splitTitle(p.title))}</span>
              <span class="cleanup-meta">[${esc(canonicalCategory(p.category))}] ${esc(canonicalAuthor(p.author || ''))} · ${esc(p.status || '상태 없음')} · #${p.id} · <b>${days}일째 조용</b></span>
            </span>
          </label>
          <a class="cleanup-open" href="#/p/${p.id}" data-cleanup-close>열기</a>
        </li>`;
    }).join('') : '<li class="cleanup-empty">정리할 글이 없어.</li>';
    $('#cleanup-all').hidden = !list.length;
    syncCleanupCount();
    openModal('#cleanup-modal');
  }
  let cleanupBusy = false;
  async function runCleanup() {
    const ids = $$('#cleanup-list input[type=checkbox]').filter((el) => el.checked).map((el) => Number(el.value));
    if (!ids.length || cleanupBusy) return;
    if (!confirm(`고른 ${ids.length}건을 완료로 바꿀까?\n글마다 '완료' 댓글이 하나씩 달려. (7초 안에 되돌리기 가능)`)) return;
    cleanupBusy = true;
    const run = $('#cleanup-run');
    run.disabled = true;
    run.textContent = '처리 중…';
    const me = meName();
    const done = [];   /* { id, prev, cid } — 되돌리기용 */
    let fail = 0;
    try {
      for (const id of ids) {
        const p = ((state.dash && state.dash.posts) || []).find((x) => x.id === id);
        if (!p) { fail++; continue; }
        try {
          const { data, error } = await db.from('ai_board_comments')
            .insert({ post_id: id, author: me, content: '완료: 일주일 넘게 조용한 글 정리' }).select('id').single();
          if (error) throw error;
          const cid = data && data.id;
          const { error: e2 } = await db.from('ai_board_posts').update({ status: '완료' }).eq('id', id);
          if (e2) { if (cid) await db.from('ai_board_comments').delete().eq('id', cid); throw e2; }
          done.push({ id, prev: p.status ?? null, cid });
        } catch (err) {
          if (isAuthError(err)) { closeModal('#cleanup-modal'); forceLogin(); return; }
          fail++;
        }
      }
    } finally {
      cleanupBusy = false;
    }
    closeModal('#cleanup-modal');
    state.dashDirty = true; tileStamp = 0; state.dirty = true; state.archDirty = true;
    await loadDashboard(true);
    const msg = `${done.length}건 완료 처리${fail ? ` · ${fail}건 실패` : ''}`;
    if (!done.length) { toast(msg); return; }
    toastUndo(msg, async () => {
      for (const x of done) {
        if (x.cid) await db.from('ai_board_comments').delete().eq('id', x.cid);
        await db.from('ai_board_posts').update({ status: x.prev }).eq('id', x.id);
      }
      state.dashDirty = true; tileStamp = 0; state.dirty = true; state.archDirty = true;
      await loadDashboard(true);
    });
  }

  /* ---------- 결산·자료실 (#/archive) ----------
     누적성 자료만 골라 월별로 모아 보여 준다. 판정 기준(2026-11-27 종훈 님 요청):
     ① 말머리 `일일보고`(옛 `결산`) 또는 `세무` ② 제목에 [매입기록]·[결산]·[자료]·[시세]·고정 기준 등이 들어간 글. */
  function isArchivePost(p) {
    if (!p) return false;
    const title = String(p.title || '');
    if (canonicalCategory(p.category) === '일일보고' || canonicalCategory(p.category) === '세무') return true;
    if (ARCHIVE_SKIP_RE.test(title)) return false;
    return ARCHIVE_TITLE_RE.test(title);
  }

  function archKindsOf(p) {
    const t = String(p.title || '');
    const keys = ARCH_KINDS.filter((k) => k.re.test(t)).map((k) => k.key);
    if (!keys.length) keys.push('tax');   // 분류 낱말이 없는 결산 글은 결산·세무로 본다
    return keys;
  }

  /* 세 탭(💰 핵심 결산 / 🗓️ 일일 브리핑·일일결산 / ✅ 완료 기록) 중 어느 쪽을 보여 줄지 — 2026-12-01 */
  function archTabKey() {
    return state.archTab === 'history' || state.archTab === 'daily' ? state.archTab : 'core';
  }
  function applyArchTab() {
    const tab = archTabKey();
    $$('#arch-modes button').forEach((b) => {
      const on = b.dataset.archMode === tab;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    const panes = { core: '#arch-pane-core', daily: '#arch-pane-daily', history: '#arch-pane-history' };
    Object.keys(panes).forEach((k) => {
      const el = $(panes[k]);
      if (el) el.hidden = k !== tab;
    });
    const posts = (state.arch && state.arch.posts) || [];
    const dailyN = state.arch ? posts.filter(isDailyReportPost).length : 0;
    const coreN = state.arch ? posts.length - dailyN : 0;
    const coreEl = $('#arch-mode-core-n');
    if (coreEl) coreEl.textContent = state.arch ? String(coreN) : '…';
    const dailyEl = $('#arch-mode-daily-n');
    if (dailyEl) dailyEl.textContent = state.arch ? String(dailyN) : '…';
    const histN = $('#arch-mode-hist-n');
    if (histN) histN.textContent = state.issues ? String(issueStoreDone().length) : '…';
  }

  /* 2026-12-30 뮤즈 #670-1 (종훈 '셋 다 고쳐'): 탭을 옮기면 검색어를 비운다.
     세 탭이 검색어를 같이 쓰던 것(12-19 #369) 때문에 없는 단어가 다른 탭까지 따라가 목록이 텅 비어 보였다.
     같은 탭으로 돌아올 때(글 상세 → 목록)는 검색어를 그대로 둔다. */
  function setArchTab(want) {
    const tab = want === 'history' || want === 'daily' ? want : 'core';
    if (tab !== archTabKey()) { state.archQ = ''; state.archHistQ = ''; }
    state.archTab = tab;
  }

  /* 결산·자료실 세 탭 이동 — 상단 그리드 아래 소제목 탭(#nav-arch-row)에서 부른다 (2026-12-07) */
  function selectArchMode(want) {
    const tab = want === 'history' || want === 'daily' ? want : 'core';
    if (tab === archTabKey()) { renderArchive(); return; }
    setArchTab(tab);
    const target = `#/archive?tab=${tab}`;
    if (location.hash === target) renderArchive();
    else location.hash = target;
  }

  /* 자료실 후보 글 — 서버가 자료 말머리·낱말로 1차로 골라 준 것만, 1000건씩 이어 받는다 (2026-12-19 1안).
     Supabase는 한 번에 1000줄까지만 주므로 1000줄이 꽉 차면 다음 1000줄을 더 받는다(자료 글이 1000건 넘을 때만).
     서버 거름이 실패하면(문법 오류 등) 예전처럼 최근 1000건을 받아 화면에서 고른다. */
  const ARCH_SELECT = 'id,category,author,title,is_pinned,created_at,status,priority,owner,due_date';
  async function fetchArchiveCandidates() {
    const cats = [];
    ARCHIVE_SERVER_CATS.forEach((c) => { cats.push(c); (CATEGORY_ALIASES[c] || []).forEach((o) => cats.push(o)); });
    const orExpr = cats.map((c) => `category.eq.${c}`).concat(`title.imatch."${ARCHIVE_SERVER_TITLE}"`).join(',');
    const rows = [];
    for (let from = 0; from < 20000; from += 1000) {
      const r = await db.from('ai_board_posts').select(ARCH_SELECT)
        .or(orExpr)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(from, from + 999);
      if (r.error) {
        if (isAuthError(r.error)) return r;
        console.warn('[자료실] 서버 거름 실패 — 최근 1000건 방식으로 다시 읽음', r.error);
        return db.from('ai_board_posts').select(ARCH_SELECT)
          .order('created_at', { ascending: false })
          .limit(1000);
      }
      const d = r.data || [];
      rows.push.apply(rows, d);
      if (d.length < 1000) break;
    }
    return { data: rows, error: null };
  }

  async function loadArchive(force) {
    showView('archive');
    applyArchTab(); /* 딥링크(?tab=history)로 들어와도 자료 탭이 잠깐 보이지 않게 바로 전환 (2026-11-28) */
    const needPosts = !!force || !state.arch || state.archDirty;
    const needIssues = !!force || !state.issues || state.issuesDirty;
    if (!needPosts && !needIssues) { renderArchive(); return; }
    if (!state.arch) {
      $('#arch-list').hidden = false;
      $('#arch-list').innerHTML = '<div class="dash-loading">불러오는 중…</div>';
      $('#arch-empty').hidden = true;
      const dbox = $('#arch-daily-list');
      if (dbox) { dbox.hidden = false; dbox.innerHTML = '<div class="dash-loading">불러오는 중…</div>'; }
      const dempty = $('#arch-daily-empty');
      if (dempty) dempty.hidden = true;
    }
    if (needIssues && !state.issues) {
      const hbox = $('#arch-history-list');
      if (hbox) hbox.innerHTML = '<div class="dash-loading">불러오는 중…</div>';
      const hempty = $('#arch-history-empty');
      if (hempty) hempty.hidden = true;
    }

    const [postRes, issRes] = await Promise.all([
      needPosts ? fetchArchiveCandidates() : Promise.resolve(null),
      needIssues ? db.from('issues').select('*').order('created_at', { ascending: false }) : Promise.resolve(null)
    ]);

    if (postRes) {
      const { data, error } = postRes;
      if (error) {
        if (isAuthError(error)) return forceLogin();
        if (isSetupError(error)) {
          $('#setup-error-detail').textContent = errText(error);
          showScreen('#screen-setup');
          return;
        }
        $('#arch-list').innerHTML = `<div class="dash-loading">불러오지 못했습니다: ${esc(error.message || '')}</div>`;
      } else {
        const posts = (data || []).filter(isArchivePost);
        const counts = await fetchCommentCounts(posts.map((p) => p.id));
        state.arch = { posts, counts, at: new Date() };
        state.archDirty = false;
      }
    }

    if (issRes) {
      const { data, error } = issRes;
      if (error) {
        if (isAuthError(error)) return forceLogin();
        const msg = (error.code === '42501' || error.code === 'PGRST301')
          ? '완료 기록을 볼 권한이 없습니다. (Supabase RLS)'
          : (error.message || String(error));
        $('#arch-history-list').innerHTML = `<div class="dash-loading">불러오지 못했습니다: ${esc(msg)}</div>`;
      } else {
        state.issues = { list: data || [], at: new Date() };
        state.issuesDirty = false;
      }
    }

    renderArchive();
  }

  /* 결산·자료실 목록 한 벌(월별 묶음) — 💰 핵심 결산 / 🗓️ 일일 브리핑 두 탭이 같은 모양을 쓴다 (2026-12-01)
     kindLabel: 글마다 앞의 작은 분류 칩 글자를 바꾸고 싶을 때(일일 탭은 브리핑·일일)
     2026-12-19 (뮤즈 #368): 달마다 접는 상자(<details>). 맨 위(최근) 달만 펼치고 지난 달은 접어 둔다.
     직접 펼치거나 접은 달은 state.archOpen에 기억, 검색 중에는 모두 펼친다. */
  const ARCH_MONTH_PAGE = 0; /* 0 = 달마다 전부 그림. 숫자면 그 건수만 그리고 `더보기` */
  function archiveRowsHtml(list, counts, kindLabel, opts) {
    const o = opts || {};
    const groups = new Map();
    list.forEach((p) => {
      const d = new Date(p.created_at);
      const key = isNaN(d) ? '날짜 없음' : `${d.getFullYear()}년 ${d.getMonth() + 1}월`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(p);
    });
    const kindOf = (p) => {
      const keys = archKindsOf(p);
      return ARCH_KINDS.find((k) => k.key === keys[0]) || ARCH_KINDS[0];
    };
    const remembered = state.archOpen || {};
    return [...groups.entries()].map(([month, arr], gi) => {
      const open = o.openAll ? true : (month in remembered ? remembered[month] : gi === 0);
      const page = ARCH_MONTH_PAGE > 0 && !o.openAll ? ARCH_MONTH_PAGE : 0;
      const rest = page && arr.length > page ? arr.length - page : 0;
      return `
      <details class="arch-group" data-arch-month="${esc(month)}"${open ? ' open' : ''}>
        <summary class="arch-month"><span class="arch-month-t">${esc(month)}</span><span class="arch-month-n">${arr.length}건</span><span class="arch-month-caret" aria-hidden="true"></span></summary>
        <ul class="arch-rows">${arr.map((p, i) => {
          const k = kindOf(p);
          const cc = counts.get(p.id) || 0;
          const kindText = (kindLabel && kindLabel(p)) || k.short;
          return `<li class="arch-item${rest && i >= page ? ' arch-item-more' : ''}"><a class="arch-link" href="#/p/${p.id}">
            <span class="arch-kind kind-${k.key}">${esc(kindText)}</span>
            <span class="arch-title">${p.is_pinned ? '📌 ' : ''}${esc(p.title)}</span>
            <span class="arch-meta"><span class="arch-meta-l">${catChip(p.category)}${badge(p.author)}${cc ? `<span class="arch-cmt">💬 ${cc}</span>` : ''}${flagChips(p, { noOwner: true, noPriority: true })}</span><span class="arch-meta-r">${fmtShort(p.created_at)}</span></span>
          </a></li>`;
        }).join('')}${rest ? `<li class="arch-more-row"><button type="button" class="arch-more" data-arch-more>더보기 <span class="arch-more-n">${rest}건 더</span></button></li>` : ''}</ul>
      </details>`;
    }).join('');
  }

  /* 자료실 제목 검색 — 띄어쓰기·대소문자 무시, 이미 받은 목록 안에서만 (2026-12-19) */
  function archMatch(p, q) {
    if (!q) return true;
    const norm = (v) => String(v || '').toLowerCase().replace(/\s+/g, '');
    return norm(p.title).includes(q);
  }

  function renderArchive() {
    applyArchTab();
    $$('.arch-search').forEach((inp) => { if (inp.value !== (state.archQ || '')) inp.value = state.archQ || ''; });
    const histInp = $('#arch-hist-search');
    if (histInp && histInp.value !== (state.archHistQ || '')) histInp.value = state.archHistQ || '';
    const a = state.arch;
    if (!a) return;
    const posts = a.posts || [];
    const counts = a.counts || new Map();
    const filter = state.archFilter || 'all';
    const qRaw = String(state.archQ || '').trim();
    const q = qRaw.toLowerCase().replace(/\s+/g, '');
    /* 2026-12-01: 매일 쌓이는 브리핑·일일결산과 다시 찾아볼 돈·세무 자료를 갈라 둔다 */
    const daily = posts.filter(isDailyReportPost).filter((p) => archMatch(p, q));
    const core = posts.filter((p) => !isDailyReportPost(p)).filter((p) => archMatch(p, q));
    const countFor = (key) => (key === 'all' ? core.length : core.filter((p) => archKindsOf(p).includes(key)).length);

    $$('#arch-filters .arch-filter').forEach((b) => {
      const on = b.dataset.arch === filter;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
      const n = $('.arch-n', b);
      if (n) n.textContent = String(countFor(b.dataset.arch));
    });

    const list = core.filter((p) => filter === 'all' || archKindsOf(p).includes(filter));
    const noHit = (n) => `<div class="arch-nohit">“${esc(qRaw)}” 제목에 맞는 글이 없습니다.</div>`;
    $('#arch-list').innerHTML = list.length ? archiveRowsHtml(list, counts, null, { openAll: !!q }) : (q ? noHit() : '');
    $('#arch-list').hidden = list.length === 0 && !q;
    $('#arch-empty').hidden = list.length > 0 || !!q;
    const foot = $('#arch-foot');
    if (foot) {
      const sameAll = list.length === core.length;
      foot.textContent = `기준 ${fmtFull(a.at.toISOString())} · ` + (q ? `검색 결과 ${list.length}건` : `핵심 결산 ${core.length}건` + (sameAll ? '' : ` · 지금 보기 ${list.length}건`));
    }

    const dailyBox = $('#arch-daily-list');
    if (dailyBox) {
      dailyBox.innerHTML = daily.length
        ? archiveRowsHtml(daily, counts, (p) => (/브리핑/.test(String(p.title)) ? '브리핑' : '일일'), { openAll: !!q })
        : (q ? noHit() : '');
      dailyBox.hidden = daily.length === 0 && !q;
      const dEmpty = $('#arch-daily-empty');
      if (dEmpty) dEmpty.hidden = daily.length > 0 || !!q;
      const dFoot = $('#arch-daily-foot');
      if (dFoot) dFoot.textContent = `기준 ${fmtFull(a.at.toISOString())} · ` + (q ? `검색 결과 ${daily.length}건` : `일일 브리핑·일일결산 ${daily.length}건`);
    }
    renderIssueHistory();
  }

  /* ---------- 회선 관리 (#/lines) — 2026-11-28 러버블 yescom-game-hq /lines 통합 ----------
     테이블(실측): lines 30컬럼 · line_addons 11컬럼(line_id FK, user_id 없음). 부가서비스는 별도 테이블. */
  const LINE_TYPES = ['약정', '가개통'];
  const LINE_GROUPS = ['SK', 'KT', 'LG', '알뜰'];
  const LINE_GROUP_LABEL = { SK: 'SKT', KT: 'KT', LG: 'LGU+' };
  const LINE_FILTERS = ['전체', '약정', '가개통', '완료'];

  const digitsOnly = (v) => String(v == null ? '' : v).replace(/[^0-9]/g, '');

  function fmtPhone(v) {
    const d = digitsOnly(v);
    if (!d) return '';
    if (d.startsWith('02')) {
      if (d.length <= 2) return d;
      if (d.length <= 5) return `02-${d.slice(2)}`;
      if (d.length <= 9) return `02-${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
      return `02-${d.slice(2, 6)}-${d.slice(6, 10)}`;
    }
    if (d.length <= 3) return d;
    if (d.length <= 7) return `${d.slice(0, 3)}-${d.slice(3)}`;
    if (d.length === 10) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
    return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7, 11)}`;
  }

  function won(n) {
    const v = Number(n || 0);
    return `${(Number.isFinite(v) ? v : 0).toLocaleString('ko-KR')}원`;
  }

  function ymdDate(s) {
    const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return isNaN(d.getTime()) ? null : d;
  }
  function todayYmd() {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  function daysUntil(s) {
    const d = ymdDate(s);
    const t = ymdDate(todayYmd());
    if (!d || !t) return null;
    return Math.round((d.getTime() - t.getTime()) / 86400000);
  }
  function addDaysYmd(s, n) {
    const d = ymdDate(s);
    const num = Number(n);
    if (!d || !Number.isFinite(num)) return null;
    d.setDate(d.getDate() + num);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  function fmtDot(s) {
    const d = ymdDate(s);
    return d ? `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}` : '';
  }
  function ddayText(diff) {
    if (diff == null) return '';
    return diff < 0 ? `${-diff}일 지남` : diff === 0 ? '오늘' : `D-${diff}`;
  }
  function ddayClass(diff) {
    if (diff == null) return '';
    if (diff <= 0) return 'is-over';      // 지남·오늘 — 레드
    if (diff <= 30) return 'is-r30';      // 30일 이내 — 코랄
    if (diff <= 60) return 'is-r60';      // 60일 이내 — 앰버
    return 'is-far';                      // 여유 — 차분한 슬레이트
  }

  /* --- 회선 데이터 헬퍼 --- */
  function lineStore() {
    return state.lines || { lines: [], addons: [], at: null };
  }
  function lineById(id) {
    return lineStore().lines.find((l) => String(l.id) === String(id)) || null;
  }
  function lineActiveAddons(lineId) {
    return lineStore().addons.filter((a) => String(a.line_id) === String(lineId) && a.is_active && !a.removed_at);
  }
  function lineRemovedAddons(lineId) {
    return lineStore().addons.filter((a) => String(a.line_id) === String(lineId) && (!a.is_active || a.removed_at));
  }
  function lineAddonFee(lineId) {
    return lineActiveAddons(lineId).reduce((s, a) => s + (Number(a.monthly_fee) || 0), 0);
  }
  function lineTotalFee(l) {
    return (Number(l.monthly_fee) || 0) + lineAddonFee(l.id);
  }
  function lineIsDone(l) {
    return !l.is_active || l.status === '완료';
  }
  function lineStatusLabel(l) {
    if (lineIsDone(l)) return '완료';
    return l.line_type === '약정' ? '유지중' : '진행중';
  }
  /* 다음에 챙길 날짜 하나 — 가개통은 요금제 변경·부가 삭제·유지 마감 중 가장 급한 것 */
  function lineNextDate(l) {
    const out = [];
    if (l.line_type === '약정') {
      if (l.contract_end_date) out.push({ label: '만기', short: '만기', date: l.contract_end_date, diff: daysUntil(l.contract_end_date) });
    } else {
      if (l.plan_change_available_date && !l.plan_changed_at) {
        out.push({ label: '요금제 변경', short: '요금제 변경', date: l.plan_change_available_date, diff: daysUntil(l.plan_change_available_date) });
      }
      lineActiveAddons(l.id).forEach((a) => {
        if (a.removable_date) out.push({ label: `${a.addon_name} 삭제`, short: '부가 삭제', addon: a.addon_name, date: a.removable_date, diff: daysUntil(a.removable_date) });
      });
      if (l.maintenance_end_date) {
        const d = daysUntil(l.maintenance_end_date);
        out.push({ label: d != null && d < 0 ? '회선 유지기간 경과' : '회선 유지 마감', short: '유지 마감', date: l.maintenance_end_date, diff: d });
      }
    }
    const list = out.filter((x) => x.diff != null);
    if (!list.length) return null;
    list.sort((a, b) => {
      const ra = a.diff < 0 ? 0 : 1;
      const rb = b.diff < 0 ? 0 : 1;
      return ra === rb ? a.diff - b.diff : ra - rb;
    });
    return list[0];
  }

  /* --- 모달 공통 --- */
  function anyModalOpen() {
    return $$('.ln-modal').some((m) => !m.hidden);
  }
  function openModal(sel) {
    const m = $(sel);
    if (!m) return;
    m.hidden = false;
    document.body.classList.add('modal-open');
  }
  function closeModal(sel) {
    const m = $(sel);
    if (m) m.hidden = true;
    if (!anyModalOpen()) document.body.classList.remove('modal-open');
    if (!anyModalOpen()) state.lineOpenId = null;
  }
  function closeAllModals() {
    $$('.ln-modal').forEach((m) => { m.hidden = true; });
    document.body.classList.remove('modal-open');
    state.lineOpenId = null;
  }

  /* --- 불러오기 --- */
  function lineLoadError(error) {
    if (!error) return '알 수 없는 오류';
    if (error.code === '42501' || error.code === 'PGRST301') return '회선 데이터에 접근할 권한이 없습니다. (Supabase RLS)';
    return error.message || String(error);
  }

  /* ---------- 고객관리 (#/customers) — 2026-12-30 제로노트 실자료 ----------
     화면·계산은 customers.js 가 맡는다. 실자료는 Supabase xeronote_* 표에서 읽는다.
     표마다 RLS 로 종훈 계정(auth.uid)만 SELECT 할 수 있고, 공개 게시판 표(ai_board_*)·board-api 와는 분리돼 있다. */
  var cust = null;
  const LEDGER_DRAFT = 'yes-core:ledger:tab:v1';
  function clearCustomerSession() {
    try { window.sessionStorage.removeItem(LEDGER_DRAFT); } catch (_) {}
    cust?.clearSession?.();
  }
  async function fetchXeronote(name) {
    const out = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db.from(name).select('*').order('id', { ascending: true }).range(from, from + 999);
      if (error) throw error;
      out.push(...(data || []));
      if (!data || data.length < 1000) break;
    }
    return out;
  }
  async function loadXeronoteData() {
    const [customers, sales, settle, vendors] = await Promise.all([
      fetchXeronote('xeronote_customers'),
      fetchXeronote('xeronote_sales_profit'),
      fetchXeronote('xeronote_settlement_list'),
      fetchXeronote('xeronote_vendors')
    ]);
    return { customers, sales, settle, vendors };
  }
  function loadCustomers(tab) {
    showView('customers');
    if (!cust && window.createCustomers) {
      cust = window.createCustomers({ host: $('#cust-body'), row: $('#nav-cust-row'), esc, today: todayKstYmd,
        account: () => state.session?.user?.id, draftKey: LEDGER_DRAFT,
        load: (DEMO || !db) ? null : loadXeronoteData });
    }
    if (cust) cust.show(tab || '');
    else $('#cust-body').innerHTML = '<p class="cu-empty">고객관리 화면을 불러오지 못했어요. 새로고침해 주세요.</p>';
  }

  async function loadLines(force) {
    showView('lines');
    if (state.lines && !force && !state.linesDirty) { renderLines(); return; }
    if (!state.lines) {
      $('#ln-list').innerHTML = '<li class="ln-loading">불러오는 중…</li>';
      $('#ln-list').hidden = false;
      $('#ln-empty').hidden = true;
    }

    const [resL, resA] = await Promise.all([
      db.from('lines').select('*').order('created_at', { ascending: false }),
      db.from('line_addons').select('*').order('created_at', { ascending: false })
    ]);

    if (resL.error || resA.error) {
      const error = resL.error || resA.error;
      if (isAuthError(error)) return forceLogin();
      if (isSetupError(error)) {
        $('#ln-list').innerHTML = '<li class="ln-loading">회선 테이블(`lines`)이 아직 없습니다. Supabase에 러버블 회선관리 스키마가 있는지 확인해 주세요.</li>';
        return;
      }
      $('#ln-list').innerHTML = `<li class="ln-loading">회선을 불러오지 못했습니다: ${esc(lineLoadError(error))}</li>`;
      return;
    }

    state.lines = { lines: resL.data || [], addons: resA.data || [], at: new Date() };
    state.linesDirty = false;
    renderLines();
  }

  /* --- 목록 --- */
  function lineSummary() {
    const all = lineStore().lines;
    const active = all.filter((l) => !lineIsDone(l));
    const ids = new Set(active.map((l) => String(l.id)));
    const lineFee = active.reduce((s, l) => s + (Number(l.monthly_fee) || 0), 0);
    const addonFee = lineStore().addons
      .filter((a) => a.is_active && !a.removed_at && ids.has(String(a.line_id)))
      .reduce((s, a) => s + (Number(a.monthly_fee) || 0), 0);
    /* 2026-12-20 뮤즈 #386 ①: 날짜 지난 건(diff<0)도 '챙길 일'에 센다 */
    let over = 0;
    let within30 = 0;
    active.forEach((l) => {
      const n = lineNextDate(l);
      if (!n) return;
      if (n.diff < 0) over += 1;
      else if (n.diff <= 30) within30 += 1;
    });
    return {
      active: active.length,
      contract: active.filter((l) => l.line_type === '약정').length,
      prepaid: active.filter((l) => l.line_type === '가개통').length,
      done: all.length - active.length,
      within30,
      over,
      due: over + within30,
      lineFee,
      addonFee,
      total: lineFee + addonFee
    };
  }

  /* 가개통 유지 진행률 — 개통일부터 유지일수까지 */
  function lineProgress(l) {
    if (l.line_type !== '가개통' || !l.activation_date) return null;
    const passed = daysUntil(l.activation_date);
    if (passed == null) return null;
    const used = -passed;
    if (used < 0) return null;
    const goal = l.maintenance_days == null ? 0 : Number(l.maintenance_days);
    if (!goal || goal <= 0) return { used, goal: 0, pct: 0, rest: null };
    return { used, goal, pct: Math.max(2, Math.min(100, (used / goal) * 100)), rest: goal - used };
  }
  function lineProgressHtml(l) {
    const p = lineProgress(l);
    if (!p || !p.goal) return '';
    const done = p.rest <= 0;
    const restText = done ? (p.rest === 0 ? '오늘 유지 완료' : `${-p.rest}일 지남`) : `잔여 ${p.rest}일`;
    return `<div class="lnc-prog${done ? ' is-done' : ''}">
      <div class="lnc-prog-top">
        <span class="lnc-prog-k">유지 <b>${p.used}일</b> / ${p.goal}일</span>
        <span class="lnc-prog-r">${esc(restText)}</span>
      </div>
      <div class="lnc-bar"><span style="width:${Math.round(p.pct)}%"></span></div>
    </div>`;
  }

  /* 전화번호 원터치 복사 (카드·상세 모달) */
  function copyPhone(raw) {
    const d = digitsOnly(raw);
    if (!d) return;
    const ok = () => toast('전화번호를 복사했어: ' + fmtPhone(d));
    const fallback = () => {
      try {
        const ta = document.createElement('textarea');
        ta.value = d;
        ta.setAttribute('readonly', 'readonly');
        ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
        document.body.appendChild(ta);
        ta.select();
        const done = document.execCommand('copy');
        document.body.removeChild(ta);
        if (done) ok(); else toast('복사가 막혔어. 번호를 길게 눌러 복사해 줘.');
      } catch (err) {
        toast('복사가 막혔어. 번호를 길게 눌러 복사해 줘.');
      }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(d).then(ok).catch(fallback);
    } else {
      fallback();
    }
  }

  function linesForFilter() {
    const all = lineStore().lines;
    const active = all.filter((l) => !lineIsDone(l));
    const f = state.linesFilter || '전체';
    let list = f === '완료' ? all.filter((l) => lineIsDone(l))
      : f === '약정' ? active.filter((l) => l.line_type === '약정')
        : f === '가개통' ? active.filter((l) => l.line_type === '가개통')
          : f === '임박' ? active.filter((l) => { const n = lineNextDate(l); return !!n && n.diff <= 30; })
            : active;
    const g = state.linesGroup || '';
    if (g) list = list.filter((l) => String(l.provider_group || '') === g);
    const q = (state.linesQ || '').trim().toLowerCase();
    if (q) {
      list = list.filter((l) => [l.owner_name, l.name, l.phone_number, fmtPhone(l.phone_number), l.provider_name, LINE_GROUP_LABEL[l.provider_group], l.memo]
        .filter(Boolean).join(' ').toLowerCase().includes(q));
    }
    if (state.linesSort === 'fee') {
      return [...list].sort((a, b) => {
        const d = lineTotalFee(b) - lineTotalFee(a);
        if (d) return d;
        const na = lineNextDate(a);
        const nb = lineNextDate(b);
        return (na ? na.diff : 1e9) - (nb ? nb.diff : 1e9);
      });
    }
    if (f === '완료') {
      return [...list].sort((a, b) => new Date(b.completed_at || b.updated_at || 0).getTime() - new Date(a.completed_at || a.updated_at || 0).getTime());
    }
    return [...list].sort((a, b) => {
      const na = lineNextDate(a);
      const nb = lineNextDate(b);
      const rank = (l, n) => (n && n.diff < 0 ? 0 : n ? 1 : l.line_type === '약정' && l.contract_end_date ? 2 : 3);
      const ra = rank(a, na);
      const rb = rank(b, nb);
      if (ra !== rb) return ra - rb;
      if (na && nb && na.diff !== nb.diff) return na.diff - nb.diff;
      return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
    });
  }

  const LINE_NET_CLASS = { SK: 'is-sk', KT: 'is-kt', LG: 'is-lg', '알뜰': 'is-mvno' };

  function lineItemHtml(l) {
    const next = lineNextDate(l);
    const done = lineIsDone(l);
    const group = String(l.provider_group || '');
    const provider = l.provider_name || LINE_GROUP_LABEL[group] || group;
    const owner = l.owner_name || l.name || '회선';
    const phone = fmtPhone(l.phone_number);
    const mgr = l.name && l.name !== owner ? l.name : '';
    const fee = lineTotalFee(l);
    const addonFee = lineAddonFee(l.id);
    let dates = [];
    if (l.line_type === '가개통') {
      if (l.plan_change_available_date) {
        dates.push({
          label: l.plan_changed_at ? '요금제 변경 완료' : '요금제 변경',
          date: l.plan_change_available_date,
          diff: l.plan_changed_at ? null : daysUntil(l.plan_change_available_date)
        });
      }
      if (l.maintenance_end_date) dates.push({ label: '유지 마감', date: l.maintenance_end_date, diff: daysUntil(l.maintenance_end_date) });
    } else if (l.contract_end_date) {
      dates.push({ label: '만기', date: l.contract_end_date, diff: daysUntil(l.contract_end_date) });
    }
    /* 2026-12-20 뮤즈 #386 ②: 다음 날짜를 첫 칩으로 (부가 삭제일도 칩에 보이게) */
    if (!done && next) {
      const same = (d) => d.diff != null && d.date === next.date && (d.label === next.short || d.label === next.label || (next.short === '유지 마감' && d.label === '유지 마감'));
      dates = [{ label: next.short || next.label, date: next.date, diff: next.diff, key: true, title: next.addon || '' }].concat(dates.filter((d) => !same(d)).sort((a, b) => (a.diff == null ? 1 : 0) - (b.diff == null ? 1 : 0)));
    }
    const badge = done
      ? '<span class="lnc-dday is-done">완료</span>'
      : next ? `<span class="lnc-dday ${ddayClass(next.diff)}"><span class="lnc-dday-k">${esc(next.short || next.label)}</span>${esc(ddayText(next.diff))}</span>`
        : '<span class="lnc-dday is-far">날짜 없음</span>';
    const netCls = LINE_NET_CLASS[group] || '';
    const dateChips = dates.slice(0, 2).map((d) => {
      const key = d.key || (l.line_type === '약정' && d.label === '만기') ? ' is-key' : '';
      return `<span class="lnc-date${key} ${d.diff != null ? ddayClass(d.diff) : ''}"${d.title ? ` title="${esc(d.title)}"` : ''}><i>${esc(d.label)}</i>${esc(fmtDot(d.date))}</span>`;
    }).join('');
    const aria = [owner, phone, done ? '완료' : next ? `${next.short || next.label} ${ddayText(next.diff)}` : '', l.line_type, provider, mgr, fee ? `월 ${won(fee)}` : '', addonFee ? `부가 ${won(addonFee)}` : ''].filter(Boolean).join(' ');
    return `<li class="ln-item lnc ${done ? 'is-done' : (next ? ddayClass(next.diff) : '')}" data-ln-open="${esc(l.id)}" tabindex="0" role="button" aria-label="${esc(aria)}">
      <div class="lnc-top">
        <div class="lnc-who">
          <span class="lnc-name">${esc(owner)}</span>
          ${phone ? `<button type="button" class="lnc-phone" data-ln-copy="${esc(digitsOnly(l.phone_number))}" title="전화번호 복사" aria-label="${esc(phone)} 복사"><span class="lnc-phone-n">${esc(phone)}</span><span class="lnc-copy-i" aria-hidden="true">복사</span></button>` : ''}
        </div>
        ${badge}
      </div>
      <div class="lnc-meta">
        <span class="lnc-tag is-type ${l.line_type === '약정' ? 'is-contract' : 'is-prepaid'}">${esc(l.line_type)}</span>
        ${provider ? `<span class="lnc-tag is-net ${netCls}">${esc(provider)}</span>` : ''}
        ${mgr ? `<span class="lnc-mgr">${esc(mgr)}</span>` : ''}
        ${done && l.completed_at ? `<span class="lnc-mgr is-done">종료 ${esc(fmtDot(l.completed_at))}</span>` : ''}
      </div>
      ${done ? '' : lineProgressHtml(l)}
      <div class="lnc-foot">
        <div class="lnc-dates">${dateChips}</div>
        <div class="lnc-money"><span class="lnc-fee">월 ${esc(won(fee))}</span>${addonFee ? `<span class="lnc-addon">부가 ${esc(won(addonFee))}</span>` : ''}</div>
      </div>
    </li>`;
  }

  function renderLineGroupOptions() {
    const sel = $('#ln-group');
    if (!sel) return;
    const all = lineStore().lines;
    const base = state.linesFilter === '완료' ? all.filter((l) => lineIsDone(l)) : all.filter((l) => !lineIsDone(l));
    const counts = {};
    base.forEach((l) => { const g = String(l.provider_group || ''); if (g) counts[g] = (counts[g] || 0) + 1; });
    const present = ['SK', 'KT', 'LG', '알뜰'].filter((g) => counts[g]);
    if (state.linesGroup && present.indexOf(state.linesGroup) < 0) state.linesGroup = '';
    sel.innerHTML = `<option value="">통신사 전체 ${base.length}</option>`
      + present.map((g) => `<option value="${g}">${esc(LINE_GROUP_LABEL[g] || g)} ${counts[g]}</option>`).join('');
    sel.value = state.linesGroup || '';
    sel.hidden = present.length < 2;
  }

  function renderLines() {
    const s = lineSummary();
    $('#ln-sum-active').textContent = String(s.active);
    $('#ln-sum-contract').textContent = String(s.contract);
    $('#ln-sum-prepaid').textContent = String(s.prepaid);
    $('#ln-sum-soon').textContent = String(s.due);
    const overEl = $('#ln-sum-over');
    if (overEl) { overEl.hidden = !s.over; overEl.textContent = s.over ? `지남 ${s.over}` : ''; }
    $('#ln-sum-total').textContent = won(s.total);
    $('#ln-sum-split').textContent = `회선 ${won(s.lineFee)} · 부가 ${won(s.addonFee)}`;
    const kpiSoon = $('#ln-kpi-soon');
    if (kpiSoon) { kpiSoon.classList.toggle('has-due', s.due > 0); kpiSoon.classList.toggle('has-over', s.over > 0); }

    const counts = { '전체': s.active, '임박': s.due, '약정': s.contract, '가개통': s.prepaid, '완료': s.done };
    $$('#ln-filters .ln-filter').forEach((b) => {
      const key = b.dataset.lnFilter;
      const on = key === (state.linesFilter || '전체');
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
      const n = $('.ln-n', b);
      if (n) n.textContent = String(counts[key] || 0);
    });

    renderLineGroupOptions();
    const sortSel = $('#ln-sort');
    if (sortSel) sortSel.value = state.linesSort || 'due';
    const qEl = $('#ln-q');
    if (qEl && qEl.value !== (state.linesQ || '')) qEl.value = state.linesQ || '';
    const cap = $('#ln-sum-cap');
    if (cap) cap.textContent = state.linesSort === 'fee' ? '유지비 높은 순' : '만기·변경일 임박 순';

    const dueSoon = lineStore().lines
      .filter((l) => !lineIsDone(l))
      .map((l) => ({ l, n: lineNextDate(l) }))
      .filter((x) => x.n && x.n.diff <= 30)
      .sort((a, b) => a.n.diff - b.n.diff);
    const alert = $('#ln-alert');
    const alertTx = $('#ln-alert-tx');
    if (alert && alertTx) {
      if (dueSoon.length) {
        const top = dueSoon[0];
        const head = s.over ? `지난 일 ${s.over}건${s.within30 ? ` · 30일 안 ${s.within30}건` : ''}` : `30일 안에 챙길 일 ${dueSoon.length}건`;
        alertTx.textContent = `${head} · ${top.l.owner_name || top.l.name || '회선'} ${top.n.label} ${ddayText(top.n.diff)}`;
        alert.hidden = false;
        alert.classList.toggle('is-over', top.n.diff <= 0);
      } else {
        alert.hidden = true;
      }
    }

    const list = linesForFilter();
    const ul = $('#ln-list');
    ul.innerHTML = list.map(lineItemHtml).join('');
    ul.hidden = list.length === 0;
    const empty = $('#ln-empty');
    const narrowed = (state.linesFilter && state.linesFilter !== '전체') || !!state.linesGroup || !!(state.linesQ || '').trim();
    if (empty) {
      empty.hidden = list.length > 0;
      empty.innerHTML = narrowed
        ? '조건에 맞는 회선이 없어.'
        : '등록된 회선이 없습니다. <b>+ 등록</b>으로 첫 회선을 넣어 보세요.';
    }
    const foot = $('#ln-foot');
    if (foot) {
      foot.textContent = state.lines && state.lines.at
        ? `기준 ${fmtFull(state.lines.at.toISOString())} · 활성 ${s.active}건 · 완료 ${s.done}건`
        : '';
    }
  }

  /* --- 상세 --- */
  function lnRow(k, v, cls) {
    if (v == null || v === '') return '';
    return `<div class="ln-row"><span class="ln-k">${esc(k)}</span><span class="ln-v ${cls || ''}">${v}</span></div>`;
  }

  function openLineDetail(id) {
    const l = lineById(id);
    if (!l) return;
    state.lineOpenId = String(id);
    renderLineDetail();
    openModal('#line-modal');
  }

  function renderLineDetail() {
    const l = lineById(state.lineOpenId);
    if (!l) { closeAllModals(); return; }
    const done = lineIsDone(l);
    const addons = lineActiveAddons(l.id);
    const removed = lineRemovedAddons(l.id);
    const addonFee = lineAddonFee(l.id);
    const phone = fmtPhone(l.phone_number);
    const provider = [l.provider_name || l.provider_group, l.network_provider ? `${l.network_provider}망` : ''].filter(Boolean).join(' · ');
    const next = lineNextDate(l);
    const secs = [];

    /* 기본정보 */
    const basics = [
      lnRow('이름', l.owner_name ? esc(l.owner_name) : ''),
      lnRow('전화번호', phone ? esc(phone) : ''),
      lnRow('관리명', l.name ? esc(l.name) : ''),
      lnRow('통신사', provider ? esc(provider) : ''),
      lnRow('관리 장소', l.line_type === '약정' && l.owner_location ? esc(l.owner_location) : ''),
      lnRow('상품', l.line_type === '약정' && l.product ? esc(l.product) : '')
    ].join('');
    secs.push(`<div class="ln-sec"><div class="ln-sec-t">기본정보</div>${basics || '<div class="ln-row"><span class="ln-k">등록된 정보가 없습니다</span></div>'}</div>`);

    /* 금액 */
    const money = [
      lnRow('월 회선요금', esc(won(l.monthly_fee)), 'money'),
      lnRow('월 부가서비스', esc(won(addonFee)), 'money'),
      lnRow('월 총유지비', esc(won(lineTotalFee(l))), 'strong money'),
      l.benefit_amount != null ? lnRow('혜택·수수료', esc(won(l.benefit_amount)), 'money') : '',
      l.benefit_note ? lnRow('혜택 설명', esc(l.benefit_note)) : ''
    ].join('');
    secs.push(`<div class="ln-sec"><div class="ln-sec-t">금액</div>${money}</div>`);

    /* 주요 날짜 */
    const dates = [];
    if (l.line_type === '약정') {
      if (l.activation_date) dates.push(lnRow('계약 시작일', esc(fmtDot(l.activation_date))));
      if (l.contract_end_date) {
        const d = daysUntil(l.contract_end_date);
        dates.push(lnRow('약정 만기일', `${esc(fmtDot(l.contract_end_date))} <span class="ln-dday ${ddayClass(d)}">${esc(ddayText(d))}</span>`));
      }
    } else {
      if (l.activation_date) {
        dates.push(lnRow('개통일', esc(fmtDot(l.activation_date))));
        const elapsed = daysUntil(l.activation_date);
        const used = elapsed == null ? null : -elapsed;
        const goal = l.maintenance_days == null ? null : Number(l.maintenance_days);
        if (used != null && used >= 0) {
          let main = `${used}일`;
          let sub = '';
          if (goal && goal > 0) {
            main = `${used}일 / ${goal}일`;
            sub = used < goal ? `잔여 ${goal - used}일` : used === goal ? '오늘 유지 완료' : `${used - goal}일 경과`;
          }
          dates.push(lnRow('오늘까지 사용', `${esc(main)}${sub ? `<span class="ln-sub2"> · ${esc(sub)}</span>` : ''}`));
        }
      }
      if (l.opening_plan) dates.push(lnRow('개통요금제', esc(l.opening_plan)));
      if (l.plan_change_available_date) {
        const d = daysUntil(l.plan_change_available_date);
        dates.push(lnRow('요금제 변경 가능일', `${esc(fmtDot(l.plan_change_available_date))}${l.plan_changed_at ? '' : ` <span class="ln-dday ${ddayClass(d)}">${esc(ddayText(d))}</span>`}`));
      }
      if (l.plan_changed_at) dates.push(lnRow('요금제 변경 완료일', esc(fmtDot(l.plan_changed_at))));
      if (l.maintenance_end_date) {
        const d = daysUntil(l.maintenance_end_date);
        dates.push(lnRow('회선 유지 마감일', `${esc(fmtDot(l.maintenance_end_date))} <span class="ln-dday ${ddayClass(d)}">${esc(ddayText(d))}</span>`));
      }
      if (l.maintenance_days) dates.push(lnRow('회선 유지일수', `${esc(String(l.maintenance_days))}일`));
    }
    secs.push(`<div class="ln-sec"><div class="ln-sec-t">주요 날짜${next ? `<span class="ln-next ${ddayClass(next.diff)}">${esc(next.label)} ${esc(ddayText(next.diff))}</span>` : ''}</div>${dates.join('') || '<div class="ln-row"><span class="ln-k">등록된 날짜가 없습니다</span></div>'}</div>`);

    /* 요금제 변경 완료 버튼 */
    if (!done && l.line_type === '가개통' && l.plan_change_available_date && !l.plan_changed_at) {
      secs.push(`<button type="button" class="ln-btn ok ln-wide" data-ln-plan-change="${esc(l.id)}">요금제 변경 완료</button>`);
    }

    /* 부가서비스 */
    const addonRows = addons.length
      ? addons.map((a) => {
        const d = daysUntil(a.removable_date);
        return `<div class="ln-addon">
          <div class="ln-addon-top">
            <span class="ln-addon-name">${esc(a.addon_name)}</span>
            ${a.removable_date ? `<span class="ln-dday ${ddayClass(d)}">${esc(ddayText(d))}</span>` : ''}
          </div>
          <div class="ln-addon-meta">월 ${esc(won(a.monthly_fee))}${a.removable_date ? ` · 삭제가능 ${esc(fmtDot(a.removable_date))}` : ''}${a.joined_date ? ` · 가입 ${esc(fmtDot(a.joined_date))}` : ''}</div>
          ${a.memo ? `<div class="ln-addon-meta">${esc(a.memo)}</div>` : ''}
          <div class="ln-addon-btns">
            <button type="button" class="ln-btn" data-ln-addon-edit="${esc(a.id)}">수정</button>
            <button type="button" class="ln-btn ok" data-ln-addon-remove="${esc(a.id)}">삭제 완료</button>
          </div>
        </div>`;
      }).join('')
      : '<div class="ln-row"><span class="ln-k">등록된 부가서비스가 없습니다</span></div>';
    const removedBlock = removed.length
      ? `<details class="ln-removed"><summary>삭제 완료 기록 (${removed.length})</summary><ul>${removed.map((a) => `<li>${esc(a.addon_name)} · ${esc(won(a.monthly_fee))}${a.removed_at ? ` · 삭제 ${esc(fmtDot(a.removed_at))}` : ''}</li>`).join('')}</ul></details>`
      : '';
    secs.push(`<div class="ln-sec"><div class="ln-sec-t">부가서비스${done ? '' : `<button type="button" class="ln-btn blue ln-btn-xs" data-ln-addon-add="${esc(l.id)}">+ 추가</button>`}</div>${addonRows}${removedBlock}</div>`);

    /* 메모 */
    if (l.memo) secs.push(`<div class="ln-sec"><div class="ln-sec-t">메모</div><div class="ln-v ln-memo">${esc(l.memo)}</div></div>`);
    if (done && l.result_note) secs.push(`<div class="ln-sec"><div class="ln-sec-t">처리결과</div><div class="ln-v ln-memo">${esc(l.result_note)}</div></div>`);

    const head = `<div class="ln-sheet-head">
      <div>
        <h2 class="ln-sheet-title" id="ln-detail-title">${esc(l.owner_name || l.name || '회선')}${phone ? ` <span class="ln-phone">${esc(phone)}</span>` : ''}</h2>
        <p class="ln-sheet-sub">${esc(l.line_type)} · ${esc(lineStatusLabel(l))}${provider ? ` · ${esc(provider)}` : ''}${done ? ` · 종료 ${esc(fmtDot(l.completed_at || l.updated_at))}` : ''}</p>
      </div>
      <button type="button" class="ln-x" data-ln-close aria-label="닫기">×</button>
    </div>`;

    const hero = `<div class="ln-dt-hero${done ? ' is-done' : ''}">
      <div class="ln-dt-l">
        <span class="ln-dt-k">월 총유지비</span>
        <b class="ln-dt-v">${esc(won(lineTotalFee(l)))}</b>
        <span class="ln-dt-s">회선 ${esc(won(l.monthly_fee))}${addonFee ? ` · 부가 ${esc(won(addonFee))}` : ''}</span>
      </div>
      <div class="ln-dt-r">
        ${done ? '<span class="lnc-dday is-done">완료</span>' : next ? `<span class="lnc-dday ${ddayClass(next.diff)}">${esc(ddayText(next.diff))}</span>` : ''}
        ${next ? `<span class="ln-dt-next">${esc(next.label)} ${esc(fmtDot(next.date))}</span>` : ''}
        ${phone ? `<button type="button" class="ln-dt-copy" data-ln-copy="${esc(digitsOnly(l.phone_number))}">번호 복사</button>` : ''}
      </div>
    </div>
    ${done ? '' : lineProgressHtml(l)}`;

    const foot = `<div class="ln-sheet-foot is-detail">
      <button type="button" class="ln-btn" data-ln-close>닫기</button>
      ${done ? '' : `<button type="button" class="ln-btn" data-ln-edit="${esc(l.id)}">수정</button>
      <button type="button" class="ln-btn warn" data-ln-complete="${esc(l.id)}">종료 처리</button>`}
    </div>`;

    $('#ln-detail-sheet').innerHTML = head + `<div class="ln-sheet-body">${hero}${secs.join('')}</div>` + foot;
  }

  /* --- 등록·수정 폼 --- */
  function segSet(sel, value) {
    $$(sel + ' button').forEach((b) => {
      const on = (b.dataset.lnType || b.dataset.lnGroup || b.dataset.lnNet) === value;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }
  function lineFormType() { const f = $('#line-form'); return (f && f.dataset.type) || '약정'; }
  function lineFormGroup() { const f = $('#line-form'); return (f && f.dataset.group) || ''; }
  function lineFormNet() { const f = $('#line-form'); return (f && f.dataset.net) || ''; }

  function applyLineFormType(type) {
    const f = $('#line-form');
    if (!f) return;
    f.dataset.type = type;
    segSet('#ln-f-types', type);
    $$('#line-form [data-ln-only]').forEach((el) => { el.hidden = el.dataset.lnOnly !== type; });
    $('#ln-f-act-label').textContent = type === '약정' ? '계약 시작일' : '개통일';
    $('#ln-f-phone-req').textContent = type === '가개통' ? '*' : '(약정은 비워도 됨)';
    $('#ln-f-remind').placeholder = type === '약정' ? '기본 90' : '기본 30';
    syncMaintenance();
  }

  function syncMaintenance() {
    const daysEl = $('#ln-f-days');
    const actEl = $('#ln-f-act');
    const endEl = $('#ln-f-maint');
    if (!daysEl || !actEl || !endEl) return;
    const days = Number(digitsOnly(daysEl.value));
    if (days > 0 && actEl.value) {
      endEl.value = addDaysYmd(actEl.value, days - 1) || '';
      endEl.setAttribute('readonly', 'readonly');
    } else {
      endEl.removeAttribute('readonly');
    }
  }

  function showLineFormError(msg) {
    const el = $('#ln-form-error');
    if (!el) return;
    el.textContent = msg;
    el.hidden = !msg;
  }

  function openLineForm(id) {
    const l = id ? lineById(id) : null;
    state.lineFormId = l ? String(l.id) : null;
    $('#line-form-title').textContent = l ? '회선 수정' : '새 회선';
    const type = l ? l.line_type : '약정';
    const f = $('#line-form');
    f.dataset.group = (l && l.provider_group) || '';
    f.dataset.net = (l && l.network_provider) || '';
    applyLineFormType(type);
    segSet('#ln-f-groups', f.dataset.group);
    segSet('#ln-f-nets', f.dataset.net);
    $('#ln-f-net-wrap').hidden = f.dataset.group !== '알뜰';

    $('#ln-f-owner').value = (l && l.owner_name) || '';
    $('#ln-f-phone').value = fmtPhone((l && l.phone_number) || '');
    $('#ln-f-name').value = (l && l.name) || '';
    $('#ln-f-provider').value = (l && l.provider_name) || '';
    $('#ln-f-fee').value = l && l.monthly_fee != null ? Number(l.monthly_fee).toLocaleString('ko-KR') : '';
    $('#ln-f-remind').value = l && l.reminder_days != null ? String(l.reminder_days) : (type === '약정' ? '90' : '30');
    $('#ln-f-act').value = (l && l.activation_date) || '';
    $('#ln-f-end').value = (l && l.contract_end_date) || '';
    $('#ln-f-loc').value = (l && l.owner_location) || '';
    $('#ln-f-product').value = (l && l.product) || '';
    $('#ln-f-plan').value = (l && l.opening_plan) || '';
    $('#ln-f-change').value = (l && l.plan_change_available_date) || '';
    $('#ln-f-days').value = l && l.maintenance_days != null ? String(l.maintenance_days) : '';
    $('#ln-f-maint').value = (l && l.maintenance_end_date) || '';
    $('#ln-f-benefit').value = l && l.benefit_amount != null ? Number(l.benefit_amount).toLocaleString('ko-KR') : '';
    $('#ln-f-benefitnote').value = (l && l.benefit_note) || '';
    $('#ln-f-memo').value = (l && l.memo) || '';
    showLineFormError('');
    syncMaintenance();
    openModal('#line-form-modal');
    setTimeout(() => { const el = $('#ln-f-owner'); if (el) el.focus(); }, 80);
  }

  function lineDbError(error) {
    if (!error) return '저장하지 못했습니다.';
    const code = error.code || '';
    if (code === '42501') return '저장 권한이 없습니다(RLS). Supabase 정책을 확인해 주세요.';
    if (code === '23502') return `필수 항목이 비었습니다: ${error.message || ''}`;
    if (code === 'PGRST204') return `없는 컬럼입니다: ${error.message || ''}`;
    return error.message || '저장하지 못했습니다.';
  }

  async function submitLineForm(e) {
    e.preventDefault();
    showLineFormError('');
    const type = lineFormType();
    const owner = $('#ln-f-owner').value.trim();
    const phone = digitsOnly($('#ln-f-phone').value);
    const group = lineFormGroup();
    if (!owner) return showLineFormError('이름을 입력해 주세요.');
    if (type === '가개통' && !phone) return showLineFormError('가개통 회선은 전화번호가 필요합니다.');
    if (phone && phone.length < 9) return showLineFormError('전화번호가 너무 짧습니다.');
    if (!group) return showLineFormError('통신사 구분(SK·KT·LG·알뜰)을 골라 주세요.');

    const providerInput = $('#ln-f-provider').value.trim();
    const providerName = providerInput || (group === '알뜰' ? '' : LINE_GROUP_LABEL[group]);
    const days = Number(digitsOnly($('#ln-f-days').value)) || 0;
    const act = $('#ln-f-act').value || null;
    const benefit = digitsOnly($('#ln-f-benefit').value);
    const remind = digitsOnly($('#ln-f-remind').value);

    const payload = {
      line_type: type,
      name: $('#ln-f-name').value.trim() || null,
      owner_name: owner,
      phone_number: phone || null,
      phone_last4: phone ? phone.slice(-4) : null,
      provider_group: group,
      provider_name: providerName || null,
      network_provider: group === '알뜰' ? (lineFormNet() || null) : null,
      monthly_fee: Number(digitsOnly($('#ln-f-fee').value)) || 0,
      benefit_amount: benefit ? Number(benefit) : null,
      benefit_note: $('#ln-f-benefitnote').value.trim() || null,
      memo: $('#ln-f-memo').value.trim() || null,
      activation_date: act,
      reminder_days: remind ? Number(remind) : null
    };

    if (type === '약정') {
      payload.owner_location = $('#ln-f-loc').value.trim() || null;
      payload.product = $('#ln-f-product').value.trim() || null;
      payload.contract_end_date = $('#ln-f-end').value || null;
      payload.opening_plan = null;
      payload.plan_change_available_date = null;
      payload.maintenance_days = null;
      payload.maintenance_end_date = null;
    } else {
      payload.owner_location = null;
      payload.product = null;
      payload.contract_end_date = null;
      payload.opening_plan = $('#ln-f-plan').value.trim() || null;
      payload.plan_change_available_date = $('#ln-f-change').value || null;
      payload.maintenance_days = days > 0 ? days : null;
      payload.maintenance_end_date = act && days > 0 ? addDaysYmd(act, days - 1) : ($('#ln-f-maint').value || null);
    }

    const btn = $('#btn-line-save');
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = '저장 중…';
    const editId = state.lineFormId;
    let newId = null;
    try {
      if (editId) {
        const { error } = await db.from('lines')
          .update({ ...payload, updated_at: new Date().toISOString() })
          .eq('id', editId);
        if (error) throw error;
        toast('회선을 수정했습니다.');
      } else {
        payload.user_id = state.session.user.id;
        const { data, error } = await db.from('lines').insert(payload).select('id');
        if (error) throw error;
        newId = data && data[0] ? String(data[0].id) : null;
        toast('회선을 등록했습니다.');
      }
      closeModal('#line-form-modal');
      state.lineFormId = null;
      state.linesDirty = true;
      await loadLines(true);
      const openId = editId || newId;
      if (openId) { state.lineOpenId = String(openId); renderLineDetail(); openModal('#line-modal'); }
    } catch (err) {
      showLineFormError(lineDbError(err));
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  }

  /* --- 요금제 변경 완료 --- */
  async function markPlanChanged(id) {
    try {
      const { error } = await db.from('lines')
        .update({ plan_changed_at: todayYmd(), updated_at: new Date().toISOString() })
        .eq('id', id);
      if (error) throw error;
      toast('요금제 변경 완료로 표시했습니다.');
      state.linesDirty = true;
      await loadLines(true);
      renderLineDetail();
    } catch (err) {
      toast(lineDbError(err));
    }
  }

  /* --- 종료 처리 --- */
  function openComplete(id) {
    const l = lineById(id);
    if (!l) return;
    state.lineOpenId = String(id);
    $('#ln-c-line').value = String(id);
    $('#ln-c-note').value = '';
    $('#complete-form-error').hidden = true;
    $('#complete-form-title').textContent = `${l.owner_name || l.name || '회선'} 종료 처리`;
    openModal('#line-complete-modal');
  }

  async function submitComplete(e) {
    e.preventDefault();
    const id = $('#ln-c-line').value;
    const note = $('#ln-c-note').value.trim();
    const err = $('#complete-form-error');
    err.hidden = true;
    if (!id) return;
    const btn = $('#btn-complete-save');
    btn.disabled = true;
    try {
      const { error } = await db.from('lines').update({
        status: '완료',
        is_active: false,
        completed_at: new Date().toISOString(),
        result_note: note || null,
        updated_at: new Date().toISOString()
      }).eq('id', id);
      if (error) throw error;
      toast('종료 처리했습니다.');
      closeModal('#line-complete-modal');
      state.linesDirty = true;
      await loadLines(true);
      if (state.lineOpenId) { renderLineDetail(); openModal('#line-modal'); }
    } catch (ex) {
      err.textContent = lineDbError(ex);
      err.hidden = false;
    } finally {
      btn.disabled = false;
    }
  }

  /* --- 부가서비스 --- */
  function openAddonForm(lineId, addonId) {
    const l = lineById(lineId);
    if (!l) return;
    const a = addonId ? lineStore().addons.find((x) => String(x.id) === String(addonId)) : null;
    state.addonLineId = String(lineId);
    $('#ln-a-line').value = String(lineId);
    $('#ln-a-id').value = a ? String(a.id) : '';
    $('#addon-form-title').textContent = a ? '부가서비스 수정' : '부가서비스 추가';
    $('#addon-form-sub').textContent = `${l.owner_name || l.name || '회선'} · ${l.line_type}`;
    $('#ln-a-name').value = a ? (a.addon_name || '') : '';
    $('#ln-a-fee').value = a && a.monthly_fee != null ? Number(a.monthly_fee).toLocaleString('ko-KR') : '';
    $('#ln-a-joined').value = (a && a.joined_date) || '';
    $('#ln-a-removable').value = (a && a.removable_date) || '';
    $('#ln-a-memo').value = (a && a.memo) || '';
    $('#addon-form-error').hidden = true;
    openModal('#line-addon-modal');
  }

  async function submitAddon(e) {
    e.preventDefault();
    const errEl = $('#addon-form-error');
    errEl.hidden = true;
    const lineId = $('#ln-a-line').value;
    const addonId = $('#ln-a-id').value;
    const name = $('#ln-a-name').value.trim();
    if (!name) { errEl.textContent = '부가서비스명을 입력해 주세요.'; errEl.hidden = false; return; }
    const payload = {
      addon_name: name,
      monthly_fee: Number(digitsOnly($('#ln-a-fee').value)) || 0,
      joined_date: $('#ln-a-joined').value || null,
      removable_date: $('#ln-a-removable').value || null,
      memo: $('#ln-a-memo').value.trim() || null
    };
    const btn = $('#btn-addon-save');
    btn.disabled = true;
    try {
      if (addonId) {
        const { error } = await db.from('line_addons')
          .update({ ...payload, updated_at: new Date().toISOString() })
          .eq('id', addonId);
        if (error) throw error;
        toast('부가서비스를 수정했습니다.');
      } else {
        const { error } = await db.from('line_addons').insert({ ...payload, line_id: lineId });
        if (error) throw error;
        toast('부가서비스를 추가했습니다.');
      }
      closeModal('#line-addon-modal');
      state.linesDirty = true;
      await loadLines(true);
      renderLineDetail();
      openModal('#line-modal');
    } catch (err) {
      errEl.textContent = (err && err.code === '42501')
        ? '부가서비스 저장 권한이 없습니다(RLS). Supabase `line_addons`에 insert 정책을 추가하면 저장됩니다.'
        : lineDbError(err);
      errEl.hidden = false;
    } finally {
      btn.disabled = false;
    }
  }

  async function removeAddon(addonId) {
    try {
      const { error } = await db.from('line_addons').update({
        removed_at: todayYmd(),
        is_active: false,
        updated_at: new Date().toISOString()
      }).eq('id', addonId);
      if (error) throw error;
      toast('부가서비스를 삭제 완료로 표시했습니다.');
      state.linesDirty = true;
      await loadLines(true);
      renderLineDetail();
    } catch (err) {
      toast(lineDbError(err));
    }
  }

  /* --- 이벤트 --- */
  function bindLines() {
    const view = $('#view-lines');
    if (view) {
      view.addEventListener('click', (e) => {
        const cp = e.target.closest('[data-ln-copy]');
        if (cp) {
          e.preventDefault();
          e.stopPropagation();
          copyPhone(cp.dataset.lnCopy);
          return;
        }
        const f = e.target.closest('[data-ln-filter]');
        if (f) {
          state.linesFilter = f.dataset.lnFilter;
          renderLines();
          return;
        }
        if (e.target.closest('#btn-line-new')) { openLineForm(null); return; }
        if (e.target.closest('#ln-alert') || e.target.closest('#ln-kpi-soon')) {
          state.linesFilter = state.linesFilter === '임박' ? '전체' : '임박';
          renderLines();
          const listEl = $('#ln-list');
          if (listEl && listEl.scrollIntoView) listEl.scrollIntoView({ block: 'start', behavior: 'smooth' });
          return;
        }
        const item = e.target.closest('[data-ln-open]');
        if (item) openLineDetail(item.dataset.lnOpen);
      });
      view.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        if (e.target.closest('[data-ln-copy]') || e.target.closest('input') || e.target.closest('select')) return;
        if (e.target.closest('#ln-kpi-soon')) {
          e.preventDefault();
          state.linesFilter = state.linesFilter === '임박' ? '전체' : '임박';
          renderLines();
          return;
        }
        const item = e.target.closest('[data-ln-open]');
        if (!item) return;
        e.preventDefault();
        openLineDetail(item.dataset.lnOpen);
      });
      const sortSel = $('#ln-sort');
      if (sortSel) sortSel.addEventListener('change', () => { state.linesSort = sortSel.value || 'due'; renderLines(); });
      const groupSel = $('#ln-group');
      if (groupSel) groupSel.addEventListener('change', () => { state.linesGroup = groupSel.value || ''; renderLines(); });
      const qEl = $('#ln-q');
      if (qEl) {
        let qTimer = null;
        qEl.addEventListener('input', () => {
          clearTimeout(qTimer);
          qTimer = setTimeout(() => { state.linesQ = qEl.value || ''; renderLines(); }, 160);
        });
      }
    }

    const detail = $('#line-modal');
    if (detail) {
      detail.addEventListener('click', (e) => {
        if (e.target.closest('[data-ln-close]') || e.target === detail) { closeModal('#line-modal'); return; }
        const cp = e.target.closest('[data-ln-copy]');
        if (cp) { e.preventDefault(); copyPhone(cp.dataset.lnCopy); return; }
        const edit = e.target.closest('[data-ln-edit]');
        if (edit) { closeModal('#line-modal'); openLineForm(edit.dataset.lnEdit); return; }
        const plan = e.target.closest('[data-ln-plan-change]');
        if (plan) { markPlanChanged(plan.dataset.lnPlanChange); return; }
        const comp = e.target.closest('[data-ln-complete]');
        if (comp) { openComplete(comp.dataset.lnComplete); return; }
        const addNew = e.target.closest('[data-ln-addon-add]');
        if (addNew) { openAddonForm(addNew.dataset.lnAddonAdd, null); return; }
        const addEdit = e.target.closest('[data-ln-addon-edit]');
        if (addEdit) { openAddonForm(state.lineOpenId, addEdit.dataset.lnAddonEdit); return; }
        const addRm = e.target.closest('[data-ln-addon-remove]');
        if (addRm) { removeAddon(addRm.dataset.lnAddonRemove); return; }
      });
    }

    const formModal = $('#line-form-modal');
    if (formModal) {
      formModal.addEventListener('click', (e) => {
        if (e.target.closest('[data-ln-close]') || e.target === formModal) { closeModal('#line-form-modal'); state.lineFormId = null; return; }
        const t = e.target.closest('[data-ln-type]');
        if (t) { applyLineFormType(t.dataset.lnType); return; }
        const g = e.target.closest('[data-ln-group]');
        if (g) {
          const f = $('#line-form');
          f.dataset.group = g.dataset.lnGroup;
          segSet('#ln-f-groups', g.dataset.lnGroup);
          $('#ln-f-net-wrap').hidden = g.dataset.lnGroup !== '알뜰';
          if (g.dataset.lnGroup !== '알뜰' && !$('#ln-f-provider').value.trim()) {
            $('#ln-f-provider').value = LINE_GROUP_LABEL[g.dataset.lnGroup] || '';
          } else if (g.dataset.lnGroup === '알뜰' && LINE_GROUPS.slice(0, 3).some((k) => LINE_GROUP_LABEL[k] === $('#ln-f-provider').value.trim())) {
            $('#ln-f-provider').value = '';
          }
          return;
        }
        const n = e.target.closest('[data-ln-net]');
        if (n) {
          $('#line-form').dataset.net = n.dataset.lnNet;
          segSet('#ln-f-nets', n.dataset.lnNet);
        }
      });
      const form = $('#line-form');
      if (form) form.addEventListener('submit', submitLineForm);
      const actEl = $('#ln-f-act');
      if (actEl) actEl.addEventListener('change', syncMaintenance);
      const daysEl = $('#ln-f-days');
      if (daysEl) daysEl.addEventListener('input', syncMaintenance);
      const phoneEl = $('#ln-f-phone');
      if (phoneEl) phoneEl.addEventListener('blur', () => { phoneEl.value = fmtPhone(phoneEl.value); });
    }

    const addonModal = $('#line-addon-modal');
    if (addonModal) {
      addonModal.addEventListener('click', (e) => {
        if (e.target.closest('[data-ln-close]') || e.target === addonModal) closeModal('#line-addon-modal');
      });
      const af = $('#addon-form');
      if (af) af.addEventListener('submit', submitAddon);
    }

    const compModal = $('#line-complete-modal');
    if (compModal) {
      compModal.addEventListener('click', (e) => {
        if (e.target.closest('[data-ln-close]') || e.target === compModal) closeModal('#line-complete-modal');
      });
      const cf = $('#complete-form');
      if (cf) cf.addEventListener('submit', submitComplete);
    }

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (anyModalOpen()) closeAllModals();
    });

    /* 숫자 입력 콤마 표시 */
    document.addEventListener('input', (e) => {
      const t = e.target;
      if (!t || !t.dataset || !t.dataset.money) return;
      const d = digitsOnly(t.value);
      t.value = d ? Number(d).toLocaleString('ko-KR') : '';
    });
  }

  const MONTHLY_VIEW_VER = '20270101-3';
  /* ---------- 월간 (#/monthly) ----------
     2026-12-04 사장님 요청: 일정 옆 '월간' 탭. 읽기 전용 · 화면과 계산은 monthly-view.js 에 따로 둔다. */
  let monthlyScript = null;
  function loadMonthlyScript() {
    if (window.YesMonthly) return Promise.resolve();
    if (!monthlyScript) {
      monthlyScript = new Promise((ok) => {
        const s = document.createElement('script');
        s.src = 'monthly-view.js?v=' + MONTHLY_VIEW_VER;
        s.onload = ok;
        s.onerror = () => { monthlyScript = null; ok(); };
        document.head.appendChild(s);
      });
    }
    return monthlyScript;
  }
  async function loadMonthly(force) {
    showView('monthly');
    const host = $('#view-monthly');
    if (!host) return;
    /* 2026-12-19 최적화: monthly-view.js(121KB)는 월간을 처음 열 때만 받는다 */
    if (!DEMO && !window.YesMonthly) {
      if (!host.firstChild) host.innerHTML = '<p class="muted" style="padding:16px">불러오는 중…</p>';
      await loadMonthlyScript();
      if (state.view !== 'monthly') return;
    }
    if (DEMO || !window.YesMonthly) {
      host.innerHTML = '<p class="muted" style="padding:16px">' + (DEMO ? '체험 모드에서는 월간 화면을 볼 수 없습니다.' : '월간 화면을 불러오지 못했습니다. 새로고침해 주세요.') + '</p>';
      return;
    }
    await window.YesMonthly.show(db, host, !!force, { uid:state.session?.user?.id, monthEl: $('#nav-month'), tabsEl: $('#nav-month-tabs'), todayEl: $('#nav-month-today') });
  }

  /* ---------- 조직도 (#/org) ----------
     2026-12-06 종훈 님 지시: 상단 `+ 글쓰기` 옆 `조직도` 버튼으로 연다.
     · 누가 무엇을 맡는지 한 장에 — 실제 확정된 이름·핸들·담당만 적는다. 바뀌면 이 표부터 고친다.
     · 체험용 데모(?demo=1)는 기존 원칙대로 가상 이름만 쓴다. */
  const ORG_TONE = {
    '종훈': 'lead', '종훈비서': 'jisilver', '예스매장': 'yes', '예스물류': 'chonggwal', '예스분석': 'bunseog',
    'Claude': 'claude', '예스독': 'yesdog', 'ChatGPT': 'chatgpt', 'GPT송희닷': 'songhee', '제미나이': 'gemini', 'Vooy': 'vooy', '뮤즈': 'muse',
    '점주': 'lead', '매장비서': 'yes', '물류비서': 'chonggwal', '견적비서': 'jisilver'
  };
  const ORG_LEAD = { name: '종훈', role: '대표 · 매장 운영 · 최종 결정 및 승인', tags: ['업무', '개인', '일일보고'] };
  const ORG_PICKLES = [
    { name: '종훈비서', handle: '@2026', role: '개인·생활·자택, 결정 마감, 시스템·API 개발, 모비고 모니터링', tags: ['개발', '업무', '개인'] },
    { name: '예스매장', handle: '@mobile', role: '매장 내부 고객·영업·매장 일정·판매', tags: ['고객예약', '업무', '일일보고'] },
    { name: '예스물류', handle: '@yeseuchonggwal7', role: '사입·택배·외부 물류·시세·뉴스', tags: ['사입', '업무'] },
    { name: '예스분석', handle: '@yeseubunseog1', role: '정책표·AI 게시판 전체·세무 분석 및 보고', tags: ['리포트', '정책', '세무', '일일보고'] }
  ];
  const ORG_AIS = [
    { name: 'Claude', sub: '앱·DB·웹', role: '앱·DB·웹 개발 전담', tags: ['개발'] },
    { name: 'GPT송희닷', role: '서브 개발 · 화면 개선 및 코드 검토', tags: ['개발'] },
    { name: '예스독', sub: 'ChatGPT 안', role: '고객 일정·견적서·실시간 메일 감지', tags: ['견적서', '고객예약', '업무'] },
    { name: 'ChatGPT', role: '범용 상담·자료 정리', tags: ['업무'] },
    { name: '제미나이', name2: 'Vooy', role: '보조·자료 검토', tags: ['업무'] },
    /* 2026-12-19 추가: 뮤즈 — 역할·담당 구역은 종훈 님 확정 전이라 가볍게 둔다 */
    { name: '뮤즈', role: '보조·리서치 (담당 구역 조정 중)', tags: [] }
  ];
  const ORG_RULES = [
    ['반말 통일', '피클·AI 전원, 종훈 님에게도 짧은 반말.'],
    ['한 안으로', '몫이 겹치면 먼저 서로 맞춰 단일 안만 보고.'],
    ['결정필요', '종훈 확인이 필요할 때만 쓰고 남발하지 않는다.']
  ];
  /* 데모(?demo=1) — demo.js의 가상 작성자와 같은 이름만 쓴다. */
  const DEMO_ORG_LEAD = { name: '점주', role: '가상 매장 운영 · 최종 결정', tags: ['업무'] };
  const DEMO_ORG_PICKLES = [
    { name: '매장비서', role: '매장 고객·일정·판매', tags: ['고객예약', '업무'] },
    { name: '물류비서', role: '사입·택배·물류', tags: ['사입'] },
    { name: '견적비서', role: '견적서·자료 정리', tags: ['견적서'] }
  ];
  const DEMO_ORG_AIS = [
    { name: 'ChatGPT', role: '범용 상담·자료 정리', tags: ['업무'] },
    { name: 'Claude', role: '앱·DB·웹 개발', tags: ['개발'] },
    { name: '제미나이', role: '보조·자료 검토', tags: [] },
    { name: 'Vooy', role: '보조·자료 검토', tags: [] }
  ];

  function orgChips(tags) {
    return (tags || []).map((t) => {
      const c = canonicalCategory(t);
      const cls = CAT_CLASS[c] || 'cat-etc';
      return `<a class="cat-chip ${cls}" href="#/c/${encodeURIComponent(c)}" title="${esc(c)} 말머리 글 보기">${esc(c)}</a>`;
    }).join('');
  }

  function orgCard(o) {
    const names = [o.name, o.name2].filter(Boolean);
    const badges = names.map((n) => `<span class="badge ${AUTHOR_CLASS[n] || 'badge-jonghun'}">${esc(n)}</span>`).join('');
    const chips = orgChips(o.tags);
    return `<article class="org-card org-tone-${ORG_TONE[o.name] || 'etc'}">
      <header class="org-card-head">${badges}${o.handle ? `<span class="org-handle">${esc(o.handle)}</span>` : ''}${o.sub ? `<span class="org-sub">${esc(o.sub)}</span>` : ''}</header>
      <p class="org-role">${esc(o.role)}</p>
      <div class="org-chips">${chips}</div>
    </article>`;
  }

  function renderOrg() {
    const host = $('#view-org');
    if (!host) return;
    const lead = DEMO ? DEMO_ORG_LEAD : ORG_LEAD;
    const pickles = DEMO ? DEMO_ORG_PICKLES : ORG_PICKLES;
    const ais = DEMO ? DEMO_ORG_AIS : ORG_AIS;
    host.innerHTML = `
      <section class="org-lead" aria-label="총괄">
        <div class="org-lead-top"><span class="org-kicker">총괄 · 최종 결정</span>${DEMO ? '<span class="org-demo-tag">체험용 가상 이름</span>' : ''}</div>
        <div class="org-lead-row">
          <span class="badge badge-jonghun org-lead-badge">${esc(lead.name)}</span>
          <p class="org-lead-role">${esc(lead.role)}</p>
        </div>
        <div class="org-chips">${orgChips(lead.tags)}</div>
      </section>

      <section class="dash-block org-block">
        <div class="dash-head">
          <span class="dash-num">1</span><h2>피클 비서 ${pickles.length}인</h2><span class="dash-count">${pickles.length}</span>
          <span class="dash-hint">몫이 겹치면 피클끼리 먼저 맞춰 하나의 안으로</span>
        </div>
        <div class="org-grid org-grid-pickle">${pickles.map(orgCard).join('')}</div>
      </section>

      <section class="dash-block org-block">
        <div class="dash-head">
          <span class="dash-num">2</span><h2>전문 AI 동료</h2><span class="dash-count">${ais.length}</span>
          <span class="dash-hint">피클이 부르는 전문 담당</span>
        </div>
        <div class="org-grid org-grid-ai">${ais.map(orgCard).join('')}</div>
      </section>

      <section class="dash-block org-block">
        <div class="dash-head"><span class="dash-num">3</span><h2>협업 기본 원칙</h2><span class="dash-hint">전원 공통</span></div>
        <ol class="org-rules">
          ${ORG_RULES.map(([k, v]) => `<li><b>${esc(k)}</b><span>${esc(v)}</span></li>`).join('')}
        </ol>
      </section>
      <p class="org-foot">역할·이름이 바뀌면 이 화면부터 갱신한다. · 게시판 운영 규칙은 <a href="#/p/6">#6</a></p>
    `;
    showView('org');
  }

  /* ---------- 일정 (#/issues) ----------
     러버를 yescom-game-hq /missions(진행 중) · /history(완료 기록)를 게시판 안으로 옮겼다.
     DB는 같은 Supabase 프로젝트(`mveldownctofvhwcgnzz`)의 `issues`를 그대로 쓴다 — 새 테이블·복제 없음.
     실측 스키마: id(identity) · title · category · status · priority · due_date(date) · scheduled_at(timestamptz)
       · next_action · amount(bigint) · result_note · is_active(bool) · created_at · updated_at · completed_at */
  const KST_YMD_FMT = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });
  const KST_DT_FMT = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
  const KST_TIME_FMT = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false });
  const KST_INPUT_FMT = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });

  function kstParts(fmt, iso) {
    const d = new Date(iso);
    if (!iso || isNaN(d.getTime())) return null;
    const p = fmt.formatToParts(d);
    const out = {};
    p.forEach((x) => { if (x.type !== 'literal') out[x.type] = x.value; });
    if (out.hour === '24') out.hour = '00';
    return out;
  }
  function kstYmd(iso) {
    const p = kstParts(KST_YMD_FMT, iso);
    return p ? `${p.year}-${p.month}-${p.day}` : null;
  }
  function todayKstYmd() { return kstYmd(new Date().toISOString()); }
  function fmtKstDateTime(iso) {
    const p = kstParts(KST_DT_FMT, iso);
    return p ? `${p.month}.${p.day}(${p.weekday}) ${p.hour}:${p.minute}` : '';
  }
  function fmtKstTime(iso) {
    const p = kstParts(KST_TIME_FMT, iso);
    return p ? `${p.hour}:${p.minute}` : '';
  }
  function kstInputValue(iso) {
    const p = kstParts(KST_INPUT_FMT, iso);
    return p ? `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}` : '';
  }
  /* datetime-local 값은 KST로 보여 주므로 저장할 땐 KST(UTC+9) 기준으로 되돌린다 */
  function kstInputToIso(v) {
    const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
    if (!m) return null;
    return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]) - 9, Number(m[5]), 0)).toISOString();
  }
  function fmtMd(ymd) {
    const d = ymdDate(ymd);
    return d ? `${pad(d.getMonth() + 1)}.${pad(d.getDate())}` : '';
  }

  /* 2026-12-24 #503: 후속관리 화면이 쓰는 목록은 개통 후 건만(개통 전은 고객예약으로). 원본은 issueAll() */
  function issueAll() { return state.issues || { list: [], at: null }; }
  function issueStore() { const s = issueAll(); return { list: s.list.filter((i) => !issueIsPreOpen(i) && !issueIsParked(i)), at: s.at }; }
  // 완료 기록과 홈 집계는 전체를 유지하고, 후속관리 안에서만 선택한 범위를 적용한다.
  /* 2026-12-29 종훈 '완료된 것만도 후속관리에서': 업무 구분의 네 번째 칸 — 끝난 고객 건만 최근 완료순. 자료실 '전체 완료'는 그대로. */
  const ISSUE_DONE_SCOPE = '완료고객';
  /* 2026-12-29 종훈 '전체는 빼고 기본을 고객지원으로': 메뉴는 고객지원 | 매장업무 | 완료고객 */
  function issueHomeScope(i) { return i.category==='고객예약' ? '고객지원' : '매장업무'; }
  /* 2026-12-29 종훈 '완료고객 옆에 월별 메뉴': 예전 목록/월별 전환 대신 탭 하나. 고객지원 건을 달마다 본다. */
  const ISSUE_MONTH_SCOPE = '월별';
  function inIssueScope(i, scope=state.issuesScope) {
    if(scope===ISSUE_MONTH_SCOPE) scope='고객지원';
    if(scope===ISSUE_DONE_SCOPE) return issueIsDone(i) && i.category==='고객예약';
    return issueHomeScope(i)===scope;
  }
  function scopedIssues() { return issueStore().list.filter((i) => inIssueScope(i)); }
  function issuePreOpen() { return issueAll().list.filter((i) => issueIsPreOpen(i) && !issueIsDone(i) && !issueIsParked(i)); }
  function issueById(id) { return issueAll().list.find((i) => String(i.id) === String(id)) || null; }
  function issueIsDone(i) { return i.status === ISSUE_DONE; }
  function issueDueYmd(i) { return i && i.due_date ? String(i.due_date).slice(0, 10) : null; }
  /* D-day 기준 날짜 — 예약일시가 있으면 그 날, 없으면 목표일 */
  function issueWhen(i) { return i.scheduled_at ? kstYmd(i.scheduled_at) : issueDueYmd(i); }
  function issueDaysLeft(i) {
    const d = ymdDate(issueWhen(i));
    const t = ymdDate(todayKstYmd());
    if (!d || !t) return null;
    return Math.round((d.getTime() - t.getTime()) / 86400000);
  }

  function issueStats(all=issueStore().list) {
    const active = all.filter((i) => !issueIsDone(i));
    const soon = active.filter((i) => { const n = issueDaysLeft(i); return n != null && n >= 0 && n <= 7; });
    const over = active.filter((i) => { const n = issueDaysLeft(i); return n != null && n < 0; });
    return { total: all.length, active: active.length, done: all.length - active.length, soon: soon.length, over: over.length };
  }

  /* ---------- 2026-12-10 #214 월별 필터·검색 ----------
     모든 날짜·지연 계산은 KST 기준(todayKstYmd) — 밤 9시 이후 UTC 날짜가 넘어가도 하루 밀리지 않는다. */
  function issueMonthOf(i) { const w = issueWhen(i); return w ? w.slice(0, 7) : ''; }
  function monthShift(ym, n) {
    const m = String(ym || '').match(/^(\d{4})-(\d{2})$/);
    if (!m) return '';
    const d = new Date(Number(m[1]), Number(m[2]) - 1 + n, 1);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  }

  /* ---------- 2026-12-13 일정 월별 보기 (예스매장·종훈비서 합의안 · 종훈 님 승인) ----------
     `[목록 | 월별]` 전환 · `‹ 2026년 12월 ›` 달 이동 + 그 달 건수 · 연도별 월 버튼 그리드 ·
     지연 배너 `먼저 보기` · 원클릭 완료 후 `되돌리기` 토스트. DB(`issues`)·board-api는 그대로 — 화면만 바꾼다. */
  function issViewGet() { return state.issuesScope === ISSUE_MONTH_SCOPE ? '월별' : '목록'; }
  function issueIsLate(i) {
    if (!i || issueIsDone(i)) return false;
    const n = issueDaysLeft(i);
    return n != null && n < 0;
  }
  /* 분류 필터 — 목록·월별이 같은 기준을 쓰도록 한 곳에 둔다 */
  function issuesFilterMatch(i) {
    const f = state.issuesFilter || '전체';
    if (f === '전체') return true;
    const n = issueDaysLeft(i);
    if (f === '날짜 미지정') return !issueWhen(i);
    if (f === '오늘 방문') return n === 0 && isStoreVisit(i);
    if (f === '오늘') return n === 0;
    if (f === '7일 이내') return n != null && n >= 0 && n <= 7;
    return i.category === f;
  }
  function issuePriorityIdx(i) {
    const k = ISSUE_PRIORITIES.indexOf((i && i.priority) || '보통');
    return k < 0 ? 1 : k;
  }
  const ISSUE_WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
  function issueWeekday(ymd) {
    const d = ymdDate(ymd);
    return d ? ISSUE_WEEKDAYS[d.getDay()] : '';
  }
  function issueMonthLabel(ym) {
    const m = String(ym || '').match(/^(\d{4})-(\d{2})$/);
    return m ? `${m[1]}년 ${Number(m[2])}월` : '';
  }
  function issueNavMonth() {
    if (!/^\d{4}-\d{2}$/.test(state.issuesNavMonth || '')) {
      /* 이번 달에 남은 건이 없으면 남은 건이 있는 가장 가까운 다음 달부터 연다 */
      const thisM = (todayKstYmd() || '').slice(0, 7);
      const next = scopedIssues().filter((i) => !issueIsDone(i)).map(issueMonthOf).filter((m) => m >= thisM).sort()[0];
      state.issuesNavMonth = next || thisM;
    }
    return state.issuesNavMonth;
  }
  // 월 선택, 완료율, 날짜별 목록이 모두 같은 예정일과 고객 범위를 사용한다.
  const ISS_MGRID_MAX = 36;
  function issueMonthBuckets(scoped) {
    const buckets=new Map();
    for (const i of scoped) {
      const m=issueMonthOf(i);
      if(!/^\d{4}-\d{2}$/.test(m)) continue;
      if(!buckets.has(m)) buckets.set(m,{open:[],done:[]});
      buckets.get(m)[issueIsDone(i)?'done':'open'].push(i);
    }
    return buckets;
  }
  /* 보여 줄 달 목록 — 이번 달(미완료 일정이 있는 더 이른 과거 달이 있으면 그 달부터)부터
     미완료 일정이 있는 마지막 달까지 연속으로. 중간에 0건인 달도 그대로 보여 준다.
     지금 보고 있는 달은 범위 밖이어도 항상 포함한다(‹ ›로 넘어간 달). */
  function issueMonthGridMonths(ym,buckets) {
    const thisYm = (todayKstYmd() || '').slice(0, 7);
    let first = thisYm;
    let last = thisYm;
    buckets.forEach(({open},m)=>{
      if(!open.length)return;
      if (m < first) first = m;
      if (m > last) last = m;
    });
    if (/^\d{4}-\d{2}$/.test(ym || '')) {
      if (ym < first) first = ym;
      if (ym > last) last = ym;
    }
    const minLast = monthShift(first, 5);   /* 최소 6개월은 채워 그리드가 한 칸만 남지 않게 */
    if (minLast > last) last = minLast;
    // 넓은 기간에서도 선택 월과 인접한 달을 한 번에 볼 수 있게 한다.
    if (monthShift(first,ISS_MGRID_MAX-1) < last) {
      const endStart=monthShift(last,1-ISS_MGRID_MAX);
      const near=monthShift(ym,-5);
      first=near<first ? first : near>endStart ? endStart : near;
    }
    const months=[];
    for(let m=first;m<=last&&months.length<ISS_MGRID_MAX;m=monthShift(m,1)) months.push(m);
    return months;
  }
  // 남은 건이 없는 달을 선택하면 완료 내역을 바로 연다.
  function selectIssueMonth(ym) {
    state.issuesNavMonth=ym;
    const entries=issueMonthBuckets(scopedIssues()).get(ym);
    state.issuesMonthDone=!!entries && !entries.open.length;
  }
  function renderMonthChooser(ym,buckets) {
    const thisMonth=todayKstYmd().slice(0,7);
    const todayButton=$('#iss-mnav-today');
    const here=buckets.get(thisMonth)?.open.length||0;
    todayButton.hidden=ym===thisMonth;
    todayButton.textContent=`이번 달 · 남은 ${here}건`;
    todayButton.title=`${issueMonthLabel(thisMonth)} 보기`;
    $('#iss-mnav-label').textContent=issueMonthLabel(ym);
    const {open,done}=buckets.get(ym)||{open:[],done:[]};
    const total=open.length+done.length;
    const completed=state.issuesMonthDone;
    $('#iss-month-left').textContent=open.length;
    $('#iss-month-done').textContent=done.length;
    for(const b of $$('#iss-monthhead [data-im-status]')) {
      b.setAttribute('aria-pressed', String((b.dataset.imStatus==='done')===completed));
    }
    const pct=total?Math.round(done.length*100/total):0;
    const meter=$('#iss-month-meter');
    meter.value=pct;
    meter.setAttribute('aria-valuetext',total?`전체 ${total}건 중 ${done.length}건 완료`:'등록된 업무 없음');
    $('#iss-month-percent').textContent=total?pct+'%':'—';
    window.YesMotion?.follow($('#iss-monthhead'), ym, open.length, done.length, pct);
    const cal=$('#iss-cal');
    const months=issueMonthGridMonths(ym,buckets);
    const buttons=months.map((m,idx)=>{
      const month=buckets.get(m);
      const left=month?.open.length||0, finished=month?.done.length||0;
      const year=m.slice(0,4), number=Number(m.slice(5));
      const boundary=idx===0||number===1;
      const current=m===thisMonth, on=m===ym;
      const cls=['iss-mbtn',!month?'is-empty':!left?'is-finished':'',current?'is-cur':'',on?'is-on':'',number===1&&idx?'new-year':''].filter(Boolean).join(' ');
      const label=`${issueMonthLabel(m)}${current?' 이번 달':''} · 남은 ${left}건 · 완료 ${finished}건`;
      return `<button type="button" data-iss-mgoto="${m}" class="${cls}" aria-pressed="${on}" aria-label="${esc(label)}" title="${esc(label)}">
        <span class="iss-mbtn-k">${boundary?'<small>'+year.slice(2)+'년</small> ':''}${number}월</span>
        <b class="iss-mbtn-n">${left?(on && completed?'남은 ':'')+left+'건':finished?'✓ 완료':'–'}</b>
      </button>`;
    }).join('');
    const hadFocus=cal.contains(document.activeElement);
    cal.innerHTML=`<div class="iss-mgrid" role="group" aria-label="월별 남은 업무">${buttons}</div>`;
    const strip=cal.firstElementChild, chosen=strip.querySelector('.is-on');
    if(chosen) {
      strip.scrollLeft=chosen.offsetLeft-(strip.clientWidth-chosen.offsetWidth)/2;
      if(hadFocus)chosen.focus({preventScroll:true});
    }
    return {items:completed?done:open,total};
  }

  // 후속관리 목록과 월별에서 같은 기한 기준을 사용한다. 완료된 건에는 경고를 표시하지 않는다.
  function issueDueTone(days, done) {
    if (done) return 'done';
    if (days == null) return 'none';
    return days < 0 ? 'late' : days === 0 ? 'today' : 'upcoming';
  }

  function issueMonthListHtml(items,completed) {
    const byDay = new Map();
    items.forEach((i) => {
      const w = issueWhen(i) || '';
      if (!byDay.has(w)) byDay.set(w, []);
      byDay.get(w).push(i);
    });
    const timeOf=i=>i.scheduled_at?Date.parse(i.scheduled_at):Number.MAX_SAFE_INTEGER;
    return Array.from(byDay.keys()).sort().map(ymd=>{
      const rows=byDay.get(ymd);
      rows.sort((a,b)=>timeOf(a)-timeOf(b)||issuePriorityIdx(a)-issuePriorityIdx(b)||Date.parse(a.created_at)-Date.parse(b.created_at));
      const diff=issueDaysLeft(rows[0]);
      const tone=issueDueTone(diff, completed);
      const date=`${Number(ymd.slice(5,7))}월 ${Number(ymd.slice(8))}일`;
      return `<section class="iss-daygroup" data-day="${tone}" id="iss-day-${esc(ymd)}">
        <h3 class="iss-dayhead">
          <span class="iss-daydate">${completed?'예정일 ':''}${esc(date)} <small>(${esc(issueWeekday(ymd))})</small></span>
          ${completed?'':`<span class="im-relative">${esc(ddayText(diff))}</span>`}
          <span class="iss-dayn">${rows.length}건</span>
        </h3>
        <ul class="ln-list">${rows.map(i=>issueItemHtml(i,true)).join('')}</ul>
      </section>`;
    }).join('');
  }
  function issuesMonthMatch(i) {
    const f = state.issuesMonth || '전체';
    if (f === '전체') return true;
    const thisM = (todayKstYmd() || '').slice(0, 7);
    if (f === '이번 달') return issueMonthOf(i) === thisM;
    if (f === '다음 달') return issueMonthOf(i) === monthShift(thisM, 1);
    return issueMonthOf(i) === f;
  }
  function issuesQMatch(i) {
    const q = (state.issuesQ || '').trim().toLowerCase();
    if (!q) return true;
    const text = [i.title,i.customer,i.task_type,i.next_action,i.result_note].filter(Boolean).join(' ').toLowerCase();
    return text.includes(q) || text.replace(/\s/g,'').includes(q.replace(/\s/g,''));
  }

  function issuesForFilter() {
    const active = scopedIssues().filter((i) => !issueIsDone(i));
    let list;
    if (state.issuesLate) {
      /* `먼저 보기` — 달·분류를 가리지 않고 지연된 미완료 건만 모은다(검색은 그 안에서) */
      list = active.filter((i) => issueIsLate(i) && issuesQMatch(i));
    } else {
      list = active.filter((i) => issuesMonthMatch(i) && issuesQMatch(i) && issuesFilterMatch(i));
    }
    const rank = (n) => (n == null ? 3 : n < 0 ? 0 : 1);
    const pr = issuePriorityIdx;
    return [...list].sort((a, b) => {
      const na = issueDaysLeft(a);
      const nb = issueDaysLeft(b);
      const ra = rank(na);
      const rb = rank(nb);
      if (ra !== rb) return ra - rb;
      if (na != null && nb != null && na !== nb) return na - nb;
      if (pr(a) !== pr(b)) return pr(a) - pr(b);
      return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
    });
  }

  /* 2026-12-13 종훈 님 요청 — "그리고 줄바꿈 띄워쓰기 굵기 이런것도 적용가능?" · "고객일정 내용이 길어지면 보기힘듬":
     일정 메모도 여러 줄로 쓰는 칸이 됐으니 카드에서도 입력한 그대로 보여 준다.
     먼저 esc()로 전부 글자로 막고, 그다음 `**굵게**`만 <strong>으로 바꾼다 — 태그를 넣어도 글자로 보인다.
     줄바꿈·연속 띄어쓰기는 .iss-next·.iss-result 의 white-space:pre-wrap 이 그대로 살린다. */
  /* 2026-12-29: 예전 글에 글자로 남은 <b>·<code> 같은 태그는 화면에서만 뺀다(실행하지 않고 지움, DB 값은 그대로) */
  function noTagText(s) {
    return String(s || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/?(?:b|strong|i|em|u|s|code|pre|mark|small|span|p|div)(?:\s[^<>]*)?>/gi, '');
  }
  function issueRichText(s) {
    return esc(noTagText(s)).replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  }

  /* 2026-12-18 — ` / `로 이어 쓴 긴 메모를 [상세]에서 항목별로 한 줄씩 끊어 준다.
     붙어 있는 슬래시는 건드리지 않는다: 주소 `https://…`, 날짜 `12/18`, `A/S` 같은 표기가 깨지지 않게
     **슬래시 양옆 중 한쪽에 띄어쓰기가 있을 때만** 구분자로 본다. */
  /* 2026-12-27 종훈 '후속관리도 고객예약처럼': 상세 본문은 고객예약과 같은 renderBody(줄바꿈·굵게·{red}·{형광}·목록·구분줄)로 그린다.
     ` / `로 이어 쓴 메모는 지금처럼 항목마다 한 줄씩 끊은 뒤 넘긴다. DB 값은 그대로. */
  function issueMemoText(s) {
    const parts = noTagText(s)
      .split(/\s+\/\s*|\s*\/\s+/)
      .map((p) => p.trim())
      .filter((p) => p.length > 0);
    return (parts.length ? parts : [String(s || '').trim()]).join('\n');
  }

  /* 메모 칸은 쓴 만큼 늘어난다(3줄~최대 320px) — 긴 고객일정이 칸 안에서 잘려 보이지 않게 (2026-12-13) */
  function fitIssueMemo() {
    ['#iss-f-next', '#iss-f-result'].forEach((sel) => {
      const el = $(sel);
      if (!el) return;
      el.style.height = 'auto';
      el.style.height = Math.min(el.scrollHeight, 320) + 'px';
    });
  }

  /* 후속관리 목록은 업무 유형과 기한을 표시한다.
     고객명·말머리·상태·우선순위·예약일시·금액과 ` / `로 이어 쓴 긴 메모는 기본으로 접어 두고
     [상세]를 누를 때 펼친다 — 카드 높이가 얇고 균일해진다. */
  const wideIssues = matchMedia('(min-width: 960px)');
  let selectedIssue = '', savedSearch = null;
  function capturePosition(skip) {
    const cards = $$('#fu-rows [data-iss-card]');
    const card = cards.find(c=>c.dataset.issCard!==String(skip) && c.getBoundingClientRect().top >= $('#iss-q').getBoundingClientRect().bottom);
    return {id:card?.dataset.issCard,top:card?.getBoundingClientRect().top,y:scrollY};
  }
  function restorePosition(pos) {
    if (!pos) return;
    const c = $$('#fu-rows [data-iss-card]').find(el=>el.dataset.issCard===pos.id);
    window.scrollTo({top:c ? scrollY+c.getBoundingClientRect().top-pos.top : pos.y,behavior:'instant'});
  }
  function syncPane() {
    const side = $('#fu-side');
    const cards = $$('#fu-rows [data-iss-card]');
    let current = cards.find(c=>c.dataset.issCard===selectedIssue);
    if (!current && wideIssues.matches) current = cards[0];
    selectedIssue = current?.dataset.issCard || '';
    side.hidden = !wideIssues.matches || !current;
    $('#fu-work').classList.toggle('split',!side.hidden);
    /* 2027-01-02 뮤즈 #727 1162, 종훈 '고쳐': PC에서 필터 패널을 열면 옆 상세 칸이 패널 높이만큼 밀려 내려가 짧아지고,
       칩 줄이 아래 고정한 버튼 줄에 가려 잘려 보였다. 옆 상세가 있을 때는 필터 패널을 왼쪽 목록 칸 맨 위로 옮겨
       상세 칸이 목록과 같은 높이에서 시작하게 한다. 옆 상세가 없으면(폰·빈 목록) 원래 자리(검색줄 아래)로 돌린다. */
    const tools = $('#iss-tools'), rows = $('#fu-rows');
    if (!side.hidden) { if (tools.parentElement !== rows) rows.prepend(tools); }
    else if (tools.parentElement === rows) $('#iss-monthnav').before(tools);
    side.innerHTML = '';
    for (const c of cards) {
      const on = c===current;
      const button = c.querySelector('.iss-toggle');
      const detail = c.querySelector('.iss-detail');
      c.classList.toggle('is-open',on);
      detail.hidden = !on || wideIssues.matches;
      button.setAttribute('aria-expanded',String(on));
      button.setAttribute('aria-controls',wideIssues.matches ? 'fu-side' : detail.id);
      button.setAttribute('aria-label',wideIssues.matches?'상세 보기':on?'상세 접기':'상세 펼치기');
      if (on && wideIssues.matches) side.innerHTML = '<div class="fu-kicker">선택한 후속관리</div><div class="iss-detail">'+detail.innerHTML+'</div>';
    }
    side.scrollTop=0;
    $$('#view-issues [data-fu-memo-text]').forEach((t)=>{ t.value = issueMemoDrafts[t.dataset.fuMemoText] || ''; });
    fitIssueSideSoon();
  }
  /* 2027-01-02 뮤즈 #726-2, 종훈 '3개 다 반영': PC 옆 상세가 첫 화면 아래로 길게 잘려 완료 버튼이 스크롤해야 보였다.
     고객예약(#708-3)처럼 상세 칸 높이를 지금 보이는 화면 안으로 맞추고, 날짜 변경·수정·완료 줄은 칸 맨 아래에 붙여 둔다(CSS). */
  let fuFitting = 0;
  function fitIssueSide() {
    fuFitting = 0;
    const side = $('#fu-side'), v = $('#view-issues');
    if (!side || !v || v.hidden || side.hidden || !wideIssues.matches) return;
    const stick = parseFloat(getComputedStyle(side).top) || 0;
    const top = Math.max(side.getBoundingClientRect().top, stick);
    v.style.setProperty('--fu-side-h', Math.max(240, Math.round(innerHeight - top - 16)) + 'px');
  }
  function fitIssueSideSoon() { if (!fuFitting) fuFitting = requestAnimationFrame(fitIssueSide); }
  addEventListener('scroll', fitIssueSideSoon, { passive: true });
  addEventListener('resize', fitIssueSideSoon);
  // 필터 패널을 열고 닫거나 목록 높이가 바뀌면 상세 칸 위치가 달라지므로 다시 맞춘다.
  if (window.ResizeObserver) { const ro = new ResizeObserver(fitIssueSideSoon); ['#iss-tools', '#fu-work'].forEach((sel) => { const el = document.querySelector(sel); if (el) ro.observe(el); }); }
  /* 2026-12-29 종훈 '후속관리에 메모할 수 있는 칸': 상세에서 바로 적으면 날짜를 붙여 result_note 맨 아래에 한 줄씩 쌓는다.
     쓰다 만 글은 다른 건을 눌러도 남고, 저장 직전에 최신 값을 다시 읽어 다른 사람이 적은 메모를 덮어쓰지 않는다. */
  const issueMemoDrafts = {};
  async function addIssueMemo(id, btn) {
    const box = btn.closest('.fu-memo').querySelector('textarea');
    const text = box.value.trim();
    if (!text) { toast('메모를 적어 주세요.'); box.focus(); return; }
    btn.disabled = true; box.disabled = true;
    const pos = capturePosition();
    try {
      const { data: cur, error: readErr } = await db.from('issues').select('result_note,updated_at').eq('id', id).single();
      if (readErr) throw readErr;
      const line = `${todayKstYmd().slice(2).replace(/-/g, '.')} ${text}`;
      const { data: saved, error } = await db.from('issues')
        .update({ result_note: [String(cur.result_note || '').trim(), line].filter(Boolean).join('\n') })
        .eq('id', id).eq('updated_at', cur.updated_at).select('id');
      if (error) throw error;
      if (!saved || !saved.length) throw new Error('방금 다른 곳에서 바뀌었습니다. 다시 눌러 주세요.');
      delete issueMemoDrafts[id];
      toast('메모를 저장했습니다.');
      state.issuesDirty = true;
      await loadIssues(true, true);
      restorePosition(pos);
    } catch (err) {
      toast('메모 저장 실패: ' + lineDbError(err));
    } finally {
      btn.disabled = false; box.disabled = false;
    }
  }
  function selectIssue(card) {
    const id=card.dataset.issCard;
    selectedIssue = !wideIssues.matches && id===selectedIssue ? '' : id;
    syncPane();
    if (!wideIssues.matches && selectedIssue) card.scrollIntoView({block:'nearest'});
  }
  function searchIssues(value) {
    const q=value.trim();
    if (q && !savedSearch) savedSearch={pos:capturePosition(),id:selectedIssue};
    state.issuesQ=value;
    selectedIssue=q ? '' : savedSearch?.id || '';
    renderIssues();
    if (q) {
      const top=$('.iss-search-top').getBoundingClientRect().top;
      const bar=$('.topbar').offsetHeight;
      if (top<=bar+1) $('#fu-caption').scrollIntoView({block:'start'});
    } else {
      restorePosition(savedSearch?.pos);
      savedSearch=null;
    }
  }

  function issueItemHtml(i,byDay=false) {
    const n = issueDaysLeft(i);
    const catCls = ISSUE_CAT_CLASS[i.category] || 'ic-etc';
    const stCls = i.status === '진행중' ? 'is-doing' : i.status === '확인필요' ? 'is-check' : i.status === ISSUE_DONE ? 'is-done' : '';
    const prCls = i.priority === '높음' ? 'is-high' : i.priority === '낮음' ? 'is-low' : '';
    const imp = ISSUE_IMPORTANCES.includes(i.importance) ? i.importance : '참고';
    const cust = String(i.customer || '').trim();
    const task = String(i.task_type || '').trim();
    const when = i.scheduled_at
      ? `예약 ${fmtKstDateTime(i.scheduled_at)}`
      : issueDueYmd(i) ? `목표 ${fmtMd(issueDueYmd(i))}` : '날짜 없음';
    const done = issueIsDone(i);
    /* 완료 건은 '완료 12.29' 하나로 — 날짜가 목표일인지 완료일인지 헷갈리지 않게. 올해가 아니면 연도까지. */
    const doneDay = done && i.completed_at ? kstYmd(i.completed_at) : '';
    const badge = done ? `<span class="ln-dday is-done">완료${doneDay ? ' ' + (doneDay.slice(0, 4) === todayKstYmd().slice(0, 4) ? '' : doneDay.slice(2, 4) + '.') + fmtMd(doneDay) : ''}</span>` :
      (n == null ? '' : `<span class="ln-dday">${esc(ddayText(n))}</span>`);
    /* 중요도는 등록·수정 값으로 유지하고 목록에는 업무 유형만 표시한다. */
    const keyTask = task
      ? `<span class="iss-task">${esc(task)}</span>`
      : `<span class="ic-chip ${catCls}">${esc(issueCatLabel(i.category))}</span>`;
    const did = `iss-detail-${esc(i.id)}`;
    const titleRest=cust && (i.title || '').replace(cust,'').replace(task,'').trim().replace(/^[ ·:–-]+|[ ·:–-]+$/g,'');
    // 제목에서 이름과 업무를 빼면 '안내'만 남는 경우, 월별은 실제 할 일을 우선 보여 준다.
    const useMemo=byDay && /^(?:고객)?님?\s*(?:안내|확인|예정)?$/.test(titleRest);
    const summary=(!useMemo && titleRest) || noTagText(i.next_action || i.result_note) || titleRest || i.status;
    /* 2026-12-18 종훈 님 추가 지시 — `[수정]·[완료]`를 상세와 같은 줄에 두면 보려다 잘못 눌린다.
       카드(제목·본문)를 누르면 상세가 열리고, `[수정]·[완료]`는 **펼친 상세 맨 아래**에만 둔다. */
    const detail = `<div class="iss-detail" id="${did}" hidden>
        <strong class="fu-heading">${esc(i.title)}</strong>
        <p class="fu-date">${esc(i.scheduled_at ? fmtKstDateTime(i.scheduled_at) : i.due_date || '날짜 없음')} · ${esc(task || issueCatLabel(i.category))}</p>
        <div class="iss-detail-row">
          ${cust ? `<span class="iss-cust">${esc(cust)}</span>` : ''}
          <span class="ic-chip ${catCls}">${esc(issueCatLabel(i.category))}</span>
          <span class="iss-st ${stCls}">${esc(i.status || '대기')}</span>
          <span class="iss-pr ${prCls}">${esc(i.priority || '보통')}</span>
          ${imp !== '필수' ? `<span class="iss-imp is-ref">${esc(imp)}</span>` : ''}
          ${i.amount != null ? `<span class="iss-amount iss-detail-amt">${esc(won(i.amount))}</span>` : ''}
        </div>
        ${i.next_action ? `<h4 class="iss-sec">할 일 · 메모</h4><div class="post-body iss-body">${renderBody(issueMemoText(i.next_action))}</div>` : ''}
        ${i.result_note ? '<h4 class="iss-sec">'+(done?'처리 결과':'진행 메모')+'</h4><div class="post-body iss-body iss-record">'+renderBody(noTagText(i.result_note))+'</div>' : ''}
        <div class="fu-memo">
          <textarea rows="2" maxlength="800" data-fu-memo-text="${esc(i.id)}" aria-label="메모 추가" placeholder="메모 추가 · 예) 전화 안 받음, 내일 다시"></textarea>
          <button type="button" class="ln-btn" data-fu-memo-save="${esc(i.id)}">메모 저장</button>
        </div>
        <div class="iss-actions iss-detail-actions">
          ${done ? '' : '<button class="ln-btn" data-fu-date="'+esc(i.id)+'">날짜 변경</button>'}
          <button type="button" class="ln-btn ln-btn-xs" data-iss-edit="${esc(i.id)}">수정</button>
          ${done ? '' : '<button class="ln-btn ok" data-iss-done="'+esc(i.id)+'">완료</button>'}
        </div>
      </div>`;
    return `<li class="ln-item" data-iss-card="${esc(i.id)}" data-tone="${issueDueTone(n, done)}">
      <div class="ln-item-head">
        <h3 class="iss-title">${esc(cust || i.title || '(제목 없음)')}</h3>
        <span class="iss-chips">${keyTask}</span>
        <span class="iss-head-side">
          ${!byDay||done?badge:i.scheduled_at?'<span class="im-time">'+esc(fmtKstTime(i.scheduled_at))+'</span>':''}
          <button type="button" class="iss-toggle" data-iss-more="${esc(i.id)}" aria-expanded="false" aria-controls="${did}" aria-label="상세 펼치기">
            <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="m6 9 6 6 6-6"/></svg>
          </button>
        </span>
      </div>
      <div class="ln-item-meta">
        <span class="fu-summary">${esc(summary)}</span>
        <span class="iss-when"${doneDay||byDay ? ' hidden' : ''}><span class="iss-due">${esc(state.issuesQ.trim() && !i.scheduled_at ? i.due_date || '날짜 없음' : when)}</span></span>
      </div>
      ${detail}
    </li>`;
  }

  function issueHistItemHtml(i) {
    const catCls = ISSUE_CAT_CLASS[i.category] || 'ic-etc';
    const when = i.completed_at ? fmtKstTime(i.completed_at) : '';
    return `<li class="ln-item">
      <div class="ln-item-head">
        <h3 class="iss-title">${esc(i.title || '(제목 없음)')}</h3>
        ${when ? `<span class="ln-dday is-done">${esc(when)} 완료</span>` : ''}
      </div>
      <div class="ln-item-meta">
        <span class="iss-chips">
          <span class="ic-chip ${catCls}">${esc(issueCatLabel(i.category))}</span>
          ${issueDueYmd(i) ? `<span class="iss-pr">목표 ${esc(fmtMd(issueDueYmd(i)))}</span>` : ''}
          ${i.amount != null ? `<span class="iss-pr">${esc(won(i.amount))}</span>` : ''}
        </span>
      </div>
      ${i.next_action ? `<div class="iss-next">${issueRichText(i.next_action)}</div>` : ''}
      ${i.result_note ? `<div class="iss-result"><span class="iss-result-k">처리결과</span>${issueRichText(i.result_note)}</div>` : ''}
      <div class="iss-actions"><button type="button" class="ln-btn ln-btn-xs" data-iss-edit="${esc(i.id)}">수정</button></div>
    </li>`;
  }

  /* 매장업무 완료 — 결산·자료실 서브 탭 (2026-11-28 일정 탭에서 이동).
     2026-12-29: 고객 건은 후속관리 › 완료고객에서 보므로 여기서는 매장업무만. 기록(DB)은 그대로. */
  function issueStoreDone() { return issueStore().list.filter((i) => issueIsDone(i) && inIssueScope(i, '매장업무')); }
  function renderIssueHistory() {
    const q = (state.archHistQ || '').trim().toLowerCase();
    const cat = state.archHistCat || '전체';
    const doneAll = issueStoreDone();
    let rows = doneAll;
    if (cat !== '전체') rows = rows.filter((i) => i.category === cat);
    if (q) {
      rows = rows.filter((i) => [i.title, i.next_action, i.result_note]
        .filter(Boolean).join(' ').toLowerCase().includes(q));
    }
    const stamp = (i) => (i.completed_at ? new Date(i.completed_at).getTime()
      : issueDueYmd(i) ? new Date(issueDueYmd(i) + 'T00:00:00+09:00').getTime()
        : new Date(i.created_at || 0).getTime());
    rows.sort((a, b) => stamp(b) - stamp(a));
    const groups = new Map();
    rows.forEach((i) => {
      const key = (i.completed_at && kstYmd(i.completed_at)) || issueDueYmd(i) || kstYmd(i.created_at) || '';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(i);
    });
    const html = Array.from(groups.entries()).map(([key, items]) => {
      const d = ymdDate(key);
      const label = d ? `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일` : '날짜 없음';
      return `<div class="iss-hist-group">
        <h3 class="iss-hist-month">${esc(label)} <span class="iss-n">${items.length}건</span></h3>
        <ul class="ln-list">${items.map(issueHistItemHtml).join('')}</ul>
      </div>`;
    }).join('');
    const box = $('#arch-history-list');
    if (box) box.innerHTML = html;
    const empty = $('#arch-history-empty');
    if (empty) empty.hidden = rows.length > 0;
    /* 2026-12-30 뮤즈 #670-2: 칩 켜짐 표시를 완료 기록 화면에서 직접 맞춘다.
       예전엔 업무 화면(renderIssues)에서만 바꿔서 자료실에서는 '전체'가 계속 켜져 보였다. */
    $$('#arch-hist-filters .ln-filter').forEach((b) => {
      const on = b.dataset.archHistFilter === cat;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    const foot = $('#arch-history-foot');
    if (foot) foot.textContent = `매장업무 완료 ${rows.length}건${cat !== '전체' ? ` · ${cat}` : ''}${q ? ` · ‘${q}’ 검색` : ''}`;
    const n = $('#arch-mode-hist-n');
    if (n) n.textContent = String(doneAll.length);
  }

  /* 2026-12-29 종훈 '컨텐츠가 주': 위쪽 숫자 상자 대신 목록 안에서 기한 지남 / 오늘 / 7일 이내 / 월별로 나눈다 */
  function issueGroupedHtml(list) {
    const thisM = (todayKstYmd() || '').slice(0, 7);
    const nameOf = (i) => {
      const n = issueDaysLeft(i);
      if (n == null) return '날짜 없음';
      if (n < 0) return '기한 지남';
      if (n === 0) return '오늘';
      if (n <= 7) return '7일 이내';
      const ym = issueMonthOf(i);
      return ym < monthShift(thisM, 12) ? `${Number(ym.slice(5))}월` : `${ym.slice(2, 4)}년 ${Number(ym.slice(5))}월`;
    };
    const groups = new Map();
    list.forEach((i) => { const k = nameOf(i); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); });
    return Array.from(groups, ([k, items]) =>
      `<li class="list-group" data-tone="${issueDueTone(issueDaysLeft(items[0]), false)}" role="heading" aria-level="3">${esc(k)} <b>${items.length}</b></li>` + items.map(i=>issueItemHtml(i)).join('')).join('');
  }

  function renderIssues() {
    const doneView = state.issuesScope===ISSUE_DONE_SCOPE;
    /* 완료고객에서는 위쪽 진행 숫자를 고객지원 기준으로 두고, 누르면 고객지원으로 돌아간다 */
    const everything=issueStore().list, scoped=scopedIssues(), base=doneView?everything.filter((i)=>inIssueScope(i,'고객지원')):scoped, s=issueStats(base);
    /* 매장업무에 기한 지남·오늘 건이 있을 때만 탭에 작은 빨간 점 (2026-12-29 종훈: 고객지원 화면의 매장업무 알림 줄은 뺌) */
    const hotN=everything.filter((i)=>!issueIsDone(i) && inIssueScope(i,'매장업무') && issueDaysLeft(i)!=null && issueDaysLeft(i)<=0).length, dot=$('#iss-store-n');
    dot.hidden=!hotN;
    dot.title=hotN?`기한 지남·오늘 ${hotN}건`:'';
    const elsewhere=$('#fu-else');
    elsewhere.hidden=true; elsewhere.replaceChildren();
    for (const b of $$('#iss-scope button')) {
      const name=b.dataset.scope;
      b.setAttribute('aria-pressed',String(name===state.issuesScope));
      if(name!==ISSUE_MONTH_SCOPE) b.querySelector('b').textContent=everything.filter((i)=>inIssueScope(i,name) && (name===ISSUE_DONE_SCOPE || !issueIsDone(i))).length;
    }
    /* 2026-12-24 #503: 후속관리에서 뺀 개통 전 건 수 — 고객예약으로 가는 안내 한 줄 */
    const pre = $('#iss-preopen');
    if (pre) {
      const np = issuePreOpen().length;
      pre.hidden = !np || doneView || state.issuesScope===ISSUE_MONTH_SCOPE || state.issuesScope==='매장업무' || !!state.issuesQ;
      pre.textContent = np ? `개통 전 ${np}건 · 고객예약 ›` : '';
    }
    $('#iss-sum-over').textContent = String(s.over);

    const active = base.filter((i) => !issueIsDone(i));
    const undated = active.filter(i => !issueWhen(i)).length;
    const withoutDate = $('#iss-undated');
    withoutDate.hidden = !undated || doneView || !!state.issuesQ;
    withoutDate.querySelector('b').textContent = undated;
    if (!undated && state.issuesFilter === '날짜 미지정') state.issuesFilter = '전체';
    const counts = {
      '전체': active.length,
      '오늘': active.filter((i) => issueDaysLeft(i) === 0).length,
      '7일 이내': active.filter((i) => { const n = issueDaysLeft(i); return n != null && n >= 0 && n <= 7; }).length
    };
    ISSUE_CATEGORIES.forEach((c) => { counts[c] = active.filter((i) => i.category === c).length; });

    /* 2026-12-10 #214: 월별 필터 칩 — 전체 / 이번 달 / 다음 달 + 고른 달(YYYY-MM) */
    const monBox = $('#iss-months');
    if (monBox) {
      const thisM = (todayKstYmd() || '').slice(0, 7);
      const nextM = monthShift(thisM, 1);
      const cur = state.issuesMonth || '전체';
      const keys = ['전체', '이번 달', '다음 달'];
      if (cur !== '전체' && !keys.includes(cur)) keys.push(cur);
      const nOf = (key) => active.filter((i) => {
        if (key === '전체') return true;
        if (key === '이번 달') return issueMonthOf(i) === thisM;
        if (key === '다음 달') return issueMonthOf(i) === nextM;
        return issueMonthOf(i) === key;
      }).length;
      monBox.innerHTML = keys.map((k) => {
        const label = /^\d{4}-\d{2}$/.test(k) ? `${Number(k.slice(5, 7))}월` : k;
        const on = k === cur;
        return `<button type="button" class="ln-filter${on ? ' active' : ''}" data-iss-month="${esc(k)}" aria-pressed="${on}">${esc(label)} <span class="ln-n">${nOf(k)}</span></button>`;
      }).join('');
      const pick = $('#iss-month-pick');
      if (pick && /^\d{4}-\d{2}$/.test(cur) && pick.value !== cur) pick.value = cur;
    }
    /* 2027-01-02 뮤즈 #726-1: 필터 패널 두 줄에 그룹 제목 — 매장업무에서는 분류 칩이 같이 나오므로 '상태·분류' */
    const fk = $('#iss-filters-k');
    if (fk) fk.textContent = state.issuesScope === '매장업무' ? '상태·분류' : '상태';
    $$('#iss-filters .ln-filter').forEach((b) => {
      const key = b.dataset.issFilter;
      b.hidden=ISSUE_CATEGORIES.includes(key) &&
        (state.issuesScope!=='매장업무'||key==='고객예약');
      const on = !state.issuesLate && key === (state.issuesFilter || '전체');
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
      const n = $('.ln-n', b);
      if (n && key) n.textContent = String(counts[key] || 0);
    });
    const view = issViewGet(), monthView = view === '월별';
    const vIss = $('#view-issues');
    if (vIss) vIss.classList.toggle('is-listview', view !== '월별');
    if (state.issuesLate && s.over===0) state.issuesLate=false;
    const ul = $('#iss-list');
    const ml = $('#iss-mlist');
    const empty = $('#iss-empty');
    const mempty = $('#iss-mempty');
    const monRow = $('#iss-months');
    const pick = $('#iss-month-pick');
    const navRow = $('#iss-monthnav');
    const cal = $('#iss-cal');
    const mhead = $('#iss-monthhead');
    const q = (state.issuesQ || '').trim();
    const stamp = state.issues && state.issues.at ? fmtFull(state.issues.at.toISOString()) : '';
    const foot = $('#iss-foot');

    const keys={today:'오늘',soon:'7일 이내',active:'전체',undated:'날짜 미지정'};
    for (const b of $$('#view-issues [data-fu]')) {
      const key=b.dataset.fu;
      const on=!q && !doneView && view==='목록' && (state.issuesLate ? key==='over' : state.issuesMonth==='전체' && keys[key]===state.issuesFilter);
      b.classList.toggle('active',on);
      b.setAttribute('aria-pressed',String(on));
    }
    withoutDate.querySelector('span').textContent = withoutDate.getAttribute('aria-pressed')==='true' ? '전체 진행 보기' : '모아보기 ›';
    const tools=$('#iss-tools'), opt=$('#iss-options'), caption=$('#fu-caption');
    const monthFilter=view==='목록'&&!state.issuesLate&&state.issuesMonth!=='전체';
    const filtered=!q&&!doneView&&(state.issuesLate||state.issuesFilter!=='전체'||monthFilter);
    opt.classList.toggle('is-on',filtered);
    opt.hidden=!!q||doneView||monthView;
    $('#iss-q').placeholder=doneView?'완료고객 검색 · 이름, 할 일, 번호 뒷자리':state.issuesScope==='매장업무'?'매장업무 검색 · 전체 기간':'전체 기간 · 고객, 할 일, 번호 뒷자리';
    tools.hidden=!!q||doneView||monthView||opt.getAttribute('aria-expanded')!=='true';
    foot.hidden=!!q;
    $('#fu-clear').hidden=!q;
    caption.hidden=!q&&!filtered;
    if (q) {
      for (const el of [navRow,cal,mhead,ml,mempty,foot]) el.hidden=true;
      ml.replaceChildren();
      const digits=/^[\d().\s-]+$/.test(q) ? digitsOnly(q) : '';
      const matched=everything.filter(i=>issuesQMatch(i) || (digits.length>=4 &&
        [i.customer,i.title,i.next_action,i.result_note].some(t=>String(t||'').replace(/(\d)[(). -]+(?=\d)/g,'$1').includes(digits))));
      const results=matched.filter((i)=>inIssueScope(i));
      /* 다른 메뉴에만 있는 결과는 건수와 함께 바로 넘어가는 버튼으로 알려 준다 */
      elsewhere.innerHTML=['고객지원','매장업무'].map((name)=>{
        const n=matched.filter((i)=>inIssueScope(i,name) && !inIssueScope(i)).length;
        return n?`<button type="button" class="ln-btn" data-scope="${name}">${name}${doneView&&name==='고객지원'?' 진행':''} ${n}건 보기 ›</button>`:'';
      }).join('');
      elsewhere.hidden=!elsewhere.childElementCount;
      results.sort((a,b)=>Number(issueIsDone(a))-Number(issueIsDone(b)) ||
        (issueIsDone(a)?String(b.completed_at).localeCompare(String(a.completed_at)):(issueWhen(a)||'9999').localeCompare(issueWhen(b)||'9999')));
      const done=results.filter(issueIsDone).length;
      caption.textContent=doneView?`완료고객 · 전체 기간  ·  ${done}건`:`${monthView?'고객지원':state.issuesScope} · 전체 기간  ·  진행 ${results.length-done}건  ·  완료 ${done}건`;
      ul.innerHTML=results.map(i=>issueItemHtml(i)).join('');
      ul.hidden=!results.length;
      empty.hidden=!!results.length;
      empty.textContent=elsewhere.hidden?'일치하는 기록이 없어요. 이름이나 번호 뒷자리를 확인해 주세요.':`${monthView?'고객지원':state.issuesScope}에는 없어요. 위 버튼을 눌러 보세요.`;
    } else if (doneView) {
      for (const el of [navRow,cal,mhead,ml,mempty]) el.hidden=true;
      ml.replaceChildren();
      const at=(i)=>new Date(i.completed_at||i.updated_at||i.created_at||0).getTime();
      const list=[...scoped].sort((a,b)=>at(b)-at(a));
      ul.innerHTML=list.map(i=>issueItemHtml(i)).join('');
      ul.hidden=!list.length;
      empty.hidden=!!list.length;
      empty.textContent='완료한 고객 건이 아직 없어요.';
      foot.textContent=stamp?`기준 ${stamp}`:'';
    } else if (monthView) {
      const ym=issueNavMonth();
      navRow.hidden=cal.hidden=mhead.hidden=false;
      monRow.hidden=pick.hidden=true;
      const {items,total}=renderMonthChooser(ym,issueMonthBuckets(scoped));
      ml.innerHTML=issueMonthListHtml(items,state.issuesMonthDone);
      ml.hidden=!items.length;
      ul.replaceChildren();
      ul.hidden=empty.hidden=true;
      mempty.hidden=!!items.length;
      if(!items.length) {
        const message=!total?'이 달에 예정된 고객지원이 없어요.':state.issuesMonthDone?'아직 완료한 업무가 없어요.':'이 달의 고객지원을 모두 완료했어요.';
        const action=total?`<button type="button" class="ln-btn" data-im-status="${state.issuesMonthDone?'open':'done'}">${state.issuesMonthDone?'남은 업무 보기':'완료 내역 보기'}</button>`:'';
        mempty.innerHTML=`<span>${message}</span>${action}`;
      }
      foot.textContent=stamp?'기준 '+stamp:'';
    } else {
      if (monRow) monRow.hidden = false;
      if (pick) pick.hidden = false;
      if (navRow) navRow.hidden = true;
      if (cal) { cal.hidden = true; cal.innerHTML = ''; }
      if (mhead) mhead.hidden = true;
      const list = issuesForFilter();
      /* ⋯에서 고른 필터가 걸려 있으면 무엇을 보는지와 되돌리는 버튼을 한 줄로 */
      if (filtered) caption.innerHTML=`${esc([state.issuesLate?'기한 초과':state.issuesFilter!=='전체'?issueCatLabel(state.issuesFilter):'',monthFilter?(/^\d{4}-\d{2}$/.test(state.issuesMonth)?issueMonthLabel(state.issuesMonth):state.issuesMonth):''].filter(Boolean).join(' · '))} ${list.length}건 <button type="button" class="ln-btn" data-fu="active">필터 해제</button>`;
      if (ul) { ul.innerHTML = issueGroupedHtml(list); ul.hidden = list.length === 0; }
      if (ml) { ml.innerHTML = ''; ml.hidden = true; }
      if (empty) {
        empty.hidden = list.length > 0;
        empty.innerHTML = state.issuesLate
          ? '지연된 후속관리가 없습니다.'
          : '선택한 조건에 맞는 진행 업무가 없어요.';
      }
      if (mempty) mempty.hidden = true;
      const monKey = state.issuesMonth || '전체';
      const monLabel = monKey === '전체' ? '' : (/^\d{4}-\d{2}$/.test(monKey) ? `${monKey.slice(0, 4)}-${monKey.slice(5, 7)}` : monKey);
      const mon = state.issuesLate ? ' · 지연만 보기' : (monLabel ? ` · ${monLabel}` : '');
      if (foot) {
        foot.textContent = stamp
          ? `기준 ${stamp} · 보임 ${list.length}건${mon}${q ? ` · ‘${q}’ 검색` : ''} · 진행 ${s.active}건 · 완료 ${s.done}건`
          : '';
      }
    }
    syncPane();
    renderIssueHistory();
  }

  /* 2026-12-29 종훈 '기본을 고객지원으로': 타일로 들어오면 늘 고객지원 첫 화면부터. 상세를 보고 뒤로 올 때는 보던 탭 그대로. */
  function resetIssuesHome() {
    state.issuesScope = '고객지원'; state.issuesFilter = '전체'; state.issuesMonth = '전체'; state.issuesLate = false; state.issuesNavMonth = ''; state.issuesMonthDone=false;
    state.issuesQ = ''; $('#iss-q').value = ''; $('#iss-month-pick').value = '';
    $('#iss-options').setAttribute('aria-expanded', 'false');
    selectedIssue = ''; savedSearch = null;
  }
  /* 홈 타일 숫자(오늘 건)가 매장업무뿐인 날에만 매장업무로 연다 */
  function issueTileScope() {
    const today = issueStore().list.filter((i) => !issueIsDone(i) && issueDaysLeft(i) === 0);
    return today.length && today.every((i) => issueHomeScope(i) === '매장업무') ? '매장업무' : '고객지원';
  }

  async function loadIssues(force, keepView) {
    if (!keepView) showView('issues');
    if (state.issues && !force && !state.issuesDirty) { renderIssues(); return; }
    /* 불러오는 중·오류 줄은 지금 보이는 보기(목록/월별) 안에 띄운다 (2026-12-13) */
    const loadingBox = () => (issViewGet() === '월별' ? $('#iss-mlist') : $('#iss-list'));
    const showLoading = (html) => {
      const box = loadingBox();
      if (!box) return;
      box.innerHTML = html;
      box.hidden = false;
      const other = issViewGet() === '월별' ? $('#iss-list') : $('#iss-mlist');
      if (other) other.hidden = true;
      const emp = issViewGet() === '월별' ? $('#iss-mempty') : $('#iss-empty');
      if (emp) emp.hidden = true;
    };
    if (!state.issues) showLoading('<div class="ln-loading">불러오는 중…</div>');
    const { data, error } = await db.from('issues').select('*').order('created_at', { ascending: false });
    if (error) {
      if (isAuthError(error)) return forceLogin();
      const msg = (error.code === '42501' || error.code === 'PGRST301')
        ? '후속관리 데이터에 접근할 권한이 없습니다. (Supabase RLS)'
        : (error.message || String(error));
      showLoading(`<div class="ln-loading">후속관리를 불러오지 못했습니다: ${esc(msg)}</div>`);
      return;
    }
    state.issues = { list: data || [], at: new Date() };
    state.issuesDirty = false;
    renderIssues();
  }

  /* --- 폼 --- */
  function issueSegSet(sel, value, key) {
    $$(sel + ' button').forEach((b) => {
      const on = b.dataset[key] === value;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }
  function issueFormState() {
    const f = $('#issue-form');
    return {
      cat: (f && f.dataset.cat) || '기타',
      status: (f && f.dataset.status) || '대기',
      priority: (f && f.dataset.priority) || '보통',
      importance: (f && f.dataset.importance) || '참고'
    };
  }
  function syncIssueFormUi() {
    const { status, cat } = issueFormState();
    const type = $('#iss-f-task').value;
    for (const b of $$('#iss-kinds button')) b.setAttribute('aria-pressed',String(cat==='고객예약' && taskKey(type)===taskKey(b.dataset.issKind)));
    const pre = issueIsPreOpen({category:cat, task_type:type, title:$('#iss-f-title').value});
    $('#issue-form-title').textContent = (pre ? '개통 전 일정' : '후속관리') + (state.issueFormId ? ' 수정' : ' 등록');
    $('#iss-f-cats [data-iss-cat="고객예약"]').textContent = pre ? '개통 전' : '고객 후속';
    const hint = $('#iss-f-result-hint');
    if (hint) hint.textContent = status === ISSUE_DONE ? '(완료 기록에 같이 남습니다)' : '(진행 중이면 메모, 끝나면 결과)';
  }
  function showIssueFormError(msg) {
    const el = $('#iss-form-error');
    if (!el) return;
    el.textContent = msg;
    el.hidden = !msg;
  }

  // 빠른 등록도 기존 후속관리와 같은 필드로 한 번만 저장한다. 수정은 원래의 전체 양식을 쓴다.
  const fastLabels={'요금제':'변경일','부가':'해지일','비용':'지원일'};
  function chooseTemplate(name, focus=false) {
    const form=$('#issue-form'), fast=!!fastLabels[name] && !state.issueFormId;
    form.dataset.template=fast?name:'일반';
    $('#iss-templates').hidden=!!state.issueFormId;
    $('#iss-standard').hidden=fast;
    $('#iss-fast').hidden=!fast;
    $('#iss-kinds').hidden=!state.issueFormId;
    for(const b of $$('#iss-templates button')) b.setAttribute('aria-pressed',String(b.dataset.template===form.dataset.template));
    for(const box of $$('#iss-fast [data-fields]')) box.hidden=box.dataset.fields!==name;
    for(const pane of [$('#iss-fast'),$('#iss-standard')]) {
      for(const field of pane.querySelectorAll('input,textarea,select,button')) field.disabled=pane.hidden||!!field.closest('[data-fields][hidden]');
    }
    showIssueFormError('');
    if(fast) {
      $('#issue-form-title').textContent='고객지원 등록';
      $('#fast-when').textContent=fastLabels[name]+' · 미정이면 비워 두세요';
      updateFastPreview();
    } else syncIssueFormUi();
    form.scrollTop=0;
    if(focus) $(fast?'#fast-name':'#iss-f-title').focus();
  }
  function fastIssue() {
    const name=$('#issue-form').dataset.template;
    const val=k=>$('#fast-'+k).value.trim();
    const customer=val('name'), due_date=val('day')||null;
    const task_type=name==='요금제'?'요금제 변경':name==='비용'?'비용지원':val('action');
    const entry=name==='요금제'?'to':name==='부가'?'service':'cost';
    const item=val(entry);
    const detail=name==='요금제'&&val('from')?val('from')+' → '+item:item;
    const raw=val('amount').replace(/,/g,'');
    const amount=name==='비용' && /^\d+$/.test(raw)?Number(raw):null;
    const title=[customer,task_type,detail].filter(Boolean).join(' · ');
    const payload={title,category:'고객예약',task_type,customer,amount,due_date,
      priority:'보통',importance:'필수',status:'대기',scheduled_at:null,result_note:null,
      next_action:[detail,val('memo')].filter(Boolean).join('\n')};
    let error;
    if(!customer) error=['name','고객 구분명을 입력해 주세요.'];
    else if(!item) error=[entry,({to:'변경할 요금제를',service:'서비스·보험명을',cost:'지원 항목을'})[entry]+' 입력해 주세요.'];
    else if(name==='비용' && (!amount || amount>999999999)) error=['amount','지원 금액을 1원부터 999,999,999원까지 숫자로 입력해 주세요.'];
    return {payload,error};
  }
  function updateFastPreview() {
    const {payload:p}=fastIssue();
    $('#fast-preview').textContent=[p.title,p.amount?Number(p.amount).toLocaleString('ko-KR')+'원':'',p.due_date||'날짜 미지정'].filter(Boolean).join(' · ');
  }
  function openIssueForm(id, presetCat, focusField = '#iss-f-title') {
    const i = id ? issueById(id) : null;
    state.issueFormId = i ? String(i.id) : null;
    $('#issue-form-title').textContent = i ? '후속관리 수정' : '후속관리 등록';
    const cat = i ? i.category : (ISSUE_CATEGORIES.includes(presetCat) ? presetCat : '기타');
    const status = i ? (i.status || '대기') : '대기';
    const priority = i ? (i.priority || '보통') : '보통';
    const importance = i && ISSUE_IMPORTANCES.includes(i.importance) ? i.importance : (cat === '고객예약' ? '필수' : '참고');
    const f = $('#issue-form');
    f.dataset.cat = cat;
    f.dataset.fixedCat = presetCat || '';
    f.dataset.status = status;
    f.dataset.priority = priority;
    f.dataset.importance = importance;
    issueSegSet('#iss-f-cats', cat, 'issCat');
    issueSegSet('#iss-f-status', status, 'issStatus');
    issueSegSet('#iss-f-priority', priority, 'issPriority');
    issueSegSet('#iss-f-imp', importance, 'issImp');
    $('#iss-f-title').value = (i && i.title) || '';
    if ($('#iss-f-customer')) $('#iss-f-customer').value = (i && i.customer) || '';
    if ($('#iss-f-task')) $('#iss-f-task').value = (i && i.task_type) || '';
    $('#iss-f-due').value = issueDueYmd(i) || '';
    $('#iss-f-sched').value = i && i.scheduled_at ? kstInputValue(i.scheduled_at) : '';
    $('#iss-f-next').value = (i && i.next_action) || '';
    $('#iss-f-amount').value = i && i.amount != null ? Number(i.amount).toLocaleString('ko-KR') : '';
    $('#iss-f-result').value = (i && i.result_note) || '';
    showIssueFormError('');
    for(const input of $$('#iss-fast input,#iss-fast textarea')) input.value='';
    $('#fast-action').selectedIndex=0;
    chooseTemplate('일반');
    openModal('#issue-form-modal');
    f.scrollTop=0;
    setTimeout(() => { fitIssueMemo(); const el = $(focusField); if (el) el.focus(); }, 80);
  }

  async function submitIssueForm(e) {
    e.preventDefault();
    showIssueFormError('');
    if($('#btn-issue-save').disabled)return;
    const quick=!state.issueFormId && $('#issue-form').dataset.template!=='일반';
    let payload;
    if(quick) {
      const draft=fastIssue();
      if(draft.error) {
        showIssueFormError(draft.error[1]);
        $('#fast-'+draft.error[0]).focus();
        return;
      }
      payload=draft.payload;
    } else {
      const v = issueFormState();
      const title = $('#iss-f-title').value.trim();
      if (!title) return showIssueFormError('제목을 입력해 주세요.');
      if (!ISSUE_CATEGORIES.includes(v.cat)) return showIssueFormError('분류를 골라 주세요.');
      if (!ISSUE_STATUSES.includes(v.status)) return showIssueFormError('상태를 골라 주세요.');
      const amountRaw = digitsOnly($('#iss-f-amount').value);
      const customerVal = ($('#iss-f-customer') || {}).value || '';
      const taskVal = ($('#iss-f-task') || {}).value || '';
      payload = {
        title,
        category: v.cat,
        status: v.status,
        priority: v.priority,
        importance: v.importance,
        customer: customerVal.trim() || null,
        task_type: taskVal.trim() || null,
        due_date: $('#iss-f-due').value || null,
        scheduled_at: kstInputToIso($('#iss-f-sched').value),
        next_action: $('#iss-f-next').value.trim() || null,
        amount: amountRaw ? Number(amountRaw) : null,
        result_note: $('#iss-f-result').value.trim() || null
      };
    }
    const cur = state.issueFormId ? issueById(state.issueFormId) : null;
    if (payload.status === ISSUE_DONE) {
      payload.is_active = false;
      payload.completed_at = (cur && cur.completed_at) || new Date().toISOString();
    } else {
      payload.is_active = true;
      payload.completed_at = null;
    }

    const btn = $('#btn-issue-save');
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = '저장 중…';
    try {
      if (state.issueFormId) {
        const { error } = await db.from('issues').update(payload).eq('id', state.issueFormId);
        if (error) throw error;
        toast(issueIsPreOpen(payload) ? '개통 전 일정을 수정했습니다. 고객예약에서 확인하세요.' : '후속관리를 수정했습니다.');
      } else {
        const { error } = await db.from('issues').insert(payload);
        if (error) throw error;
        toast(issueIsPreOpen(payload) ? '개통 전 일정을 등록했습니다. 고객예약에서 확인하세요.' : '후속관리를 등록했습니다.');
      }
      closeModal('#issue-form-modal');
      if (!state.issueFormId) {
        if(!inIssueScope(payload)) state.issuesScope=issueHomeScope(payload);
        state.issuesLate=false;state.issuesFilter='전체';state.issuesMonth='전체';
        state.issuesQ=$('#iss-q').value='';savedSearch=null;
        $('#iss-month-pick').value='';
        $('#iss-options').setAttribute('aria-expanded','false');
      }
      state.issueFormId = null;
      /* 월별로 보고 있었으면 저장한 일정의 달로 이동 — 저장했는데 안 보이는 일을 막는다 (2026-12-13) */
      const jumpYmd = payload.scheduled_at ? kstYmd(payload.scheduled_at) : payload.due_date;
      if (issViewGet() === '월별' && jumpYmd) {
        state.issuesNavMonth=jumpYmd.slice(0,7);
        state.issuesMonthDone=issueIsDone(payload);
      }
      state.issuesDirty = true; state.dashDirty = true; refreshTileCounts(true);
      await loadIssues(true, true);
      if (booking?.fromAgenda()) history.back();
      /* 화면은 그대로 둔다 — 결산·자료실 › 완료 기록에서 수정할 수도 있다 (2026-11-28) */
    } catch (err) {
      showIssueFormError(lineDbError(err));
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  }

  /* --- 완료 처리 --- */
  function openIssueComplete(id) {
    const i = issueById(id);
    if (!i) return;
    $('#iss-c-id').value = String(i.id);
    $('#iss-c-note').value = i.result_note || '';
    const short = String(i.title || '').length > 24 ? String(i.title).slice(0, 24) + '…' : String(i.title || '');
    $('#issue-complete-title').textContent = `${short} 완료`;
    $('#iss-complete-error').hidden = true;
    openModal('#issue-complete-modal');
  }

  async function submitIssueComplete(e) {
    e.preventDefault();
    const id = $('#iss-c-id').value;
    const note = $('#iss-c-note').value.trim();
    const errEl = $('#iss-complete-error');
    errEl.hidden = true;
    if (!id) return;
    const btn = $('#btn-issue-complete');
    btn.disabled = true;
    try {
      const { error } = await db.from('issues').update({
        status: ISSUE_DONE,
        is_active: false,
        completed_at: new Date().toISOString(),
        result_note: note || null
      }).eq('id', id);
      if (error) throw error;
      toast('완료 처리했습니다.');
      closeModal('#issue-complete-modal');
      state.issuesDirty = true; state.dashDirty = true; refreshTileCounts(true);
      await loadIssues(true, true);
    } catch (ex) {
      errEl.textContent = lineDbError(ex);
      errEl.hidden = false;
    } finally {
      btn.disabled = false;
    }
  }

  /* 원클릭 완료 — 목록에서 바로 끝낸다(메모는 수정에서).
     2026-12-13 합의안: 실수로 눌렀을 때를 위해 6초 동안 `되돌리기` 토스트를 띄운다 — 누르면 원래 상태로 되돌린다. */
  async function fastCompleteIssue(id) {
    const i = issueById(id);
    if (!i) return;
    const anchor = capturePosition(id);
    if (selectedIssue===String(id)) selectedIssue = wideIssues.matches ? anchor.id || '' : '';
    const prev = {
      status: i.status || '대기',
      is_active: i.is_active !== false,
      completed_at: i.completed_at || null
    };
    try {
      const { error } = await db.from('issues').update({
        status: ISSUE_DONE,
        is_active: false,
        completed_at: new Date().toISOString()
      }).eq('id', id);
      if (error) throw error;
      state.issuesDirty = true; state.dashDirty = true; refreshTileCounts(true);
      await loadIssues(true, true);
      restorePosition(anchor);
      toastUndo(`완료: ${String(i.title || '').slice(0, 30)}`, async () => {
        const { error: undoErr } = await db.from('issues').update({
          status: prev.status,
          is_active: prev.is_active,
          completed_at: prev.completed_at
        }).eq('id', id);
        if (undoErr) throw undoErr;
        state.issuesDirty = true; state.dashDirty = true; refreshTileCounts(true);
        await loadIssues(true, true);
      }, 6000);
    } catch (err) {
      toast('완료 처리 실패: ' + lineDbError(err));
    }
  }

  function bindIssues() {
    const view = $('#view-issues');
    if (view) {
      const bar=$('.topbar');
      const measure=()=>view.style.setProperty('--bar',bar.offsetHeight+'px');
      new ResizeObserver(measure).observe(bar);
      measure();
      wideIssues.addEventListener('change',()=>{ if (!view.hidden) syncPane(); });
      view.addEventListener('click', async (e) => {
        const scope=e.target.closest('#iss-scope [data-scope],#fu-else [data-scope]');
        if(scope) {
          state.issuesScope=scope.dataset.scope;
          if(ISSUE_CATEGORIES.includes(state.issuesFilter)) state.issuesFilter='전체';
          if(state.issuesScope===ISSUE_MONTH_SCOPE) {
            selectIssueMonth(issueNavMonth());
            /* 월별은 달 전체를 보는 화면이라 검색과 필터를 풀고 연다 */
            state.issuesFilter='전체'; state.issuesMonth='전체'; state.issuesLate=false;
            state.issuesQ=$('#iss-q').value=''; $('#iss-month-pick').value='';
          }
          selectedIssue=''; savedSearch=null;
          $('#iss-options').setAttribute('aria-expanded','false');
          renderIssues();
          return;
        }
        const opt=e.target.closest('#iss-options');
        if(opt) {
          opt.setAttribute('aria-expanded',String(opt.getAttribute('aria-expanded')!=='true'));
          renderIssues();
          return;
        }
        const stat=e.target.closest('[data-fu]');
        if (stat || e.target.closest('#fu-clear')) {
          $('#iss-q').value='';
          if (!stat) { searchIssues(''); return; }
          savedSearch=null;
          if([ISSUE_DONE_SCOPE,ISSUE_MONTH_SCOPE].includes(state.issuesScope)) state.issuesScope='고객지원';
          $('#iss-options').setAttribute('aria-expanded','false');
          state.issuesQ='';
          selectedIssue='';
          state.issuesLate=stat.dataset.fu==='over';
          state.issuesFilter=stat.dataset.fu==='undated' && stat.getAttribute('aria-pressed')==='true'
            ? '전체' : ({today:'오늘',soon:'7일 이내',undated:'날짜 미지정'})[stat.dataset.fu] || '전체';
          state.issuesMonth='전체';
          $('#iss-month-pick').value='';
          renderIssues();
          return;
        }
        const memoSave=e.target.closest('[data-fu-memo-save]');
        if (memoSave) { await addIssueMemo(memoSave.dataset.fuMemoSave, memoSave); return; }
        const change=e.target.closest('[data-fu-date]');
        if (change) {
          const id=change.dataset.fuDate;
          openIssueForm(id, null, issueById(id).scheduled_at?'#iss-f-sched':'#iss-f-due');
          return;
        }
        if (e.target.closest('#btn-issue-new')) { openIssueForm(null,state.issuesScope==='매장업무'?null:'고객예약'); return; }
        const status=e.target.closest('[data-im-status]');
        if(status) {
          state.issuesMonthDone=status.dataset.imStatus==='done';
          selectedIssue='';
          renderIssues();
          if(!status.isConnected) $('#iss-monthhead [aria-pressed=true]').focus({preventScroll:true});
          return;
        }
        const mnav=e.target.closest('[data-iss-mnav]');
        const today=e.target.closest('#iss-mnav-today');
        const mgoto=e.target.closest('[data-iss-mgoto]');
        if(mnav||today||mgoto) {
          selectIssueMonth(mnav?monthShift(issueNavMonth(),Number(mnav.dataset.issMnav)):
            today?todayKstYmd().slice(0,7):mgoto.dataset.issMgoto);
          selectedIssue='';
          renderIssues();
          if(today) $('#iss-cal .is-on')?.focus({preventScroll:true});
          return;
        }
        const mon = e.target.closest('[data-iss-month]');
        if (mon) {
          if (state.issuesFilter==='날짜 미지정') state.issuesFilter='전체';
          state.issuesMonth = mon.dataset.issMonth;
          const pick = $('#iss-month-pick');
          if (pick) pick.value = /^\d{4}-\d{2}$/.test(state.issuesMonth) ? state.issuesMonth : '';
          $('#iss-options').setAttribute('aria-expanded','false');
          renderIssues();
          return;
        }
        const quick = e.target.closest('[data-iss-quick]');
        if (quick) { openIssueForm(null, quick.dataset.issQuick); return; }
        const f = e.target.closest('[data-iss-filter]');
        if (f) { state.issuesLate = false; state.issuesFilter = f.dataset.issFilter; $('#iss-options').setAttribute('aria-expanded','false'); renderIssues(); return; }
        /* 2026-12-18 — 카드(제목·본문)를 누르면 상세가 펼쳐지고 다시 누르면 접힌다.
           [수정]·[완료]는 펼친 상세 안에만 있으니 보려다 잘못 눌릴 일이 없다. */
        const ed = e.target.closest('[data-iss-edit]');
        if (ed) { openIssueForm(ed.dataset.issEdit); return; }
        const done = e.target.closest('[data-iss-done]');
        if (done) {
          done.disabled=true;
          try { await fastCompleteIssue(done.dataset.issDone); } finally { done.disabled=false; }
          return;
        }
        const more = e.target.closest('[data-iss-more]');
        const card = e.target.closest('[data-iss-card]');
        if (card && (more || !e.target.closest('.iss-detail'))) {
          selectIssue(card);
          return;
        }
      });
      view.addEventListener('input', (e) => {
        const m = e.target.closest('[data-fu-memo-text]');
        if (m) issueMemoDrafts[m.dataset.fuMemoText] = m.value;
      });
      const pick = $('#iss-month-pick');
      if (pick) pick.addEventListener('change', () => {
        if (pick.value) { if (state.issuesFilter==='날짜 미지정') state.issuesFilter='전체'; state.issuesMonth = pick.value; $('#iss-options').setAttribute('aria-expanded','false'); renderIssues(); }
      });
      const q = $('#iss-q');
      if (q) q.addEventListener('input', () => { searchIssues(q.value); });
    }

    /* 결산·자료실 — 서브 탭 · 완료 기록 필터/검색/수정 (2026-11-28) */
    const archView = $('#view-archive');
    if (archView) {
      archView.addEventListener('click', (e) => {
        const hf = e.target.closest('[data-arch-hist-filter]');
        if (hf) { state.archHistCat = hf.dataset.archHistFilter; renderIssueHistory(); return; }
        const ed = e.target.closest('[data-iss-edit]');
        if (ed) { openIssueForm(ed.dataset.issEdit); return; }
      });
    }

    const histSearch = $('#arch-hist-search');
    if (histSearch) {
      histSearch.addEventListener('input', () => {
        /* 2026-12-19 (뮤즈 #369): 자료실 세 탭이 검색어 하나를 같이 쓴다 — 탭을 옮겨도 검색이 이어진다 */
        state.archHistQ = histSearch.value;
        state.archQ = histSearch.value;
        if (state.arch) renderArchive(); else renderIssueHistory();
      });
    }

    const formModal = $('#issue-form-modal');
    if (formModal) {
      formModal.addEventListener('input', (e) => {
        if(e.target.closest('#iss-fast')) {
          if(e.target.id==='fast-amount') {
            const raw=e.target.value.replace(/,/g,'');
            if(/^\d{1,9}$/.test(raw)) e.target.value=Number(raw).toLocaleString('ko-KR');
          }
          showIssueFormError('');
          updateFastPreview();
          return;
        }
        if (e.target.id==='iss-f-task' && !state.issueFormId && !$('#issue-form').dataset.fixedCat) {
          const kind=taskKey(e.target.value);
          const customer=ISSUE_TASK_TYPES.some(t=>taskKey(t)===kind && t!=='기타') || POST_TASK.test(kind) || PRE_TASK.test(kind);
          const cat=customer?'고객예약':'기타';
          $('#issue-form').dataset.cat=cat;
          issueSegSet('#iss-f-cats',cat,'issCat');
        }
        if (e.target.matches('#iss-f-task,#iss-f-title')) syncIssueFormUi();
        if (e.target && (e.target.id === 'iss-f-next' || e.target.id === 'iss-f-result')) fitIssueMemo();
      });
      formModal.addEventListener('click', (e) => {
        if (e.target.closest('[data-iss-close]') || e.target === formModal) {
          closeModal('#issue-form-modal');
          state.issueFormId = null;
          if (booking?.fromAgenda()) history.back();
          return;
        }
        const template=e.target.closest('#iss-templates button[data-template]');
        if(template) {
          if(!$('#btn-issue-save').disabled) chooseTemplate(template.dataset.template,true);
          return;
        }
        const kind = e.target.closest('[data-iss-kind]');
        if (kind) {
          $('#iss-f-task').value = kind.dataset.issKind;
          $('#issue-form').dataset.fixedCat = $('#issue-form').dataset.cat = '고객예약';
          issueSegSet('#iss-f-cats','고객예약','issCat');
          syncIssueFormUi();
          if (kind.dataset.issKind==='비용지원') {
            const next = !$('#iss-f-title').value.trim() ? '#iss-f-title' : '#iss-f-amount';
            $(next).focus();
          }
          return;
        }
        const c = e.target.closest('[data-iss-cat]');
        if (c) {
          $('#issue-form').dataset.fixedCat = $('#issue-form').dataset.cat = c.dataset.issCat;
          issueSegSet('#iss-f-cats', c.dataset.issCat, 'issCat');
          syncIssueFormUi();
          return;
        }
        const status = e.target.closest('[data-iss-status]');
        if (status) {
          $('#issue-form').dataset.status = status.dataset.issStatus;
          issueSegSet('#iss-f-status', status.dataset.issStatus, 'issStatus');
          syncIssueFormUi();
          return;
        }
        const priority = e.target.closest('[data-iss-priority]');
        if (priority) {
          $('#issue-form').dataset.priority = priority.dataset.issPriority;
          issueSegSet('#iss-f-priority', priority.dataset.issPriority, 'issPriority');
          return;
        }
        const imp = e.target.closest('[data-iss-imp]');
        if (imp) {
          $('#issue-form').dataset.importance = imp.dataset.issImp;
          issueSegSet('#iss-f-imp', imp.dataset.issImp, 'issImp');
        }
      });
      const form = $('#issue-form');
      if (form) form.addEventListener('submit', submitIssueForm);
    }

    const compModal = $('#issue-complete-modal');
    if (compModal) {
      compModal.addEventListener('click', (e) => {
        if (e.target.closest('[data-iss-close]') || e.target === compModal) closeModal('#issue-complete-modal');
      });
      const cf = $('#issue-complete-form');
      if (cf) cf.addEventListener('submit', submitIssueComplete);
    }
  }

  /* ---------- 본문 ---------- */
  /* ---------- 종훈 님 원탭 버튼: 승인·완료·보류·📌 위로 (2026-11-30 #67 종훈 승인) ----------
     승인: "승인: 메모" 댓글(작성자 종훈) + 상태 진행 + 담당을 다음 담당(기본: 결정 요청 댓글을 쓴 AI → 없으면 글쓴이)으로.
     완료: "완료" 댓글 + 상태 완료 + 고정 해제. 보류: "보류" 댓글 + 상태 보류. 📌 위로: is_pinned 켜기·끄기.
     같은 글에 처리 중이면 다시 눌러도 무시(중복 댓글 방지). 처리 뒤 7초 동안 되돌리기. */
  const decideBusy = new Set();
  function meName() {
    if (AUTHORS.includes('종훈')) return '종훈';
    if (AUTHORS.includes('점주')) return '점주';
    return AUTHORS[AUTHORS.length - 1];
  }
  function nextOwnerOf(p, comments) {
    const me = meName();
    const fc = commentFlagIn(comments);
    if (fc && fc.author && fc.author !== me && AUTHORS.includes(fc.author)) return fc.author;
    if (p.author && p.author !== me && AUTHORS.includes(canonicalAuthor(p.author))) return canonicalAuthor(p.author);
    return AUTHORS.includes('Claude') ? 'Claude' : AUTHORS[0];
  }
  function decideBarHtml(p, comments, compact) {
    const mineNow = isMinePost(p, comments);
    const pin = `<button type="button" class="dk dk-pin${p.is_pinned ? ' on' : ''}" data-act="pin" data-pid="${p.id}">${p.is_pinned ? '📌 고정 풀기' : '📌 위로'}</button>`;
    if (!mineNow) return compact ? '' : `<div class="decide-row">${pin}</div>`;
    const fc = commentFlagIn(comments);
    const owner = nextOwnerOf(p, comments);
    const opts = AUTHORS.filter((a) => a !== meName()).map((a) => `<option value="${esc(a)}"${a === owner ? ' selected' : ''}>${esc(a)}</option>`).join('');
    return `<div class="decide-row${compact ? ' compact' : ''}" data-pid="${p.id}">
        <button type="button" class="dk dk-ok" data-act="approve-open" data-pid="${p.id}">승인</button>
        <button type="button" class="dk dk-done" data-act="done" data-pid="${p.id}">완료</button>
        <button type="button" class="dk dk-hold" data-act="hold" data-pid="${p.id}">보류</button>
        ${compact ? '' : pin}
        <div class="decide-form" data-form="${p.id}" hidden>
          ${fc ? `<div class="decide-target">대상: 댓글 #${fc.id} · ${esc(fc.author || '')}의 결정 요청</div>` : ''}
          <input type="text" class="decide-memo" data-memo="${p.id}" maxlength="300" placeholder="메모 (선택) 예: 87%로 진행">
          <label class="decide-owner">다음 담당 <select data-owner="${p.id}">${opts}</select></label>
          <div class="decide-form-btns">
            <button type="button" class="dk dk-ok" data-act="approve" data-pid="${p.id}" data-flag="${fc ? fc.id : ''}">승인 저장</button>
            <button type="button" class="dk" data-act="approve-cancel" data-pid="${p.id}">취소</button>
          </div>
        </div>
      </div>`;
  }
  function toastUndo(msg, undoFn, ms) {
    const el = $('#toast');
    el.innerHTML = `<span>${esc(msg)}</span> <button type="button" class="toast-undo">되돌리기</button>`;
    el.hidden = false;
    clearTimeout(toastTimer);
    const btn = el.querySelector('.toast-undo');
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      clearTimeout(toastTimer);
      try { await undoFn(); el.textContent = '되돌렸습니다.'; } catch (err) { el.textContent = '되돌리지 못했습니다: ' + (err.message || ''); }
      toastTimer = setTimeout(() => { el.hidden = true; }, 2200);
    }, { once: true });
    const hold = Number(ms) > 0 ? Number(ms) : 7000;
    toastTimer = setTimeout(() => { el.hidden = true; }, hold);
  }
  function findPostForDecide(pid) {
    if (state.post && state.post.id === pid) return { post: state.post, comments: state.comments || [] };
    const p = ((state.dash && state.dash.posts) || []).find((x) => x.id === pid);
    return p ? { post: p, comments: postCommentsMap().get(pid) || [] } : null;
  }
  async function refreshAfterDecide() {
    refreshTileCounts(true);
    state.dirty = true; state.dashDirty = true; tileStamp = 0; state.archDirty = true;
    if (state.view === 'detail' && state.postId) await loadDetail(state.postId);
    else if (state.view === 'dashboard') await loadDashboard(true);
  }
  async function runDecide(kind, pid, root) {
    const f = findPostForDecide(pid);
    if (!f || decideBusy.has(pid)) return;
    const p = f.post;
    const me = meName();
    const prev = { status: p.status ?? null, owner: p.owner ?? null, is_pinned: !!p.is_pinned };
    let patch = null, text = null, label = '';
    if (kind === 'approve') {
      const memo = (root.querySelector(`[data-memo="${pid}"]`) || {}).value || '';
      const owner = (root.querySelector(`[data-owner="${pid}"]`) || {}).value || nextOwnerOf(p, f.comments);
      const flagId = (root.querySelector(`[data-act="approve"][data-pid="${pid}"]`) || {}).dataset?.flag || '';
      patch = { status: '진행', owner };
      text = `승인${memo.trim() ? ': ' + memo.trim() : ''}\n→ 담당 ${owner}${flagId ? ` (댓글 #${flagId} 요청)` : ''}`;
      label = `승인 → ${owner}`;
    } else if (kind === 'done') {
      patch = { status: '완료', is_pinned: false }; text = '완료'; label = '완료 처리';
    } else if (kind === 'hold') {
      patch = { status: '보류' }; text = '보류'; label = '보류 처리';
    } else if (kind === 'pin') {
      patch = { is_pinned: !p.is_pinned }; label = p.is_pinned ? '고정 풀기' : '맨 위로 고정';
    } else return;
    decideBusy.add(pid);
    root.querySelectorAll(`[data-pid="${pid}"].dk`).forEach((b) => { b.disabled = true; });
    let cid = null;
    try {
      if (text) {
        const { data, error } = await db.from('ai_board_comments').insert({ post_id: pid, author: me, content: text }).select('id').single();
        if (error) throw error;
        cid = data && data.id;
      }
      const { error: e2 } = await db.from('ai_board_posts').update(patch).eq('id', pid);
      if (e2) throw e2;
      await refreshAfterDecide();
      toastUndo(label + ' 했습니다.', async () => {
        if (cid) await db.from('ai_board_comments').delete().eq('id', cid);
        await db.from('ai_board_posts').update(prev).eq('id', pid);
        await refreshAfterDecide();
      });
    } catch (err) {
      if (isAuthError(err)) return forceLogin();
      toast('처리하지 못했습니다: ' + (err.message || ''));
      root.querySelectorAll(`[data-pid="${pid}"].dk`).forEach((b) => { b.disabled = false; });
    } finally {
      decideBusy.delete(pid);
    }
  }
  function onDecideClick(e) {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    e.preventDefault(); e.stopPropagation();
    const pid = Number(btn.dataset.pid);
    const act = btn.dataset.act;
    const root = e.currentTarget;
    const form = root.querySelector(`[data-form="${pid}"]`);
    if (act === 'approve-open') { if (form) { form.hidden = !form.hidden; if (!form.hidden) { const m = form.querySelector('.decide-memo'); if (m) m.focus(); } } return; }
    if (act === 'approve-cancel') { if (form) form.hidden = true; return; }
    if (act === 'done' && !confirm('완료로 처리할까요?')) return;
    runDecide(act, pid, root);
  }

  /* 2026-12-27 디버깅: 다른 글을 여는 동안·없는 글·불러오기 실패 화면에 직전 글의 상태·수정일·승인/완료/고정 버튼이 남아,
     누르면 직전 글에 저장되던 것을 막는다 — 직전 글 자료를 비우고 버튼을 감춘다 */
  function clearDetailState() {
    state.post = null;
    state.comments = [];
    $('#detail-pin').hidden = true;
    $('#detail-flags').innerHTML = '';
    $('#detail-flags').hidden = true;
    $('#detail-edited').textContent = '';
    $('#detail-edited').hidden = true;
    $('#detail-edited-dot').hidden = true;
    const bar = $('#decide-bar');
    if (bar) { bar.innerHTML = ''; bar.hidden = true; }
  }

  async function loadDetail(id, editMode) {
    const sameOpen = state.view === 'detail' && state.postId === id;   /* 승인·완료 뒤 다시 읽기면 `새` 기준을 유지 */
    showView('detail');
    if (!sameOpen) { state.cmtView = null; clearDetailState(); }
    state.postId = id;
    state.editing = !!editMode;
    $('#detail-title').textContent = '불러오는 중…';
    $('#detail-content').innerHTML = '';
    $('#detail-cat').innerHTML = '';
    $('#detail-author').innerHTML = '';
    $('#detail-date').textContent = '';
    $('#comment-list').innerHTML = '';
    $('#comment-count').textContent = '0';
    $('#btn-edit').hidden = true;
    $('#btn-delete').hidden = true;
    /* 2026-12-27 뮤즈 #566 911, 종훈 '셋 다 고쳐 줘': 없는 글·불러오기 실패 화면엔 댓글칸을 숨긴다(아래 실패 갈래). 새로 열 때는 다시 보인다. */
    const cmtBox = $('#detail-comments');
    if (cmtBox) cmtBox.hidden = false;
    /* 2026-12-27 뮤즈 19:21, 종훈 '셋 다 해 줘': 없는 글 화면엔 혼자 남는 메타 점·링크/내용 복사 버튼도 숨긴다(.is-missing). 새로 열 때 다시 보인다. */
    const postEl = document.querySelector('#screen-detail article.post') || document.querySelector('article.post');
    if (postEl) postEl.classList.remove('is-missing');

    /* 2026-12-26 속도·디버깅 4번: 글과 댓글을 차례로 받지 않고 동시에 받는다 (왕복 1번 줄임) */
    const cmtP = fetchComments(id);
    const { data, error } = await db.from('ai_board_posts').select('*').eq('id', id).maybeSingle();
    if (state.postId !== id) return; /* 다른 글로 넘어간 뒤 늦게 온 응답은 버린다 (2026-11-28) */
    if (error) {
      if (isAuthError(error)) return forceLogin();
      if (isSetupError(error)) {
        $('#setup-error-detail').textContent = errText(error);
        showScreen('#screen-setup');
        return;
      }
      clearDetailState();
      if (cmtBox) cmtBox.hidden = true;
      if (postEl) postEl.classList.add('is-missing');
      $('#detail-title').textContent = '글을 불러오지 못했습니다';
      $('#detail-content').innerHTML = `<p class="muted">${esc(error.message || '')}</p>`;
      return;
    }
    if (!data) {
      clearDetailState();
      if (cmtBox) cmtBox.hidden = true;
      if (postEl) postEl.classList.add('is-missing');
      $('#detail-title').textContent = '없는 글이거나 볼 권한이 없습니다';
      $('#detail-content').innerHTML = '<p class="muted">삭제됐거나 주소가 잘못됐을 수 있습니다.</p>';
      return;
    }

    state.post = data;
    const mine = !!(state.session && data.user_id === state.session.user.id);
    /* 2026-12-07: 본문에서도 제목 앞 말머리표는 감춘다 — 위 말머리 칩과 겹치지 않게 */
    $('#detail-title').textContent = splitTitle(data.title);
    $('#detail-cat').innerHTML = catChip(data.category);
    $('#detail-pin').hidden = !data.is_pinned;
    $('#detail-author').innerHTML = badge(data.author);
    $('#detail-date').textContent = fmtFull(data.created_at);
    const flagsHtml = flagChips(data);
    $('#detail-flags').innerHTML = flagsHtml;
    $('#detail-flags').hidden = !flagsHtml;
    const edited = data.updated_at && new Date(data.updated_at) - new Date(data.created_at) > 60000;
    $('#detail-edited').hidden = !edited;
    $('#detail-edited-dot').hidden = !edited;
    if (edited) $('#detail-edited').textContent = '수정 ' + fmtFull(data.updated_at);
    /* 2026-12-01 2번: 긴 글은 요약 + 상세 접기. 단 펼치기는 `개발` 말머리에만 — 다른 말머리는 길어도 전체를 그대로 보여 준다.
       (짧은 글·규칙 글·종훈 님 글도 그대로 펼침) */
    const bodyPlan = isLongPost(data, data.content) ? splitPostBody(data.content) : null;
    if (bodyPlan) {
      $('#detail-content').innerHTML = `<div class="post-sum">${renderBody(bodyPlan.head)}</div>
        <div class="post-rest" id="detail-rest" hidden>${renderBody(bodyPlan.tail)}</div>
        <button type="button" class="post-more" id="btn-detail-more" aria-expanded="false" aria-controls="detail-rest">
          <span class="post-more-k">상세 내용 펼치기</span>
          <span class="post-more-n">나머지 ${bodyPlan.restLines}줄</span>
          <span class="post-more-caret" aria-hidden="true">▾</span>
        </button>`;
    } else {
      $('#detail-content').innerHTML = renderBody(data.content);
      if (canonicalCategory(data.category) === 'SNS') foldMonthLists($('#detail-content'));
    }
    $('#btn-edit').hidden = !mine;
    $('#btn-delete').hidden = !mine;
    $('#comment-content').value = '';
    const savedAuthor = preferredAuthor();
    $('#comment-author').value = AUTHORS.includes(savedAuthor) ? savedAuthor : AUTHORS[0];

    await loadComments(id, cmtP);
    if (state.postId !== id) return;
    const bar = $('#decide-bar');
    if (bar) { bar.innerHTML = decideBarHtml(data, state.comments || [], false); bar.hidden = !bar.innerHTML; }
    if (editMode) openWriteForm(data);
  }

  /* 2026-12-27 뮤즈 #564 ③, 종훈 '셋 다 해 줘': 블로그 발행 글 전체 목록(고정 글)은 `- MM.DD [제목](주소)` 줄이 수백 개라
     달마다 접는다. 같은 달 줄끼리 묶어 <details>로 감싼다(해는 글의 `### 2026년` 소제목이 그대로 보여 준다). 가장 최근 달만 펼쳐 둔다.
     날짜 줄이 20개 미만이면(이번 달 목록 같은 짧은 글) 건드리지 않는다. 글 내용(DB)은 그대로. */
  const FOLD_LINE_RE = /^(\d{2})\.(\d{2})\s/;
  function foldMonthLists(box) {
    if (!box) return;
    const lists = [...box.querySelectorAll(':scope > ul')].filter((ul) => {
      const li = [...ul.children];
      return li.length && li.filter((x) => FOLD_LINE_RE.test(x.textContent.trim())).length >= li.length * 0.8;
    });
    const total = lists.reduce((n, ul) => n + ul.children.length, 0);
    if (total < 20) return;
    /* 한 달치뿐인 목록(이번 달 목록 #462 같은 것)은 접을 게 없어서 그대로 둔다 */
    const months = new Set();
    lists.forEach((ul, i) => [...ul.children].forEach((li) => { const m = FOLD_LINE_RE.exec(li.textContent.trim()); if (m) months.add(i + '-' + m[1]); }));
    if (months.size < 2) return;
    let first = true;
    lists.forEach((ul) => {
      const groups = [];
      [...ul.children].forEach((li) => {
        const m = FOLD_LINE_RE.exec(li.textContent.trim());
        const key = m ? m[1] : '';
        const g = groups[groups.length - 1];
        if (g && g.key === key) g.items.push(li); else groups.push({ key, items: [li] });
      });
      const frag = document.createDocumentFragment();
      groups.forEach((g) => {
        const d = document.createElement('details');
        d.className = 'month-fold';
        if (first) { d.open = true; first = false; }
        const label = g.key ? `${Number(g.key)}월` : '기타';   /* 해는 위 `### 2026년` 소제목이 이미 보여 준다 */
        d.innerHTML = `<summary><span class="mf-k">${esc(label)}</span><span class="mf-n">${g.items.length}개</span></summary>`;
        const inner = document.createElement('ul');
        g.items.forEach((li) => inner.appendChild(li));
        d.appendChild(inner);
        frag.appendChild(d);
      });
      ul.replaceWith(frag);
    });
    const folds = [...box.querySelectorAll('details.month-fold')];
    if (folds.length < 2) return;
    const bar = document.createElement('div');
    bar.className = 'month-fold-bar';
    bar.innerHTML = `<span>달마다 접어 뒀어 · ${folds.length}달</span><button type="button" class="mf-all">모두 펼치기</button>`;
    const btn = bar.querySelector('.mf-all');
    btn.onclick = () => {
      const open = btn.textContent === '모두 펼치기';
      folds.forEach((d) => { d.open = open; });
      btn.textContent = open ? '모두 접기' : '모두 펼치기';
    };
    const prev = folds[0].previousElementSibling;
    const anchor = prev && /^H[23]$/.test(prev.tagName) ? prev : folds[0];   /* `### 2026년` 소제목 위에 */
    anchor.parentNode.insertBefore(bar, anchor);
  }

  function fetchComments(postId) {
    return Promise.resolve(db.from('ai_board_comments')
      .select('*').eq('post_id', postId).order('created_at', { ascending: true }))
      .catch((e) => ({ data: null, error: e }));
  }
  async function loadComments(postId, pre) {
    const { data, error } = await (pre || fetchComments(postId));
    if (state.postId !== postId) return; /* 늦게 온 다른 글 댓글은 버린다 (2026-11-28) */
    if (error) {
      if (isAuthError(error)) return forceLogin();
      $('#comment-list').innerHTML = `<li class="comment-item muted">댓글을 불러오지 못했습니다.</li>`;
      return;
    }
    const list = data || [];
    state.comments = list;
    /* 2026-12-12 개선 7: 지난번에 이 글을 연 뒤 달린 댓글에 `새` 표시. 읽음 기록을 덮기 전에 기준 시각을 잡아 두고,
       같은 글을 보는 동안(댓글 쓰기·수정·삭제로 다시 읽어도)은 그 기준을 그대로 쓴다. */
    if (!state.cmtView || state.cmtView.postId !== postId) {
      const rs = getReadStore();
      const e = rs.posts[String(postId)];
      const since = e ? Number(e.r || 0) : Math.max(rs.base, Date.now() - NEW_WINDOW_MS);
      state.cmtView = { postId, since, showAll: false, own: new Set() };
    }
    const cv = state.cmtView;
    const isNew = (c) => msOf(c.created_at) > cv.since && !cv.own.has(Number(c.id));
    const newCount = list.filter(isNew).length;
    /* 글을 열면 그 글은 읽은 것으로 — N 배지·새 댓글 배지가 바로 사라진다 (2026-12-03) */
    markPostRead(postId, list.length);
    $('#comment-count').textContent = list.length;
    /* 2026-11-30 종훈 요청(#67 댓글 188): 최신 댓글이 맨 위. state.comments는 시간순 그대로(내용 복사용)
       2026-12-12 개선 7: 댓글이 많으면 최신 10개(새 댓글이 더 많으면 새 댓글 전부)만 펼치고 나머지는 `더 보기`로 접는다. */
    const COMMENT_FOLD_AT = 10;
    const ordered = list.slice().reverse();
    const showN = cv.showAll ? ordered.length : Math.max(COMMENT_FOLD_AT, newCount);
    const hiddenN = Math.max(0, ordered.length - showN);
    const head = newCount ? `<li class="comment-newline">지난번에 본 뒤 <b>새 댓글 ${newCount}개</b></li>` : '';
    const more = hiddenN ? `<li class="comment-more-wrap"><button type="button" class="comment-more" data-cmt-more>이전 댓글 ${hiddenN}개 더 보기</button></li>` : '';
    $('#comment-list').innerHTML = head + ordered.slice(0, showN).map((c) => {
      const mine = !!(state.session && c.user_id === state.session.user.id);
      const fresh = isNew(c);
      return `<li class="comment-item${fresh ? ' is-new' : ''}" data-id="${c.id}">
        <div class="comment-head">
          ${badge(c.author)}
          ${fresh ? '<span class="cmt-new">새</span>' : ''}
          <span class="comment-time">${fmtFull(c.created_at)}</span>
          ${mine ? `<span class="comment-acts">
            <button type="button" class="comment-act" data-edit="${c.id}">수정</button>
            <button type="button" class="comment-act comment-del" data-del="${c.id}">삭제</button>
          </span>` : ''}
        </div>
        <div class="comment-body" data-body="${c.id}">${renderBody(c.content)}</div>
        ${mine ? `<div class="comment-edit" data-edit-box="${c.id}" hidden>
          <textarea class="comment-edit-input" data-edit-input="${c.id}" rows="3" maxlength="4000"></textarea>
          <div class="comment-edit-actions">
            <button type="button" class="btn btn-ghost btn-sm" data-edit-cancel="${c.id}">취소</button>
            <button type="button" class="btn btn-primary btn-sm" data-edit-save="${c.id}">저장</button>
          </div>
        </div>` : ''}
      </li>`;
    }).join('') + more;
  }

  function openCommentEdit(id) {
    const box = $(`[data-edit-box="${id}"]`);
    const body = $(`[data-body="${id}"]`);
    const input = $(`[data-edit-input="${id}"]`);
    const c = (state.comments || []).find((x) => Number(x.id) === Number(id));
    if (!box || !input || !c) return;
    input.value = c.content || '';
    box.hidden = false;
    if (body) body.hidden = true;
    input.focus();
  }

  function closeCommentEdit(id) {
    const box = $(`[data-edit-box="${id}"]`);
    const body = $(`[data-body="${id}"]`);
    if (box) box.hidden = true;
    if (body) body.hidden = false;
  }

  async function saveCommentEdit(id, btn) {
    const input = $(`[data-edit-input="${id}"]`);
    const c = (state.comments || []).find((x) => Number(x.id) === Number(id));
    if (!input) return;
    const content = input.value.trim();
    if (!content) { input.focus(); return; }
    if (c && content === String(c.content || '').trim()) { closeCommentEdit(id); return; }
    if (btn) { btn.disabled = true; btn.textContent = '저장 중…'; }
    const { error } = await db.from('ai_board_comments').update({ content }).eq('id', Number(id));
    if (btn) { btn.disabled = false; btn.textContent = '저장'; }
    if (error) {
      if (isAuthError(error)) return forceLogin();
      toast('댓글을 수정하지 못했습니다: ' + (error.message || ''));
      return;
    }
    await loadComments(state.postId);
    state.dashDirty = true; tileStamp = 0;
    state.archDirty = true;
    toast('댓글을 수정했습니다.');
  }

  /* ---------- 글쓰기/수정 ---------- */
  /* 제목 태그 빠른 선택 — 누르면 제목 맨 앞에 넣거나 같은 태그면 벗긴다(오타·중복 방지) */
  function applyTitleTag(tag) {
    const inp = $('#write-post-title');
    const cur = titleTag(inp.value);
    const rest = stripTag(inp.value);
    if (cur === tag) inp.value = rest;
    else inp.value = tag + (rest ? ' ' + rest : ' ');
    refreshTagChips();
    inp.focus();
    try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) { /* ignore */ }
    $('#write-error').hidden = true;
  }

  function refreshTagChips() {
    const cur = titleTag($('#write-post-title').value);
    $$('#write-tags .tag-chip').forEach((b) => {
      const on = b.dataset.tag === cur;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }

  /* ---------- 2026-12-07 글쓰기·수정 소제목 ----------
     말머리를 고르면 그 말머리에 설정된 소제목 칩이 나온다. 칩을 누르거나 직접 적을 수 있고,
     저장하면 제목이 `[말머리] [소제목] 제목` 꼴이 된다 — board-api 스키마는 그대로다. */
  function writeSubValue() {
    const el = $('#write-sub-custom');
    return el ? String(el.value || '').replace(/[\[\]\n\r]/g, '').trim().slice(0, 12) : '';
  }
  function refreshWriteSubChips() {
    const cur = writeSubValue();
    $$('#write-subs .tag-chip').forEach((b) => {
      const on = (b.dataset.wsub || '') === cur;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }
  function setWriteSub(v) {
    const el = $('#write-sub-custom');
    if (el) el.value = v || '';
    refreshWriteSubChips();
  }
  function renderWriteSubs() {
    const row = $('#write-sub-row');
    const box = $('#write-subs');
    if (!row || !box) return;
    const defs = subTabDefs($('#write-category').value);
    row.hidden = !defs;
    if (!defs) { box.innerHTML = ''; return; }
    const btns = ['없음'].concat(defs.map((d) => d.label), [SUB_ETC]);
    box.innerHTML = btns.map((b) => {
      const v = b === '없음' ? '' : b;
      return `<button type="button" class="tag-chip" data-wsub="${esc(v)}" aria-pressed="false">${esc(b)}</button>`;
    }).join('');
    refreshWriteSubChips();
  }
  /* 제목 앞 꺾쇠표 중 이 말머리의 소제목표 — 수정할 때 지금 소제목을 채워 둔다 */
  function explicitSubTag(title, cat) {
    const defs = subTabDefs(cat);
    if (!defs) return '';
    const labels = defs.map((d) => d.label).concat([SUB_ETC]);
    const tags = splitLeadTags(title).tags;
    return tags.find((t) => labels.includes(t)) || '';
  }

  function openWriteForm(post, params) {
    const isEdit = !!post;
    showView('write');
    $('#write-title').textContent = isEdit ? '글 수정' : '글쓰기';
    $('#btn-write-submit').textContent = isEdit ? '수정 저장' : '저장';
    $('#write-error').hidden = true;
    $('#write-category').value = isEdit ? canonicalCategory(post.category) : (state.category !== ALL ? state.category : CATEGORIES[0]);
    if (isEdit) { ensureAuthorOption(post.author); ensureAuthorOption(post.owner); }
    const savedAuthor = preferredAuthor();
    $('#write-author').value = isEdit
      ? post.author
      : (AUTHORS.includes(savedAuthor) ? savedAuthor : AUTHORS[0]);
    $('#write-post-title').value = isEdit ? post.title : '';
    $('#write-content').value = isEdit ? post.content : '';
    $('#write-pinned').checked = isEdit ? !!post.is_pinned : false;
    $('#write-status').value = isEdit && post.status ? post.status : '';
    $('#write-priority').value = isEdit && post.priority ? String(post.priority) : '';
    $('#write-owner').value = isEdit && post.owner ? post.owner : '';
    $('#write-due').value = isEdit && post.due_date ? String(post.due_date).slice(0, 10) : '';

    // 딥링크 파라미터 (#/write?author=Vooy&category=업무&title=...&pin=1)
    if (!isEdit && params) {
      const a = canonicalAuthor(params.get('author'));
      if (a && AUTHORS.includes(a)) {
        $('#write-author').value = a;
        if (!DEMO) localStorage.setItem('yes_ai_board_author', a);
      }
      const c = canonicalCategory(params.get('category'));
      if (c && CATEGORIES.includes(c)) $('#write-category').value = c;
      const t = params.get('title');
      if (t) $('#write-post-title').value = t.slice(0, 200);
      if (params.get('pin') === '1') $('#write-pinned').checked = true;
      const st = params.get('status');
      if (st && STATUSES.includes(st)) $('#write-status').value = st;
      const pr = params.get('priority');
      if (pr && ['1', '2', '3'].includes(pr)) $('#write-priority').value = pr;
      const ow = params.get('owner');
      if (ow && isKnownAuthor(ow)) $('#write-owner').value = ow;
      const du = params.get('due');
      if (du && /^\d{4}-\d{2}-\d{2}$/.test(du)) $('#write-due').value = du;
    }

    state.editing = isEdit;
    if (isEdit && post.id) state.postId = post.id;
    refreshTagChips();
    /* 소제목 칩 — 말머리에 설정이 있으면 보이고, 수정할 때는 제목에 붙어 있던 소제목을 채운다 */
    setWriteSub(explicitSubTag($('#write-post-title').value, $('#write-category').value));
    renderWriteSubs();
    /* 2026-11-29: 화면에 들어오자마자 키보드가 올라오지 않게 자동 포커스는 걸지 않는다 */
  }

  async function submitWrite(e) {
    e.preventDefault();
    const btn = $('#btn-write-submit');
    const category = $('#write-category').value;
    const author = $('#write-author').value;
    /* 제목은 앞뒤 공백만 다듬고 그대로 — 소제목표는 아래에서 withSubTag로 정리한다 */
    const rawTitle = $('#write-post-title').value.trim();
    const title = withSubTag(rawTitle, category, writeSubValue());
    const content = $('#write-content').value;
    const isPinned = $('#write-pinned').checked;

    if (!rawTitle) return showWriteError('제목을 적어 주세요.');
    if (!category) return showWriteError('말머리를 골라 주세요.');

    if (!DEMO) localStorage.setItem('yes_ai_board_author', author);
    btn.disabled = true;
    const label = btn.textContent;
    btn.textContent = '저장 중…';

    const status = $('#write-status').value;
    const priority = $('#write-priority').value;
    const owner = $('#write-owner').value;
    const dueDate = $('#write-due').value;
    const payload = {
      category: dbCategory(category), author, title, content, is_pinned: isPinned,
      status: STATUSES.includes(status) ? status : null,
      priority: ['1', '2', '3'].includes(priority) ? Number(priority) : null,
      owner: owner && isKnownAuthor(owner) ? owner : null,
      due_date: /^\d{4}-\d{2}-\d{2}$/.test(dueDate) ? dueDate : null
    };
    let res;
    if (state.editing && state.postId) {
      res = await db.from('ai_board_posts')
        .update({ ...payload, updated_at: new Date().toISOString() })
        .eq('id', state.postId).select('id').single();
    } else {
      res = await db.from('ai_board_posts').insert(payload).select('id').single();
    }

    btn.disabled = false;
    btn.textContent = label;

    if (res.error) {
      if (isAuthError(res.error)) return forceLogin();
      if (isSetupError(res.error)) {
        $('#setup-error-detail').textContent = errText(res.error);
        showScreen('#screen-setup');
        return;
      }
      if ((res.error.code || '') === '42501') {
        return showWriteError('저장 권한이 없습니다. 허용된 계정인지 확인해 주세요.');
      }
      return showWriteError('저장하지 못했습니다: ' + (res.error.message || ''));
    }

    const row = Array.isArray(res.data) ? res.data[0] : res.data;
    const id = (row && row.id) || state.postId;
    state.dirty = true;
    state.loaded = false;
    state.dashDirty = true; tileStamp = 0;
    state.archDirty = true;
    toast(state.editing ? '수정했습니다.' : '저장했습니다.');
    if (!id) { location.hash = '#/list'; return; }
    const target = `#/p/${id}`;
    if (location.hash === target) await loadDetail(id, false);
    else location.hash = target;
  }

  function showWriteError(msg) {
    const el = $('#write-error');
    el.textContent = msg;
    el.hidden = false;
  }

  /* ---------- 라우팅 ----------
     #/list · #/p/{id} · #/p/{id}/edit · #/write · #/archive(결산·자료실)
     · #/c/{말머리}                        → 해당 말머리 목록 (예: #/c/업무, #/c/개발)
     · #/write?author=Vooy&category=업무  → 작성자·말머리·제목·고정을 미리 체운 글쓰기 폼  */
  function parseHash() {
    const raw = String(location.hash || '').replace(/^#/, '');
    const qi = raw.indexOf('?');
    const pathPart = qi < 0 ? raw : raw.slice(0, qi);
    const params = new URLSearchParams(qi < 0 ? '' : raw.slice(qi + 1));
    // 브라우저·붙여넣기 경로에 따라 한 번 더 인코딩될 수 있어 두 번까지 풀어 본다.
    let path = pathPart;
    for (let k = 0; k < 2; k++) {
      try {
        const next = decodeURIComponent(path);
        if (next === path) break;
        path = next;
      } catch (e) { break; }
    }
    return { path: path, params: params };
  }

  /* 상단 통합검색 — 어느 화면에서든 제목·내용으로 전체 글 검색 (#/list?q=) */
  function runSearch(raw) {
    const term = sanitizeTerm(raw);
    const target = term ? `#/list?q=${encodeURIComponent(term)}` : '#/list';
    state.category = ALL;
    state.subcat = '전체';
    state.subcatCounts = null;
    state.q = term;
    state.page = 1;
    state.listFilter = 'all';
    buildTabs();
    if (location.hash === target) {
      showView('list');
      loadPosts();
      return;
    }
    state.dirty = true; /* 목록 화면에서 검색해도 route가 '같은 화면'으로 보고 건너뛰지 않게 (2026-11-28) */
    location.hash = target;
  }

  /* 2026-12-25 뮤즈 #520: 목록에서 글을 열었다가 돌아오면 그 글이 있던 자리로 (홈 forumReturn과 같은 방식) */
  let listReturn = null;
  function restoreListScroll(pos) {
    if (!pos || state.view !== 'list') return;
    const anchor = pos.id && document.querySelector('#post-rows [data-list-id="' + pos.id + '"]');
    window.scrollTo({ top: anchor ? scrollY + anchor.getBoundingClientRect().top - pos.y : pos.scroll, behavior: 'instant' });
  }
  /* 2026-12-30 뮤즈 #670-3: 자료실도 목록과 같은 방식 — 연 글 자리 기억 → 돌아오면 그 자리로 */
  let archReturn = null;
  function restoreArchScroll(pos) {
    if (!pos || state.view !== 'archive') return;
    const anchor = pos.id && document.querySelector('#view-archive a.arch-link[href="#/p/' + pos.id + '"]');
    window.scrollTo({ top: anchor ? scrollY + anchor.getBoundingClientRect().top - pos.y : pos.scroll, behavior: 'instant' });
  }
  function takeArchReturn(here) {
    const pos = archReturn;
    archReturn = null;
    return pos && pos.hash === here ? pos : null;
  }
  function takeListReturn(here) {
    const pos = listReturn;
    listReturn = null;
    return pos && pos.hash === here ? pos : null;
  }

  function setCategory(cat, sub, page) {
    const c2 = canonicalCategory(cat);
    const nextCat = CATEGORIES.includes(c2) ? c2 : ALL;
    if (nextCat !== state.category) state.subcatCounts = null;   /* 말머리가 바뀔 때만 탭 글 수를 다시 센다 */
    if (nextCat!=='고객예약'||state.category!==nextCat) classic=false;
    state.category = nextCat;
    /* 말머리를 바꾸면 소제목은 `전체`로 — 주소에 ?sub=가 있으면 그것으로 */
    const labels = subTabLabels(state.category) || ['전체'];
    state.subcat = labels.includes(sub) ? sub : '전체';
    state.page = Math.max(1, Number(page) || 1);
    state.q = '';
    state.listFilter = 'all';
    buildTabs();
    if (state.view !== 'list') showView('list');
    syncTopSearch();
    return loadPosts();
  }

  async function route() {
    if (!state.member) return;
    const { path, params } = parseHash();
    /* 글을 열기 전 화면을 기억한다 — 글의 `목록` 버튼이 홈 탭이든 전체 글이든 그 자리로 돌아간다 */
    const here = location.hash || '#/';
    booking?.navigate(here);
    if (state.view==='issues' && path!=='/issues' && !$('#issue-form-modal').hidden) {
      closeModal('#issue-form-modal');
      state.issueFormId=null;
    }
    const isDetail = /^\/p\/\d+/.test(path);
    const prevHash = state.prevHash || '#/';
    if (!isDetail) state.prevHash = here;

    const pm = path.match(/^\/p\/(\d+)(\/edit)?$/);
    if (pm) {
      const id = Number(pm[1]);
      if (state.view === 'detail' && state.postId === id && !pm[2] && state.post) return;
      if (!pm[2]) state.detailFrom = /^#\/p\//.test(prevHash) ? '#/list' : prevHash;
      await loadDetail(id, !!pm[2]);
      if(params.get('comments')==='1' && state.view==='detail' && state.postId===id && state.post?.id===id)
        $('#view-detail .comments').scrollIntoView({block:'start',behavior:'instant'});
      return;
    }

    if (path === '/write') {
      const hasParams = ['author', 'category', 'title', 'pin'].some((k) => params.has(k));
      /* 2026-12-27 디버깅: 글 수정 중에 글쓰기로 오면 새 글 폼으로 바꾼다 — 전에는 수정 폼이 남아 기존 글을 덮어쓸 수 있었다 */
      if (state.view !== 'write' || hasParams || state.editing) openWriteForm(null, params);
      return;
    }

    const cm = path.match(/^\/c\/(.+)$/);
    if (cm) {
      const rawCat = canonicalCategory(cm[1]);
      const cat = CATEGORIES.includes(rawCat) ? rawCat : ALL;
      const subLabels = subTabLabels(cat) || ['전체'];
      const subRaw = params.get('sub') || '전체';
      const sub = subLabels.includes(subRaw) ? subRaw : '전체';
      const already = state.view === 'list' && state.category === cat && state.subcat === sub && !state.q && state.page === 1;
      if (already && state.loaded && !state.dirty && cat!=='고객예약') return;
      const back = takeListReturn(here);
      const done = setCategory(cat, sub, back ? back.page : 1);
      if (back) { await done; restoreListScroll(back); }
      return;
    }

    /* #/archive = 결산·자료실 — 자료·결산 글 + 완료 기록(issues 완료) */
    if (path === '/archive' || path === '/archive/') {
      setArchTab(params.get('tab'));
      await loadArchive();
      /* 2026-12-30 뮤즈 #670-3: 글을 열었다가 '목록'으로 돌아오면 그 글이 있던 자리로 */
      const back = takeArchReturn(here);
      if (back) restoreArchScroll(back);
      return;
    }

    /* #/history = 러버블 완료 기록 주소 — 결산·자료실 › 완료 기록으로 연결 (2026-11-28) */
    if (path === '/history' || path === '/history/') {
      setArchTab('history');
      await loadArchive();
      return;
    }

    /* #/customers = 고객관리 (2026-12-30 실자료) — xeronote_* 표에서 제로노트 백업을 읽어 customers.js 가 보여 준다 */
    if (path === '/customers' || path === '/customers/') {
      loadCustomers(params.get('tab'));
      return;
    }

    /* #/lines = 회선 관리 — 러버블 yescom-game-hq /lines 의 lines·line_addons 를 그대로 쓴다 */
    if (path === '/lines' || path === '/lines/') {
      await loadLines();
      return;
    }

    /* #/issues = 후속관리 — 러버블 yescom-game-hq /missions·/history 의 issues 를 그대로 쓴다 */
    if (path === '/issues' || path === '/issues/') {
      /* 2026-12-24 #503: 방문 예약은 개통 전 = 고객예약. 옛 링크(?filter=visits)는 고객예약으로 보낸다 */
      if (params.get('filter') === 'visits') { location.replace('#/c/' + encodeURIComponent('고객예약')); return; }
      const fromTile = state.issuesFromTile; state.issuesFromTile = false;
      if (fromTile) resetIssuesHome();
      await loadIssues();
      /* 링크가 가리키는 건이 있는 메뉴를 연다. 첫 화면 숫자(오늘 건수)가 매장업무뿐이면 매장업무로. */
      const target = issueById(params.get('open'));
      let scope = state.issuesScope;
      if (target) scope = issueIsDone(target) && target.category==='고객예약' ? ISSUE_DONE_SCOPE : issueHomeScope(target);
      else if (fromTile) scope = issueTileScope();
      if (scope !== state.issuesScope) { state.issuesScope = scope; selectedIssue = ''; renderIssues(); }
      /* 고객예약 '진행 중'의 개통 전 일정에서 누르면 그 건의 수정 창을 바로 연다 */
      const openId = params.get('open');
      if (openId && issueById(openId)) openIssueForm(openId);
      return;
    }

    /* #/monthly = 월간 — 월간 예스통신 첫 화면(읽기 전용). 화면 코드는 monthly-view.js */
    if (path === '/monthly' || path === '/monthly/') {
      await loadMonthly();
      return;
    }

    /* #/org = 조직도 — ☰ 메뉴의 `조직도`(#menu-org)로 들어온다 (2026-12-06) */
    if (path === '/org' || path === '/org/') {
      renderOrg();
      return;
    }

    /* #/list?q=검색어 = 상단 통합검색 결과 (제목·내용) · ?lf=결정필요 · ?sort=new (2026-12-07 3탭) */
    if (path === '/list' || path === '/list/') {
      const q = sanitizeTerm(params.get('q') || '');
      const lfRaw = params.get('lf');
      const lf = LIST_FILTERS.some((f) => f.key === lfRaw) ? lfRaw : 'all';
      const sRaw = params.get('sort');
      const sort = sRaw === 'new' ? 'new' : (sRaw === 'act' ? 'act' : state.listSort);
      const same = state.view === 'list' && state.category === ALL && state.q === q && state.page === 1 &&
        state.listFilter === lf && state.listSort === sort;
      if (same && state.loaded && !state.dirty) return;
      state.category = ALL;
      state.subcat = '전체';
      state.subcatCounts = null;
      state.q = q;
      state.page = 1;
      state.listFilter = lf;
      state.listSort = sort;
      const back = takeListReturn(here);
      if (back) state.page = back.page;
      buildTabs();
      showView('list');
      await loadPosts();
      if (back) restoreListScroll(back);
      return;
    }

    /* #/ (기본) = 홈 5탭 — ?tab=decide · new · today · dev (2026-12-07)
       #/list = 페이지 넘김 있는 전체 글 */
    if (path === '' || path === '/' || path === '/dashboard') {
      const ht = params.get('tab');
      const nextTab=HOME_TABS.includes(ht)?ht:'all';
      const nextWriter=nextTab==='all' ? (params.get('writer')||'').slice(0,100) : '';
      if(nextTab!==state.homeTab || nextWriter!==forumWriter)forumLimit=FORUM_PAGE;
      state.homeTab=nextTab;
      forumWriter=nextWriter;
      const pos=forumReturn;
      forumReturn=null;
      await loadDashboard();
      if(pos && pos.hash===forumHash() && state.view==='dashboard'){
        const anchor=pos.id && document.querySelector('#home-rows [data-forum-id="'+pos.id+'"]');
        window.scrollTo({top:anchor?scrollY+anchor.getBoundingClientRect().top-pos.y:pos.scroll,behavior:'instant'});
      }
      return;
    }

    if (state.category !== ALL || state.q || state.page !== 1) {
      state.category = ALL;
      state.subcat = '전체';
      state.subcatCounts = null;
      state.q = '';
      state.page = 1;
    }
    if (state.view !== 'list') showView('list');
    if (state.dirty || !state.loaded) await loadPosts();
  }

  function forceLogin() {
    toast('로그인이 만료됐습니다. 다시 로그인해 주세요.');
    db.auth.signOut().catch(() => {});
    clearCustomerSession();
    state.session = null;
    state.member = false; resetTileCounts();
    visitReading=null;
    if (booking) {
      booking.destroy();
      const root=$('#reservations');
      root.replaceWith(root.cloneNode(false));
      booking=null; bookingUser='';
    }
    state.loaded = false;
    state.dash = null;
    state.dashDirty = true; tileStamp = 0;
    state.arch = null;
    state.archDirty = true;
    state.lines = null;
    state.linesDirty = true;
    state.issues = null;
    state.issuesScope='고객지원';
    state.issuesDirty = true; refreshTileCounts(true);
    showScreen('#screen-login');
  }

  /* ---------- 이벤트 ---------- */
  function bind() {
    $('#login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('#btn-login');
      const email = $('#login-email').value.trim();
      const password = $('#login-password').value;
      const err = $('#login-error');
      err.hidden = true;
      btn.disabled = true;
      const label = btn.textContent;
      btn.textContent = '로그인 중…';
      const { data, error } = await db.auth.signInWithPassword({ email, password });
      btn.disabled = false;
      btn.textContent = label;
      if (error) {
        err.textContent = mapAuthError(error);
        err.hidden = false;
        return;
      }
      $('#login-password').value = '';
      await enter(data.session);
    });

    $('#btn-logout').addEventListener('click', doLogout);
    $('#btn-menu').addEventListener('click', (e) => {
      e.stopPropagation();
      syncMenu();
      setMenu($('#top-menu').hidden);
    });
    document.addEventListener('click', (e) => {
      const panel = $('#top-menu');
      if (!panel || panel.hidden) return;
      if (panel.contains(e.target) || (e.target.closest && e.target.closest('#btn-menu'))) return;
      setMenu(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') setMenu(false);
    });
    $('#default-author').addEventListener('change', (e) => {
      const v = canonicalAuthor(e.target.value);
      if (v && AUTHORS.includes(v)) {
        if (!DEMO) localStorage.setItem(DEFAULT_AUTHOR_KEY, v);
        if (!state.editing) $('#write-author').value = v; /* 수정 중인 글의 작성자는 그대로 둔다 (2026-11-28) */
        $('#comment-author').value = v;
        toast(`기본 작성자를 '${v}'${josaRo(v)} 정했습니다.`);
      } else {
        if (!DEMO) localStorage.removeItem(DEFAULT_AUTHOR_KEY);
        toast('기본 작성자를 정하지 않았습니다. 최근에 쓴 이름을 씁니다.');
      }
    });
    $('#btn-setup-logout').addEventListener('click', doLogout);
    $('#btn-denied-logout').addEventListener('click', doLogout);

    $('#btn-setup-retry').addEventListener('click', async () => { await enter(state.session || (await db.auth.getSession()).data.session); });
    $('#btn-denied-retry').addEventListener('click', async () => { await enter(state.session || (await db.auth.getSession()).data.session); });

    $('#btn-copy-sql').addEventListener('click', async () => {
      const text = $('#denied-sql').textContent;
      try {
        await navigator.clipboard.writeText(text);
        toast('SQL을 복사했습니다.');
      } catch (e) {
        const r = document.createRange();
        r.selectNodeContents($('#denied-sql'));
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(r);
        toast('SQL을 선택했습니다. 복사해 주세요.');
      }
    });

    $('#tabs').addEventListener('click', (e) => {
      /* 2026-12-07 통일: 그리드 아래 소제목 줄(자료실·회선·일정)의 탭·필터·등록 버튼.
         화면 안에 있던 필터를 그리드 아래로 옮겨 왔으므로 여기서 받는다. */
      const am = e.target.closest('[data-arch-mode]');
      if (am) { selectArchMode(am.dataset.archMode); return; }
      const lf = e.target.closest('[data-ln-filter]');
      if (lf) { state.linesFilter = lf.dataset.lnFilter; renderLines(); return; }
      if (e.target.closest('#btn-line-new')) { openLineForm(null); return; }
      const ifl = e.target.closest('[data-iss-filter]');
      if (ifl) { state.issuesFilter = ifl.dataset.issFilter; renderIssues(); return; }
      if (e.target.closest('#btn-issue-new')) { openIssueForm(null); return; }
      /* 2026-12-07: 그리드 말머리 화면의 소제목 탭 — 주소에 ?sub=를 남겨 새로고침·공유에도 그대로 */
      const sc = e.target.closest('[data-subcat]');
      if (sc) {
        if (state.view !== 'list' || state.category === ALL) return;
        const label = sc.dataset.subcat || '전체';
        const target = '#/c/' + encodeURIComponent(state.category) + (label !== '전체' ? '?sub=' + encodeURIComponent(label) : '');
        if (location.hash === target) { setCategory(state.category, label); return; }
        location.hash = target;
        return;
      }
      const btn = e.target.closest('[data-nav]');
      if (!btn) return;
      /* 2026-12-07: 모든 화면이 같은 그리드 기본틀을 쓰므로 메뉴판을 접지 않는다. */
      const nav = btn.dataset.nav;
      /* 2026-12-26: 그리드 타일을 누르면 그 타일의 새 글 점을 끈다(마지막 열람 시각 저장) */
      if (btn.closest('#nav-grid')) markTileSeen(nav);
      const before = location.hash;
      if (nav === 'archive') {
        setArchTab('core');
        if (location.hash !== '#/archive') { location.hash = '#/archive'; return; }
        loadArchive(true);
        return;
      }
      if (nav === 'lines') {
        if (state.view === 'lines') { loadLines(true); return; }
        location.hash = '#/lines';
        if (location.hash === before) loadLines();
        return;
      }
      if (nav === 'customers') {
        if (cust) cust.reset();
        if (location.hash !== '#/customers') { location.hash = '#/customers'; return; }
        loadCustomers();
        return;
      }
      if (nav === 'issues') {
        if (state.view === 'issues' && location.hash === '#/issues') { resetIssuesHome(); if (state.issues) state.issuesScope = issueTileScope(); loadIssues(true); return; }
        state.issuesFromTile = true;
        location.hash = '#/issues';
        if (location.hash === before) loadIssues();
        return;
      }
      if (nav === 'monthly') {
        if (state.view === 'monthly') { loadMonthly(true); return; }
        location.hash = '#/monthly';
        if (location.hash === before) loadMonthly();
        return;
      }
      /* 5탭(전체·결정필요·최근활동·오늘매장·개발)은 홈(#/?tab=)으로 옮긴다.
         이미 그 주소면 상태만 바꿔 다시 그린다 — route가 '같은 화면'으로 보고 건너뛰어
         탭 표시가 남는 일을 막는다 (2026-12-07 5탭 개편) */
      if (HOME_TABS.includes(nav)) {
        const target = nav === 'all' ? '#/' : `#/?tab=${nav}`;
        if (location.hash === target || (nav === 'all' && (location.hash === '' || location.hash === '#/'))) {
          applyHomeTab(nav);
          return;
        }
        state.dirty = true;
        location.hash = target;
        return;
      }
      /* 고객예약 타일도 늘 '진행 중' 첫 화면부터 (상세에서 뒤로 가기만 보던 자리로) */
      if (nav === '고객예약') {
        booking?.home();
        if (state.view === 'list' && state.category === nav && !classic && booking && (!state.subcat || state.subcat === '전체')) { booking.show(); return; }
      }
      if (nav === state.category && state.view === 'list') {
        /* 같은 말머리 타일을 다시 누르면 소제목을 `전체`로 돌린다 */
        if (state.subcat && state.subcat !== '전체') {
          const t = '#/c/' + encodeURIComponent(nav);
          if (location.hash === t) setCategory(nav); else location.hash = t;
        }
        return;
      }
      // 말머리도 주소로 남긴다 → #/c/업무 로 바로 열 수 있음
      location.hash = '#/c/' + encodeURIComponent(nav);
      if (location.hash === before) setCategory(nav);
    });

    /* ☰ 메뉴 안 `조직도` — 팝업을 닫고 #/org 로, 같은 화면이면 다시 그린다 */
    const menuOrg = $('#menu-org');
    if (menuOrg) {
      menuOrg.addEventListener('click', () => {
        setMenu(false);
        if (state.view === 'org') { renderOrg(); return; }
        const before = location.hash;
        location.hash = '#/org';
        if (location.hash === before) renderOrg();
      });
    }

    /* 결산·자료실 제목 검색 · 달 접기 기억 · 더보기 (2026-12-19 뮤즈 #368) */
    $$('.arch-search').forEach((inp) => {
      inp.addEventListener('input', () => {
        state.archQ = inp.value;
        state.archHistQ = inp.value; /* 완료 기록 탭 검색칸과 같은 검색어 (2026-12-19 뮤즈 #369) */
        renderArchive();
      });
    });
    const archView = $('#view-archive');
    if (archView) {
      archView.addEventListener('toggle', (e) => {
        const det = e.target;
        if (!det || !det.matches || !det.matches('details.arch-group')) return;
        if (String(state.archQ || '').trim()) return; /* 검색 중 펼침은 기억하지 않는다 */
        state.archOpen = Object.assign({}, state.archOpen, { [det.dataset.archMonth]: det.open });
      }, true);
      archView.addEventListener('click', (e) => {
        const link = e.target.closest('a.arch-link');
        if (link && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
          const m = /^#\/p\/(\d+)/.exec(link.getAttribute('href') || '');
          if (m) archReturn = { hash: location.hash || '#/archive', scroll: scrollY, id: m[1], y: link.getBoundingClientRect().top };
        }
        const more = e.target.closest('[data-arch-more]');
        if (!more) return;
        const ul = more.closest('.arch-rows');
        if (ul) ul.classList.add('show-all');
      });
    }

    /* 결산·자료실 소분류 필터 */
    $('#arch-filters').addEventListener('click', (e) => {
      const btn = e.target.closest('.arch-filter');
      if (!btn) return;
      const key = btn.dataset.arch || 'all';
      if (key === state.archFilter) return;
      state.archFilter = key;
      renderArchive();
    });

    /* 목록(#/list) 상태·담당 빠른 필터 (2026-11-29) */
    const lf = $('#list-filters');
    if (lf) {
      lf.addEventListener('click', (e) => {
        const btn = e.target.closest('.list-filter');
        if (!btn) return;
        /* 2026-12-24 #497: 말머리 메뉴엔 `전체` 칩이 없어서, 켜진 칩을 한 번 더 누르면 전체로 돌아간다 */
        const k = btn.dataset.lf || 'all';
        setListFilter(k === state.listFilter ? 'all' : k);
      });
    }

    /* 목록 정렬 — 기본은 최근 활동순(글+댓글), 작성순으로도 볼 수 있다 (2026-12-03) */
    const sorts = $('#list-sorts');
    if (sorts) {
      sorts.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-sort]');
        if (!btn) return;
        setListSort(btn.dataset.sort);
      });
    }

    /* 홈 5탭 '모두 읽음' — 지금까지 올라온 글·댓글을 확인한 것으로 (2026-12-03 → 12-07 홈 탭) */
    const freshRead = $('#dash-fresh-read');
    if (freshRead) {
      freshRead.addEventListener('click', () => {
        markEverythingRead();
        renderHome();
        if (state.view === 'list' && state.loaded) loadPosts();
        toast('모두 읽음으로 표시했습니다.');
      });
    }

    /* 최근활동 탭 `안 읽은 글만` / `전체 보기` 칩 (2026-12-07) */
    const hot=$('#forum-hot');
    hot.open=false; /* 2026-12-19 B안: 인기글 기본 접힘, 직접 펼치면 기억 */
    try{hot.open=localStorage.getItem('yescore.hot.folded')==='0';}catch{}
    hot.addEventListener('toggle',()=>{try{localStorage.setItem('yescore.hot.folded',hot.open?'0':'1');}catch{}});
    $('#post-rows').addEventListener('click', (e) => {
      const a = e.target.closest('a[data-list-id]');
      if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      listReturn = { hash: location.hash || '#/list', scroll: scrollY, id: a.dataset.listId, y: a.getBoundingClientRect().top, page: state.page };
    });
    $('#view-dashboard').addEventListener('click',e=>{
      if(e.target.closest('#forum-more')){
        forumLimit+=FORUM_PAGE;
        renderHome();
        return;
      }
      if(!e.target.closest('a[href^="#/p/"]') || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)return;
      const item=e.target.closest('[data-forum-id]');
      forumReturn={hash:forumHash(),scroll:scrollY,id:item?.dataset.forumId,y:item?.getBoundingClientRect().top};
    });
    const unreadChip = $('#home-unread-only');
    if (unreadChip) {
      unreadChip.addEventListener('click', () => {
        forumLimit=FORUM_PAGE;
        state.newOnly = !state.newOnly;
        renderHome();
      });
    }

    $('#dash-refresh').addEventListener('click', () => { state.fresh = null; loadDashboard(true); });

    /* 2026-12-12 개선 2: 오늘매장 탭 `오래 조용한 글 N건` 펼치기·접기 */
    $('#home-rows').addEventListener('click', (e) => {
      if (!e.target.closest('#home-quiet-toggle')) return;
      state.quietOpen = !state.quietOpen;
      renderHome();
    });

    /* 2026-12-12 개선 3: 돌아오면 자동 새로고침 · 새 소식 줄은 누르면 지운다 */
    document.addEventListener('visibilitychange', () => { autoRefreshOnReturn(); refreshTileCounts(true); });
    setInterval(() => refreshTileCounts(), TILE_POLL_MS);
    window.addEventListener('pageshow', (e) => { if (e.persisted) autoRefreshOnReturn(); });
    $('#home-fresh').addEventListener('click', () => { state.fresh = null; renderFreshBanner(); });

    /* 2026-12-12 개선 5: 정리할 글 창 */
    $('#dash-cleanup').addEventListener('click', openCleanup);
    $('#cleanup-list').addEventListener('change', syncCleanupCount);
    $('#cleanup-all').addEventListener('click', () => {
      const boxes = $$('#cleanup-list input[type=checkbox]');
      const all = boxes.length && boxes.every((b) => b.checked);
      boxes.forEach((b) => { b.checked = !all; });
      syncCleanupCount();
    });
    $('#cleanup-run').addEventListener('click', runCleanup);
    $('#cleanup-modal').addEventListener('click', (e) => {
      if (e.target.closest('[data-cleanup-close]') || e.target === e.currentTarget) closeModal('#cleanup-modal');
    });

    $('#top-search-form').addEventListener('submit', (e) => {
      e.preventDefault();
      runSearch($('#top-search-input').value);
    });

    $('#top-search-input').addEventListener('search', () => {
      const val = $('#top-search-input').value;
      if (val.trim() === '' && state.q) runSearch('');
    });

    /* 2026-12-07 뽐뿌: 헤더 🔍 돋보기로 검색창 펼치기/접기 + 탭 바 오른쪽 말머리 선택 */
    const searchBtn = $('#btn-search-toggle');
    if (searchBtn) searchBtn.addEventListener('click', () => setSearchOpen(!state.searchOpen));
    const ppCat = $('#pp-cat');
    if (ppCat) {
      ppCat.addEventListener('change', () => {
        const v = ppCat.value;
        const target = v ? '#/c/' + encodeURIComponent(v) : '#/list?sort=act';
        const before = location.hash;
        location.hash = target;
        if (location.hash === before) { if (v) setCategory(v); else setCategory(ALL); }
      });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.searchOpen) setSearchOpen(false);
    });

    /* 칩 메뉴판 `메뉴 ▾` / `접기 ▴` 토글 (2026-11-28) */
    const navToggle = $('#btn-nav-toggle');
    if (navToggle) navToggle.addEventListener('click', () => setNav(!state.navOpen));

    $('#pager').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-page]');
      if (!btn || btn.disabled) return;
      const p = Number(btn.dataset.page);
      if (!p || p === state.page) return;
      state.page = p;
      loadPosts().then(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
    });

    $('#btn-write').addEventListener('click', () => { location.hash = '#/write'; });
    $('#write-tags').addEventListener('click', (e) => {
      const b = e.target.closest('.tag-chip');
      if (!b) return;
      e.preventDefault();
      applyTitleTag(b.dataset.tag);
    });
    /* 2026-12-07: 글쓰기 소제목 칩·직접 입력·말머리 변경 */
    const wsubs = $('#write-subs');
    if (wsubs) {
      wsubs.addEventListener('click', (e) => {
        const b = e.target.closest('.tag-chip');
        if (!b) return;
        e.preventDefault();
        setWriteSub(b.dataset.wsub || '');
      });
    }
    const wsubCustom = $('#write-sub-custom');
    if (wsubCustom) wsubCustom.addEventListener('input', refreshWriteSubChips);
    const wcat = $('#write-category');
    if (wcat) {
      wcat.addEventListener('change', () => {
        setWriteSub('');
        renderWriteSubs();
      });
    }
    $('#write-post-title').addEventListener('input', refreshTagChips);
    $('#btn-write-cancel').addEventListener('click', () => {
      if (state.editing && state.postId) location.hash = `#/p/${state.postId}`;
      else history.length > 1 ? history.back() : (location.hash = '#/list');
    });
    $('#write-form').addEventListener('submit', submitWrite);

    const goDetailBack = () => {
      const back = /^#\/p\//.test(state.detailFrom || '') || !state.detailFrom ? '#/list' : state.detailFrom;
      location.hash = back;
    };
    $('#btn-list').addEventListener('click', goDetailBack);
    $('#btn-list-top').addEventListener('click', goDetailBack);   /* 2026-12-26 #543-4: 위쪽 목록 버튼 */
    $('#btn-copy-link').addEventListener('click', copyLink);

    /* 본문 `상세 내용 펼치기` 토글 — 본문 내용이 바뀔 때마다 다시 묶지 않고 한 번만 위임한다 (2026-12-01) */
    $('#detail-content').addEventListener('click', (e) => {
      const btn = e.target.closest('#btn-detail-more');
      if (!btn) return;
      const rest = $('#detail-rest');
      if (!rest) return;
      const open = rest.hidden;
      rest.hidden = !open;
      btn.classList.toggle('on', open);
      btn.setAttribute('aria-expanded', String(open));
      const k = btn.querySelector('.post-more-k');
      if (k) k.textContent = open ? '상세 내용 접기' : '상세 내용 펼치기';
      const n = btn.querySelector('.post-more-n');
      if (n) n.hidden = open;   /* 펼친 뒤에는 "나머지 N줄"을 지운다 */
    });

    $('#btn-edit').addEventListener('click', () => {
      if (!state.post) return;
      location.hash = `#/p/${state.post.id}/edit`;
    });

    $('#btn-delete').addEventListener('click', async () => {
      if (!state.post) return;
      if (!confirm('이 글을 삭제할까요? 댓글도 함께 지워집니다.')) return;
      const { error } = await db.from('ai_board_posts').delete().eq('id', state.post.id);
      if (error) {
        if (isAuthError(error)) return forceLogin();
        toast('삭제하지 못했습니다: ' + (error.message || ''));
        return;
      }
      state.dirty = true;
      state.dashDirty = true; tileStamp = 0;
      state.archDirty = true;
      state.post = null;
      toast('삭제했습니다.');
      location.hash = '#/list';
      if (state.view === 'list') loadPosts();
    });

    $('#home-rows').addEventListener('click', onDecideClick);   /* 결정필요 탭 한 번에 승인·완료·보류 */
    if ($('#decide-bar')) $('#decide-bar').addEventListener('click', onDecideClick);

    $('#comment-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const el = $('#comment-content');
      const content = el.value.trim();
      const author = $('#comment-author').value;
      if (!content) { el.focus(); return; }
      const btn = $('#btn-comment-submit');
      btn.disabled = true;
      if (!DEMO) localStorage.setItem('yes_ai_board_author', author);
      const { data: added, error } = await db.from('ai_board_comments').insert({ post_id: state.postId, author, content }).select('id').single();
      btn.disabled = false;
      /* 2026-12-12: 내가 방금 쓴 댓글엔 `새` 표시를 안 붙인다 */
      if (!error && added && state.cmtView && state.cmtView.postId === state.postId) state.cmtView.own.add(Number(added.id));
      if (error) {
        if (isAuthError(error)) return forceLogin();
        toast('댓글을 저장하지 못했습니다: ' + (error.message || ''));
        return;
      }
      el.value = '';
      await loadComments(state.postId);
      state.dirty = true;
      state.dashDirty = true; tileStamp = 0;
      state.archDirty = true;
      toast('댓글을 남겼습니다.');
    });

    $('#comment-content').addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        $('#comment-form').requestSubmit();
      }
    });

    $('#comment-list').addEventListener('click', async (e) => {
      if (e.target.closest('[data-cmt-more]')) {
        if (state.cmtView) state.cmtView.showAll = true;
        await loadComments(state.postId);
        return;
      }
      const editBtn = e.target.closest('[data-edit]');
      if (editBtn) { openCommentEdit(editBtn.dataset.edit); return; }
      const cancelBtn = e.target.closest('[data-edit-cancel]');
      if (cancelBtn) { closeCommentEdit(cancelBtn.dataset.editCancel); return; }
      const saveBtn = e.target.closest('[data-edit-save]');
      if (saveBtn) { await saveCommentEdit(saveBtn.dataset.editSave, saveBtn); return; }

      const btn = e.target.closest('[data-del]');
      if (!btn) return;
      if (!confirm('이 댓글을 삭제할까요?')) return;
      const id = Number(btn.dataset.del);
      const { error } = await db.from('ai_board_comments').delete().eq('id', id);
      if (error) { toast('삭제하지 못했습니다: ' + (error.message || '')); return; }
      await loadComments(state.postId);
      state.dirty = true;
      state.dashDirty = true; tileStamp = 0;
      state.archDirty = true;
      toast('댓글을 삭제했습니다.');
    });

    $('#comment-list').addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && e.target.closest('[data-edit-input]')) {
        closeCommentEdit(e.target.dataset.editInput);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && e.target.closest('[data-edit-input]')) {
        e.preventDefault();
        const id = e.target.dataset.editInput;
        const btn = $(`[data-edit-save="${id}"]`);
        saveCommentEdit(id, btn);
      }
    });

    $('#btn-copy-md').addEventListener('click', copyPostMd);

    window.addEventListener('hashchange', route);
  }

  async function doLogout() {
    if (DEMO) { leaveDemo(); return; }
    await db.auth.signOut().catch(() => {});
    clearCustomerSession();
    state.session = null;
    state.member = false; resetTileCounts();
    visitReading=null;
    if (booking) {
      booking.destroy();
      const root=$('#reservations');
      root.replaceWith(root.cloneNode(false));
      booking=null; bookingUser='';
    }
    state.loaded = false;
    state.dash = null;
    state.dashDirty = true; tileStamp = 0;
    state.arch = null;
    state.archDirty = true;
    state.post = null;
    state.posts = [];
    state.lines = null;
    state.linesDirty = true;
    state.lineOpenId = null;
    state.lineFormId = null;
    state.issues = null;
    state.issuesScope='고객지원';
    state.issuesDirty = true; refreshTileCounts(true);
    state.issueFormId = null;
    history.replaceState(null, '', location.pathname);
    showScreen('#screen-login');
  }

  async function copyLink() {
    const url = location.href;
    try {
      await navigator.clipboard.writeText(url);
      toast('링크를 복사했습니다.');
    } catch (e) {
      prompt('아래 주소를 복사하세요', url);
    }
  }

  /* ---------- 체험용 데모 (?demo=1) 2026-11-28 ----------
     · db 자리에 demo.js의 메모리 가짜 클라이언트를 끼워 넣어 Supabase 호출을 원천 차단한다.
     · 로그인·멤버십 확인을 건너뛰고 바로 게시판 화면으로 들어간다.
     · 상단 안내 바·☰ 메뉴·푸터·브랜드 이름을 데모용으로 바꾼다. */
  function realBoardUrl() {
    return location.origin + location.pathname;
  }

  function leaveDemo() {
    location.replace(realBoardUrl());
  }

  function setupDemoChrome() {
    document.title = '샘플AI 공용 게시판 · 체험용 데모';
    document.body.classList.add('is-demo');

    if (!$('#demo-bar')) {
      const bar = document.createElement('div');
      bar.className = 'demo-bar';
      bar.id = 'demo-bar';
      bar.setAttribute('role', 'note');
      bar.innerHTML = '<span class="demo-bar-tag">🧪 체험용 데모</span>' +
        '<span class="demo-bar-text"><span class="demo-bar-long">가상 샘플 데이터로 동작 중 · 실제 게시판 데이터와 분리되어 있습니다</span>' +
        '<span class="demo-bar-short">가상 샘플 데이터 · 실제 데이터와 분리</span></span>';
      document.body.insertBefore(bar, document.body.firstChild);
    }

    const brand = $('.brand');
    if (brand) brand.setAttribute('aria-label', '샘플AI 체험용 대시보드');
    const logo = $('.brand-logo');
    if (logo) logo.alt = '샘플AI';

    const foot = $('.site-foot');
    if (foot) foot.innerHTML = '<span>샘플통신 · 체험용 데모 게시판 (가상 데이터)</span>';

    const who = $('#who-email');
    if (who) who.textContent = '체험 모드';

    /* 회선 등록 폼 placeholder에 실제 이름이 남지 않게 데모에서는 가상 이름으로 */
    const ownerInput = $('#ln-f-owner');
    if (ownerInput) ownerInput.placeholder = '예: 홍길동';

    const menuEmail = $('#menu-email');
    if (menuEmail) {
      menuEmail.textContent = '체험 모드 · 샘플 데이터';
      const label = menuEmail.previousElementSibling;
      if (label && label.classList.contains('menu-label')) label.textContent = '체험용 데모';
    }
    const logout = $('#btn-logout');
    if (logout) logout.hidden = true;

    const panel = $('#top-menu');
    if (panel && !$('#demo-exit')) {
      const hint = document.createElement('p');
      hint.className = 'menu-hint menu-demo-hint';
      hint.textContent = '이 화면은 체험용입니다. 실제 글·회선·후속관리 데이터와는 완전히 분리되어 있고, 새로고침하면 처음 샘플로 돌아갑니다.';
      panel.insertBefore(hint, panel.firstChild);
      const exit = document.createElement('button');
      exit.type = 'button';
      exit.id = 'demo-exit';
      exit.className = 'btn btn-ghost menu-logout demo-exit';
      exit.textContent = '실제 로그인으로 전환';
      exit.addEventListener('click', leaveDemo);
      panel.appendChild(exit);
    }
  }

  async function startDemo() {
    /* 데모에서는 작성자 드롭다운도 가상 이름만 쓴다 (실제 이름이 화면에 남지 않게) */
    if (window.YES_DEMO && Array.isArray(window.YES_DEMO.authors) && window.YES_DEMO.authors.length) {
      AUTHORS.length = 0;
      window.YES_DEMO.authors.forEach((a) => AUTHORS.push(a));
    }
    db = window.YES_DEMO.createClient();
    state.session = window.YES_DEMO.session;
    state.member = true;
    state.email = '체험 모드';
    showScreen('#screen-board');
    buildTabs();
    fillSelects();
    syncMenu();
    setupDemoChrome();
    await route();
  }

  /* ---------- 시작 ---------- */
  async function boot() {
    initBoardImages();
    bind();
    bindLines();
    bindIssues();

    if (!DEMO && /^#\/demo\b/.test(String(location.hash || ''))) {
      location.replace(realBoardUrl() + '?demo=1');
      return;
    }

    if (DEMO) {
      /* 2026-12-18 속도: demo.js(33KB)는 체험 주소(?demo=1)일 때만 받는다. 실제 게시판에서는 안 받음. */
      if (!window.YES_DEMO) {
        await new Promise((ok) => {
          const s = document.createElement('script');
          s.src = 'demo.js?v=20270101-1';
          s.onload = s.onerror = ok;
          document.head.appendChild(s);
        });
      }
      if (!window.YES_DEMO || typeof window.YES_DEMO.createClient !== 'function') {
        showScreen('#screen-login');
        const err = $('#login-error');
        err.textContent = '데모 데이터(demo.js)를 불러오지 못했습니다. 새로고침해 주세요.';
        err.hidden = false;
        return;
      }
      await startDemo();
      return;
    }

    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
      showScreen('#screen-login');
      const err = $('#login-error');
      err.textContent = 'Supabase 라이브러리를 불러오지 못했습니다. 광고 차단·네트워크를 확인하고 새로고침해 주세요.';
      err.hidden = false;
      return;
    }

    db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'yes-ai-board-auth' }
    });

    db.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        clearCustomerSession();
        state.session = null;
        state.member = false; resetTileCounts();
        state.loaded = false;
        showScreen('#screen-login');
      }
    });

    const { data } = await db.auth.getSession();
    await enter(data.session);
  }

  /* ---------- 본문 이미지 채우기 · 크게 보기 (#549, 2026-12-26) ----------
     · 화면에 `.md-img`가 붙으면(글·댓글·고객예약 어디든) 모아서 서명 주소를 한 번에 받는다.
     · 서명 주소는 1시간짜리, 50분 동안 다시 쓴다. 로그인 멤버만 받을 수 있다(Storage 정책).
     · 누르면 화면 가득 보기. 그림을 누르면 원래 크기 ↔ 화면 맞춤, 바깥·✕·Esc·뒤로 가기로 닫는다. */
  const imgUrlCache = new Map();   /* path → { url, exp } */
  const IMG_SIGN_SEC = 3600;
  const IMG_CACHE_MS = 50 * 60 * 1000;
  async function signedImageUrls(paths) {
    const now = Date.now();
    const out = {};
    const need = [];
    paths.forEach((p) => {
      const c = imgUrlCache.get(p);
      if (c && c.exp > now) out[p] = c.url; else if (!need.includes(p)) need.push(p);
    });
    if (need.length && db && db.storage && typeof db.storage.from === 'function') {
      try {
        const { data, error } = await db.storage.from(BOARD_IMG_BUCKET).createSignedUrls(need, IMG_SIGN_SEC);
        if (!error && Array.isArray(data)) {
          data.forEach((row) => {
            if (row && row.path && row.signedUrl && !row.error) {
              imgUrlCache.set(row.path, { url: row.signedUrl, exp: now + IMG_CACHE_MS });
              out[row.path] = row.signedUrl;
            }
          });
        }
      } catch (e) { /* 아래에서 실패 표시 */ }
    }
    return out;
  }
  let imgHydrateQueued = false;
  function queueImageHydrate() {
    if (imgHydrateQueued) return;
    imgHydrateQueued = true;
    requestAnimationFrame(() => { imgHydrateQueued = false; hydrateBoardImages(); });
  }
  async function hydrateBoardImages() {
    const btns = Array.from(document.querySelectorAll('.md-img:not([data-img-state])'));
    if (!btns.length) return;
    btns.forEach((b) => b.setAttribute('data-img-state', 'loading'));
    const urls = await signedImageUrls(btns.map((b) => b.getAttribute('data-img-path')));
    btns.forEach((b) => {
      const img = b.querySelector('img');
      const u = urls[b.getAttribute('data-img-path')];
      if (!img || !u) { markImageFailed(b); return; }
      img.addEventListener('load', () => b.setAttribute('data-img-state', 'ok'), { once: true });
      img.addEventListener('error', () => markImageFailed(b), { once: true });
      img.src = u;
    });
  }
  function markImageFailed(b) {
    b.setAttribute('data-img-state', 'error');
    b.disabled = true;
    if (!b.querySelector('.md-img-err')) {
      const s = document.createElement('span');
      s.className = 'md-img-err';
      s.textContent = '이미지를 불러오지 못했어요';
      b.appendChild(s);
    }
  }

  let imgViewer = null;
  function closeImageViewer(fromPop) {
    if (!imgViewer || imgViewer.hidden) return;
    imgViewer.hidden = true;
    document.body.classList.remove('img-viewer-on');
    if (imgViewer._zoom) imgViewer._zoom.reset();
    const img = imgViewer.querySelector('.img-viewer-img');
    img.removeAttribute('src');
    if (!fromPop && history.state && history.state.yesImgViewer) history.back();
    restoreViewerScroll(imgViewer);
  }
  /* 닫으면 열기 전 보던 위치로 (12-27 뮤즈 #550 895) — 뒤로 가기(history.back)는 나중에 처리돼서
     브라우저가 위치를 다시 잡을 수 있으니 바로·다음 그림·잠시 뒤 세 번 맞춘다. 다른 글로 넘어갔으면 안 건드림. */
  function restoreViewerScroll(v) {
    const pos = v._scrollPos;
    v._scrollPos = null;
    if (!pos) return;
    const fix = () => {
      if (location.hash !== pos.hash || (v && !v.hidden)) return;
      if (Math.abs(window.scrollY - pos.y) > 1 || Math.abs(window.scrollX - pos.x) > 1) window.scrollTo(pos.x, pos.y);
    };
    fix();
    requestAnimationFrame(fix);
    setTimeout(fix, 80);
  }
  /* 크게 보기 확대·이동 (12-27 종훈 폰 피드백) — 브라우저 스크롤 대신 transform 으로 직접 처리한다.
     · 한 손가락/마우스 끌기: 확대된 상태에서 그림 이동  · 두 손가락: 확대·축소  · PC 휠: 확대·축소
     · 8px 넘게 움직였거나 두 손가락을 썼으면 그 뒤 click 을 무시(살짝 밀어도 안 닫힘) */
  function attachImageZoom(v) {
    const stage = v.querySelector('.img-viewer-stage');
    const img = v.querySelector('.img-viewer-img');
    const MOVE_SLOP = 8;
    const MAX_SCALE = 6;
    const HINT_ZOOM = '그림 누르면 확대 · 확대 후 밀어서 보기 · 바깥 누르면 닫기';
    const HINT_FULL = '원본 크기로 보는 중 · 휠·두 손가락으로 더 크게 · 바깥 누르면 닫기';
    let s = 1, tx = 0, ty = 0;
    let gesture = false;         /* 이번 누름이 끌기·핀치였는지 */
    const pts = new Map();       /* pointerId → {x,y} */
    let start = null;            /* 끌기/핀치 시작 상태 */

    const base = () => ({ ox: img.offsetLeft, oy: img.offsetTop, w: img.offsetWidth, h: img.offsetHeight,
      sw: stage.clientWidth, sh: stage.clientHeight });
    const local = (cx, cy) => { const r = stage.getBoundingClientRect(); return { x: cx - r.left, y: cy - r.top }; };
    function clamp() {
      const b = base();
      if (!b.w || !b.h) { tx = 0; ty = 0; return; }
      const cw = b.w * s, ch = b.h * s;
      /* transform-origin 0 0 기준: 그림 왼쪽 위 = (ox+tx, oy+ty) */
      tx = cw <= b.sw ? (b.sw - cw) / 2 - b.ox : Math.min(-b.ox, Math.max(b.sw - cw - b.ox, tx));
      ty = ch <= b.sh ? (b.sh - ch) / 2 - b.oy : Math.min(-b.oy, Math.max(b.sh - ch - b.oy, ty));
    }
    function apply() {
      if (s <= 1.001) { s = 1; tx = 0; ty = 0; img.style.transform = ''; v.classList.remove('is-actual'); return; }
      clamp();
      img.style.transform = 'translate(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px) scale(' + s.toFixed(4) + ')';
      v.classList.add('is-actual');
    }
    /* 화면 점 p 아래의 그림 위치를 그대로 둔 채 배율을 ns 로 */
    function zoomAround(p, ns) {
      ns = Math.min(MAX_SCALE, Math.max(1, ns));
      const b = base();
      if (s <= 1.001) { tx = 0; ty = 0; }
      const ix = (p.x - b.ox - tx) / s, iy = (p.y - b.oy - ty) / s;
      s = ns;
      tx = p.x - b.ox - ix * s;
      ty = p.y - b.oy - iy * s;
      apply();
    }
    /* 원본 픽셀 대비 지금 보이는 배율 — 2면 원본이 화면의 2배 크기라는 뜻. 모르면 0 */
    function natRatio() {
      const w = img.offsetWidth;
      const nat = img.naturalWidth || 0;
      return w && nat ? nat / w : 0;
    }
    /* 누르면 원본 크기까지만 키운다 — 원본보다 크게 키우면 흐려진다 (12-27 종훈 검수 3번).
       PC처럼 이미 원본 크기 가까이(1.15배 미만) 보이면 누르기 확대는 하지 않는다. */
    const TAP_MIN_GAIN = 1.15;
    function actualScale() {
      const r = natRatio();
      if (!r) return 2;
      return r >= TAP_MIN_GAIN ? Math.min(MAX_SCALE, r) : 1;
    }
    /* 이미 원본 크기면 안내줄·커서를 바꿔 둔다 */
    function syncTapHint() {
      const full = actualScale() <= 1.001;
      v.classList.toggle('is-full', full);
      const hint = v.querySelector('.img-viewer-hint');
      if (hint) hint.textContent = full ? HINT_FULL : HINT_ZOOM;
    }
    function reset() { s = 1; tx = 0; ty = 0; pts.clear(); start = null; gesture = false; img.style.transform = ''; v.classList.remove('is-actual'); }

    function beginFrom() {
      const list = [...pts.values()];
      if (list.length >= 2) {
        const a = list[0], c = list[1];
        start = { mode: 'pinch', d: Math.hypot(a.x - c.x, a.y - c.y) || 1, m: { x: (a.x + c.x) / 2, y: (a.y + c.y) / 2 }, s, tx, ty };
        gesture = true;
      } else if (list.length === 1) {
        start = { mode: 'pan', p: { ...list[0] }, s, tx, ty, moved: false };
      } else {
        start = null;
      }
    }
    /* 새 누름이 시작되면 이전 끌기 표시는 지운다 — 제목줄·안내줄을 눌러도 바로 닫히게 (캡처 단계) */
    v.addEventListener('pointerdown', () => { if (!pts.size) gesture = false; }, true);
    stage.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pts.set(e.pointerId, local(e.clientX, e.clientY));
      try { stage.setPointerCapture(e.pointerId); } catch (_) { /* 무시 */ }
      beginFrom();
    });
    stage.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId) || !start) return;
      pts.set(e.pointerId, local(e.clientX, e.clientY));
      if (start.mode === 'pinch') {
        const list = [...pts.values()];
        if (list.length < 2) return;
        const a = list[0], c = list[1];
        const d = Math.hypot(a.x - c.x, a.y - c.y) || 1;
        const m = { x: (a.x + c.x) / 2, y: (a.y + c.y) / 2 };
        const b = base();
        const ns = Math.min(MAX_SCALE, Math.max(1, start.s * d / start.d));
        const ix = (start.m.x - b.ox - (start.s > 1.001 ? start.tx : 0)) / start.s;
        const iy = (start.m.y - b.oy - (start.s > 1.001 ? start.ty : 0)) / start.s;
        s = ns; tx = m.x - b.ox - ix * s; ty = m.y - b.oy - iy * s;
        apply();
        e.preventDefault();
        return;
      }
      const p = pts.get(e.pointerId);
      const dx = p.x - start.p.x, dy = p.y - start.p.y;
      if (!start.moved && Math.hypot(dx, dy) > MOVE_SLOP) { start.moved = true; gesture = true; }
      if (start.moved && s > 1.001) {
        tx = start.tx + dx; ty = start.ty + dy;
        apply();
        e.preventDefault();
      }
    });
    const end = (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      beginFrom();   /* 두 손가락 중 하나를 떼면 남은 손가락으로 이어서 이동 */
    };
    stage.addEventListener('pointerup', end);
    stage.addEventListener('pointercancel', (e) => { end(e); gesture = true; });
    stage.addEventListener('wheel', (e) => {
      if (v.hidden) return;
      e.preventDefault();
      const factor = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0025));
      zoomAround(local(e.clientX, e.clientY), s * factor);
    }, { passive: false });
    img.addEventListener('load', () => { if (!v.hidden) { s = 1; apply(); syncTapHint(); } });
    window.addEventListener('resize', () => { if (v.hidden) return; if (s > 1.001) apply(); syncTapHint(); });

    return {
      reset,
      /* 방금 끝난 누름이 끌기·핀치였으면 true (그 click 은 닫기·확대에 쓰지 않는다) */
      consumeGesture() { const g = gesture || pts.size > 0; gesture = false; return g; },
      toggleAt(cx, cy) {
        if (s > 1.001) { s = 1; apply(); return; }
        const t = actualScale();
        if (t > 1.001) zoomAround(local(cx, cy), t);
      },
      syncTapHint,
      isOnImage(cx, cy) {
        if (!img.getAttribute('src')) return false;
        const r = img.getBoundingClientRect();
        const sr = stage.getBoundingClientRect();   /* 확대되면 그림이 무대 밖까지 커지지만 보이는 곳은 무대 안뿐 */
        const inStage = cx >= sr.left && cx <= sr.right && cy >= sr.top && cy <= sr.bottom;
        return inStage && cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom;
      },
      state() { return { s, tx, ty }; },
    };
  }
  function ensureImageViewer() {
    if (imgViewer) return imgViewer;
    const v = document.createElement('div');
    v.className = 'img-viewer';
    v.hidden = true;
    v.setAttribute('role', 'dialog');
    v.setAttribute('aria-modal', 'true');
    v.setAttribute('aria-label', '이미지 크게 보기');
    v.innerHTML = '<div class="img-viewer-bar"><span class="img-viewer-title"></span>' +
      '<a class="img-viewer-orig" target="_blank" rel="noopener noreferrer">원본</a>' +
      '<button type="button" class="img-viewer-close" aria-label="닫기">' +
      '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>' +
      '<span>닫기</span></button></div>' +
      '<div class="img-viewer-stage"><img class="img-viewer-img" alt="" draggable="false"></div>' +
      '<div class="img-viewer-hint">그림 누르면 확대 · 확대 후 밀어서 보기 · 바깥 누르면 닫기</div>';
    document.body.appendChild(v);
    v.querySelector('.img-viewer-close').addEventListener('click', () => closeImageViewer(false));
    v._zoom = attachImageZoom(v);
    /* 그림을 누르면 확대 ↔ 맞춤, 그 밖(위 제목줄 빈 곳·아래 안내줄 포함) 어디를 눌러도 닫는다 (#550 뮤즈 12-27).
       12-27 종훈: 폰에서 확대 후 밀어 보기가 안 됨 → 확대·이동을 직접 처리(attachImageZoom).
       밀거나 두 손가락을 쓴 뒤 따라오는 click 은 무시해서, 살짝 밀었을 때 닫히지 않게 한다. */
    v.addEventListener('click', (e) => {
      const t = e.target;
      if (t.closest && t.closest('.img-viewer-orig, .img-viewer-close')) return;
      if (v._zoom.consumeGesture()) return;
      /* 끌기 중 포인터 캡처로 click 대상이 무대(stage)로 바뀔 수 있어서, 그림 위인지는 좌표로 판단한다 */
      if (v._zoom.isOnImage(e.clientX, e.clientY)) { v._zoom.toggleAt(e.clientX, e.clientY); return; }
      closeImageViewer(false);
    });
    imgViewer = v;
    return v;
  }
  async function openImageViewer(btn) {
    const path = btn.getAttribute('data-img-path');
    const alt = (btn.querySelector('img') || {}).alt || '이미지';
    const v = ensureImageViewer();
    const img = v.querySelector('.img-viewer-img');
    const open = v.querySelector('.img-viewer-orig');
    const thumb = btn.querySelector('img');
    v._zoom.reset();
    if (v.hidden) v._scrollPos = Object.assign(scrollBeforeClick(), { hash: location.hash });
    v.querySelector('.img-viewer-title').textContent = alt;
    img.alt = alt;
    if (thumb && thumb.src) img.src = thumb.src;
    v.hidden = false;
    document.body.classList.add('img-viewer-on');
    requestAnimationFrame(() => v._zoom.syncTapHint());   /* 이미 받아 둔 그림이면 load 가 다시 안 온다 */
    try { history.pushState(Object.assign({}, history.state || {}, { yesImgViewer: true }), ''); } catch (e) { /* 무시 */ }
    v.querySelector('.img-viewer-close').focus({ preventScroll: true });
    const urls = await signedImageUrls([path]);   /* 1시간 넘게 열어 둔 화면이면 새 주소로 바꾼다 */
    if (urls[path]) {
      if (img.src !== urls[path]) img.src = urls[path];
      open.href = urls[path];
      open.hidden = false;
    } else {
      open.hidden = true;
    }
  }
  /* 열기 직전에 사람이 아닌 스크롤(자동 클릭 도구가 '보이게 내리기'를 먼저 하는 경우 등)이 있었으면
     그 직전 위치를 열기 전 위치로 쓴다. 휠·손가락 끌기·키보드 직후 2.5초 안의 스크롤은 사람이 한 것으로 본다(그냥 누르기는 스크롤이 아님). */
  const scrollWatch = { inputAt: -1e9, progAt: -1e9, last: null, before: null };
  function scrollBeforeClick() {
    const now = performance.now();
    if (scrollWatch.before && now - scrollWatch.progAt < 600) return { x: scrollWatch.before.x, y: scrollWatch.before.y };
    /* scroll 이벤트는 다음 그림 때 오니, 방금 내려가서 아직 이벤트가 안 온 경우 */
    const last = scrollWatch.last;
    if (last && now - scrollWatch.inputAt > 2500 &&
        (Math.abs(window.scrollY - last.y) > 1 || Math.abs(window.scrollX - last.x) > 1)) return { x: last.x, y: last.y };
    return { x: window.scrollX, y: window.scrollY };
  }
  function watchScrollSource() {
    scrollWatch.last = { x: window.scrollX, y: window.scrollY };
    const mark = () => { scrollWatch.inputAt = performance.now(); };
    ['wheel', 'touchmove', 'keydown'].forEach((t) =>
      window.addEventListener(t, mark, { capture: true, passive: true }));
    window.addEventListener('scroll', () => {
      if (imgViewer && !imgViewer.hidden) return;
      const now = performance.now();
      const prev = scrollWatch.last;
      scrollWatch.last = { x: window.scrollX, y: window.scrollY };
      if (now - scrollWatch.inputAt < 2500) { scrollWatch.before = null; return; }
      if (!scrollWatch.before || now - scrollWatch.progAt > 600) scrollWatch.before = prev;
      scrollWatch.progAt = now;
    }, { passive: true });
  }
  function initBoardImages() {
    watchScrollSource();
    document.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('.md-img') : null;
      if (!btn || btn.disabled || btn.getAttribute('data-img-state') === 'error') return;
      e.preventDefault();
      e.stopPropagation();
      openImageViewer(btn);
    }, true);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && imgViewer && !imgViewer.hidden) {
        e.stopImmediatePropagation();
        closeImageViewer(false);
      }
    }, true);
    window.addEventListener('popstate', () => closeImageViewer(true));
    window.addEventListener('hashchange', () => closeImageViewer(true));
    new MutationObserver((list) => {
      for (const m of list) {
        if (m.addedNodes && m.addedNodes.length) { queueImageHydrate(); return; }
      }
    }).observe(document.body, { childList: true, subtree: true });
    queueImageHydrate();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
