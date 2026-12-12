# VocaMaster Design System

<!-- design-md:section experience -->
## 1. Experience

<!-- design-md:claim scope kind=product-surface lang=en -->
### Scope

VocaMaster는 일본어·영어 단어장을 만들고 낱말카드·퀴즈·타이핑·듣기로 외우는 학습 서비스다. 매일 오래 들여다보는 공부 화면이라 조용하고 읽기 쉬워야 한다. 글자는 짙은 잉크색, 바탕은 아이보리 종이와 옅은 쑥색이고, 화면마다 지금 해야 할 한 가지(복습 시작, 알아요, 낱말카드 학습)만 초록으로 둔다.
<!-- design-md:claim-end -->

<!-- design-md:claim primary-tasks kind=user-outcomes count=5 lang=en -->
### Primary tasks

- 오늘 복습할 카드를 바로 시작한다

- 덱을 만들고 단어·읽기·뜻을 넣거나 파일로 한꺼번에 가져온다

- 낱말카드로 외우면서 몰라요·알아요로 답한다

- 퀴즈·타이핑·듣기·시험지로 맞혀서 정말 아는지 확인한다

- 틀린 단어에 별표를 달고 별표만 다시 본다
<!-- design-md:claim-end -->

### Design direction

- 종이와 먹빛 잉크를 바탕으로 짙은 잉크색 글자, 아이보리 종이와 옅은 쑥색 바탕

- 한 화면에 초록은 하나

- 장식보다 단어가 먼저

### Principles

- 홈의 복습 시작, 학습 카드의 알아요, 덱 화면의 낱말카드처럼 주된 동작을 짙은 초록으로 표시한다.

- 정답은 초록, 오답은 빨강, 별표는 노랑이다. 색과 함께 기호와 글자를 표시한다.

- 로그인에는 봄 판화를, 홈에는 사계절 판화 중 한 장을 싣는다. 홈에서 그림을 바꾸거나 뜻을 확인해도 학습 기록이 남지 않는다.
- 복습에서는 노란 줄종이 위에 흰 링 카드를 놓는다. 무지 종이, 초록 책상, 다크 모드도 지원한다. 가림판은 읽기와 뜻 가운데 고른 열만 덮는다.
- 제목은 명조체, 본문과 조작은 고딕체다. 학습하는 단어를 먼저 읽을 수 있게 그림은 가장자리에 둔다.

- 칸과 칸은 얇은 선으로 나눈다. 종이 두께와 책등을 표현할 때만 얕은 그림자를 둔다.

### Avoid

- 버튼 밑에 같은 색으로 번지는 그림자, 빛 번짐, 그라데이션

- 마우스를 올리면 떠오르거나 커지는 카드와 버튼

- 화면에 들어올 때마다 나타나는 페이드 효과와 계속 도는 애니메이션

- 20px 넘게 둥근 모서리와 겹겹이 깐 그림자

- 작은 구역 이름의 넓힌 자간, 장식용 이모지, 느낌표

<!-- design-md:section foundations -->
## 2. Foundations

<!-- design-md:claim foundations kind=rules-or-constraints lang=en -->
### Semantic tokens

- **color.action.go**: `#18493e` — 화면마다 하나뿐인 주요 동작 바탕
- **color.action.go-hover**: `#10362e` — 주요 동작에 마우스를 올렸을 때
- **color.border.strong**: `#a7ad9e` — 마우스를 올린 카드·버튼 경계선
- **color.border.subtle**: `#d6d3c4` — 카드·목록·입력칸 경계선
- **color.danger**: `#ae322a` — 몰라요·오답·삭제 글자
- **color.danger.surface**: `#fff1eb` — 몰라요를 고른 칸·오답 줄 바탕
- **color.ink**: `#183b35` — 제목·본문·큰 숫자, 꽉 찬 보조 버튼 바탕
- **color.link**: `#1f594b` — 링크 글자와 키보드 포커스 링
- **color.on-go**: `#fffef6` — 짙은 초록 바탕의 글자
- **color.star**: `#b07a00` — 켜진 별 아이콘
- **color.star.border**: `#fdbe21` — 별표된 버튼 테두리
- **color.star.surface**: `#fff8e1` — 별표된 버튼 바탕
- **color.star.text**: `#7a5600` — 별표된 버튼 글자
- **color.success**: `#14634b` — 정답 글자
- **color.success.surface**: `#eaf6ee` — 정답 칸·정답 줄 바탕
- **color.surface.base**: `#fffef9` — 카드 바탕
- **color.surface.page**: `#f7f5ec` — 페이지와 내비게이션 바탕
- **color.surface.tint**: `#eaece2` — 현재 메뉴·약한 버튼·검색창 바탕 (옅은 쑥색)
- **color.text.muted**: `#56615a` — 흐린 글자·메타 정보·후리가나 — 옅은 쑥색 위에서도 4.5:1 이상
- **color.text.secondary**: `#394b44` — 보조 글자, 사이드바 메뉴 글자
- **motion.duration.state**: `120ms` — 경계선·바탕·글자색이 바뀌는 상태 전환
- **motion.duration.swipe**: `180ms` — 학습 카드를 밀어 넘길 때 제자리로 돌아오는 이동
- **radius.card**: `5px` — 카드·패널·창
- **radius.control**: `4px` — 버튼·입력칸·메뉴 항목
- **space.gap**: `16px` — 카드와 카드 사이

### Contrast pairs

- color.ink on color.surface.base: minimum 4.5:1
- color.ink on color.surface.tint: minimum 4.5:1
- color.text.secondary on color.surface.page: minimum 4.5:1
- color.text.muted on color.surface.tint: minimum 4.5:1
- color.text.muted on color.surface.page: minimum 4.5:1
- color.on-go on color.action.go: minimum 4.5:1
- color.on-go on color.action.go-hover: minimum 4.5:1
- color.surface.base on color.ink: minimum 4.5:1
- color.link on color.surface.base: minimum 4.5:1
- color.danger on color.surface.base: minimum 4.5:1
- color.danger on color.danger.surface: minimum 4.5:1
- color.success on color.success.surface: minimum 4.5:1
- color.star.text on color.star.surface: minimum 4.5:1
- color.star on color.surface.base: minimum 3:1

### Reduced motion

Required.

### Foundation rules

- 주요 동작 초록(color.action.go)은 화면마다 하나만 두고 글자는 color.on-go로 쓴다.

- 그 밖의 꽉 찬 버튼(만들기, 추가, 로그인)은 잉크색 바탕에 흰 글자, 나머지 버튼은 흰 바탕에 color.border.subtle 경계선.

- 링크 글자와 키보드 포커스 링은 짙은 초록(color.link). 포커스 링은 2px, 바깥으로 2px 띄운다.

- 카드·패널·목록은 흰 바탕에 1px 경계선, 그림자는 쓰지 않는다. 마우스를 올리면 경계선만 color.border.strong으로 진해진다.

- 모서리는 버튼·입력칸 4px, 카드·창 5px. 완전한 원은 아바타·점·진행 막대처럼 원래 둥근 것에만 쓴다.

- 카드 뒤집기는 기본 180ms다. 빠르게 120ms, 느리게 320ms, 끄기를 선택할 수 있다. 시스템 동작 줄이기를 우선한다. 피드백은 선택한 칸 주변에서만 짧게 보이고 효과음과 각각 끌 수 있다.

- prefers-reduced-motion을 켠 사용자에게는 카드 밀기 이동과 색 전환(transition)까지 끈다.

- 강조색은 잉크(color.ink) 하나로 고정한다. 사용자가 고르는 테마색은 두지 않는다 (2026-12-08 사용자 결정).
<!-- design-md:claim-end -->

<!-- design-md:section typography-assets -->
## 3. Typography & Assets

### Type roles

| Role | Usage | Family | Size | Weight | Line height | Tracking |
|---|---|---|---|---|---|---|
| ui-body | 화면 기본 글자 | Noto Sans KR (일본어 화면은 Noto Sans JP, 중국어 화면은 Noto Sans SC를 먼저) | 15px | 400 | 1.6 |  |
| page-title | 페이지 제목 (내 덱, 덱 이름) | Noto Sans KR | 30px | 700 | 1.25 | -0.03em |
| section-label | 구역 이름 (오늘의 복습, 라이트너 박스 분포) | Noto Sans KR | 15px | 700 |  | 0 |
| study-word | 학습 카드의 단어 | Zen Kaku Gothic New, Noto Sans KR | 52px | 700 |  | -0.02em |
| study-reading | 학습 카드의 읽기(후리가나) | Noto Sans KR | clamp(17px, 4.2vw, 24px) | 500 |  |  |
| display-number | 오늘 복습 장수 같은 큰 숫자 | Zen Kaku Gothic New | 96px | 700 | 0.86 | -0.04em |
| caption | 보조 설명과 메타 정보 | Noto Sans KR | 12.5px | 400 | 1.5 |  |

### Assets

| Asset | Kind | Source status | License status | Source | Notes |
|---|---|---|---|---|---|
| font-noto-sans-kr | font | licensed-sourced | verified | Google Fonts (fonts.googleapis.com), SIL Open Font License 1.1 | frontend/index.html에서 400·500·700을 불러온다 |
| font-noto-sans-jp | font | licensed-sourced | verified | Google Fonts, SIL Open Font License 1.1 | 일본어 화면일 때만 불러온다 |
| font-zen-kaku-gothic-new | font | licensed-sourced | verified | Google Fonts, SIL Open Font License 1.1 | 큰 숫자와 학습 단어용 700 |
| logo-mark | logo | project-owned | not-required | frontend/src/index.css .logo-mark — 잉크색 사각형 안의 '語' |  |
| ui-icons | icon | project-owned | not-required | frontend/src/components/icons.tsx 인라인 SVG |  |

### Rules

- 글꼴은 위 세 가지만 쓴다. 새 글꼴을 들이려면 라이선스와 운영 서버 보안 설정(CSP)을 먼저 확인한다.

- 일본어 단어의 후리가나(ruby)는 단어 위에 0.56em, color.text.muted로 작게 단다.

- 제목은 잉크색으로 쓰고, 작은 구역 이름에 자간을 넓히지 않는다.

<!-- design-md:section components-states -->
## 4. Components & States

### Component: primary-go

**Semantics:** 화면에서 지금 해야 할 한 가지를 하는 버튼. 화면마다 하나만 둔다.

- Anatomy: 글자
- Variants: 큰 버튼 (홈의 오늘 복습 시작), 답 버튼 (학습 카드의 알아요), 펼침 버튼 (덱 화면의 낱말카드)
- States: default, hover, focus-visible, disabled
- Token references: color.action.go, color.action.go-hover, color.on-go, color.link, radius.control

- Interaction kind: interactive

#### State applicability

| State | Applicability | Reason |
|---|---|---|
| default | applicable |  |
| hover | applicable |  |
| focus-visible | applicable |  |
| disabled | applicable |  |
| loading | not-applicable | 누르면 바로 다음 화면으로 넘어가거나 답이 화면 안에 기록되어 기다리는 상태가 없다 |
| error | not-applicable | 버튼에는 실패 모양이 없고, 실패는 화면의 안내 문장이 알린다 |
| success | not-applicable | 성공은 다음 카드나 다음 화면으로 넘어가는 것으로 드러난다 |

### Component: solid-button

**Semantics:** 초록이 아닌 확정 동작. 잉크색 바탕에 흰 글자.

- Anatomy: 글자 또는 아이콘
- Variants: 만들기 +, 추가, 로그인
- States: default, hover, focus-visible, disabled
- Token references: color.ink, color.surface.base, color.link, radius.control

- Interaction kind: interactive

#### State applicability

| State | Applicability | Reason |
|---|---|---|
| default | applicable |  |
| hover | applicable |  |
| focus-visible | applicable |  |
| disabled | applicable |  |
| loading | not-applicable | 요청 중에는 disabled로 막아 두 번 눌리지 않게 한다 |
| error | not-applicable | 실패는 버튼 옆 안내 문장(.error)이 알린다 |
| success | not-applicable | 성공은 목록에 새 항목이 생기는 것으로 드러난다 |

### Component: quiet-button

**Semantics:** 흰 바탕에 얇은 경계선을 두른 보통 버튼.

- Anatomy: 글자, 앞쪽 아이콘(있으면)
- Variants: 학습 방식 (퀴즈·타이핑·듣기·시험지), 이동 (이전·다음), 소리 켬
- States: default, hover, focus-visible, disabled
- Token references: color.surface.base, color.border.subtle, color.border.strong, color.ink, color.link, radius.control

- Interaction kind: interactive

#### State applicability

| State | Applicability | Reason |
|---|---|---|
| default | applicable |  |
| hover | applicable |  |
| focus-visible | applicable |  |
| disabled | applicable |  |
| loading | not-applicable | 다른 화면으로 가는 버튼이라 기다리는 상태가 없다 |
| error | not-applicable | 버튼에는 실패 모양이 없다 |
| success | not-applicable | 버튼에는 성공 모양이 없다 |

### Component: answer-unknown

**Semantics:** 학습 카드에서 몰라요라고 답하는 버튼. 고른 상태는 빨강 테두리와 옅은 빨강 바탕.

- Anatomy: 글자
- Variants: 보통, 고른 상태
- States: default, hover, focus-visible
- Token references: color.danger, color.danger.surface, color.border.subtle, color.link, radius.control

- Interaction kind: interactive

#### State applicability

| State | Applicability | Reason |
|---|---|---|
| default | applicable |  |
| hover | applicable |  |
| focus-visible | applicable |  |
| disabled | not-applicable | 카드를 보는 동안 언제든 답할 수 있다 |
| loading | not-applicable | 답은 화면 안에 모았다가 마지막에 한 번에 제출한다 |
| error | not-applicable | 답을 고르는 동작에는 실패가 없다 |
| success | not-applicable | 고른 상태(variant)가 결과를 보여 준다 |

### Component: star-toggle

**Semantics:** 틀린 단어에 별표를 달고 떼는 버튼. 꺼짐은 흐린 글자색, 켜짐은 노랑.

- Anatomy: ★ 기호, 글자(학습 카드에서만)
- Variants: 꺼짐, 켜짐
- States: default, hover, focus-visible, disabled
- Token references: color.star, color.star.surface, color.star.border, color.star.text, color.text.muted, color.link

- Interaction kind: interactive

#### State applicability

| State | Applicability | Reason |
|---|---|---|
| default | applicable |  |
| hover | applicable |  |
| focus-visible | applicable |  |
| disabled | applicable |  |
| loading | not-applicable | 누르는 즉시 모양을 바꾸고 저장은 뒤에서 한다 |
| error | not-applicable | 저장이 실패하면 원래 모양으로 되돌리고 안내 문장으로 알린다 |
| success | not-applicable | 켜짐 모양(variant)이 결과다 |

### Component: nav-item

**Semantics:** 사이드바(폰에서는 아래 탭바)의 메뉴 한 줄. 현재 화면은 옅은 쑥색 바탕에 잉크색 굵은 글자.

- Anatomy: 아이콘, 글자
- Variants: 보통, 현재 화면
- States: default, hover, focus-visible
- Token references: color.surface.tint, color.ink, color.text.secondary, color.link, radius.control

- Interaction kind: interactive

#### State applicability

| State | Applicability | Reason |
|---|---|---|
| default | applicable |  |
| hover | applicable |  |
| focus-visible | applicable |  |
| disabled | not-applicable | 메뉴는 항상 열 수 있다 |
| loading | not-applicable | 화면 이동은 즉시 일어난다 |
| error | not-applicable | 메뉴 자체에는 실패가 없다 |
| success | not-applicable | 현재 화면 모양(variant)이 결과다 |

### Component: deck-card

**Semantics:** 덱 하나로 들어가는 링크 카드. 마우스를 올리면 경계선만 진해지고 움직이지 않는다.

- Anatomy: 공개 범위 표시, 덱 이름, 카드 수
- Variants: 보통, 고른 상태 (여러 개 선택)
- States: default, hover, focus-visible
- Token references: color.surface.base, color.border.subtle, color.border.strong, color.ink, color.text.muted, color.link, radius.card

- Interaction kind: interactive

#### State applicability

| State | Applicability | Reason |
|---|---|---|
| default | applicable |  |
| hover | applicable |  |
| focus-visible | applicable |  |
| disabled | not-applicable | 덱 카드는 항상 열 수 있다 |
| loading | not-applicable | 목록을 받은 뒤에 카드를 그린다 |
| error | not-applicable | 카드에는 실패 모양이 없다 |
| success | not-applicable | 카드에는 성공 모양이 없다 |

### Component: study-card

**Semantics:** 학습 화면의 낱말카드. 누르거나 Space로 뒤집고, 폰에서는 좌우로 밀어 답한다.

- Anatomy: 읽기(후리가나), 단어, 뜻, 설명 줄
- Variants: 앞면 (단어), 뒷면 (단어 + 뜻)
- States: default, focus-visible
- Token references: color.surface.base, color.border.subtle, color.ink, color.text.muted, color.link, radius.card

- Interaction kind: interactive

#### State applicability

| State | Applicability | Reason |
|---|---|---|
| default | applicable |  |
| hover | not-applicable | 카드는 마우스를 올려도 모양이 바뀌지 않는다 (떠오르기 금지) |
| focus-visible | applicable |  |
| disabled | not-applicable | 보이는 카드는 언제나 뒤집을 수 있다 |
| loading | not-applicable | 카드 목록을 받기 전에는 카드를 그리지 않는다 |
| error | not-applicable | 목록을 못 받으면 카드 대신 안내 문장을 보여 준다 |
| success | not-applicable | 답한 결과는 answer 버튼과 진행 막대가 보여 준다 |

### Component: quiz-choice

**Semantics:** 퀴즈의 보기 하나. 답한 뒤에는 정답은 초록 글자·옅은 초록 바탕, 고른 오답은 빨강 글자·옅은 빨강 바탕, 나머지는 흐리게.

- Anatomy: 번호, 보기 글자
- Variants: 보통, 정답, 오답, 흐림
- States: default, hover, focus-visible, disabled
- Token references: color.surface.base, color.border.subtle, color.success, color.success.surface, color.danger, color.danger.surface, color.link, radius.control

- Interaction kind: interactive

#### State applicability

| State | Applicability | Reason |
|---|---|---|
| default | applicable |  |
| hover | applicable |  |
| focus-visible | applicable |  |
| disabled | applicable |  |
| loading | not-applicable | 채점은 화면 안에서 바로 한다 |
| error | not-applicable | 오답은 실패 상태가 아니라 오답 모양(variant)으로 보여 준다 |
| success | not-applicable | 정답은 정답 모양(variant)으로 보여 준다 |

### Component: text-input

**Semantics:** 단어·뜻·검색어를 쓰는 칸. 타이핑 채점 뒤에는 정답이면 초록, 오답이면 빨강 글자에 취소선.

- Anatomy: 입력 글자, 자리 표시 글자
- Variants: 보통, 타이핑 정답, 타이핑 오답
- States: default, focus-visible, disabled, error, success
- Token references: color.surface.base, color.border.subtle, color.link, color.danger, color.danger.surface, color.success, color.success.surface, radius.control

- Interaction kind: interactive

#### State applicability

| State | Applicability | Reason |
|---|---|---|
| default | applicable |  |
| hover | not-applicable | 입력칸은 마우스를 올려도 모양이 바뀌지 않는다 |
| focus-visible | applicable |  |
| disabled | applicable |  |
| loading | not-applicable | 입력칸에는 기다리는 상태가 없다 |
| error | applicable |  |
| success | applicable |  |

### Component: surface-card

**Semantics:** 내용을 담는 틀. 흰 바탕, 1px 경계선, 5px 모서리, 그림자 없음.

- Anatomy: 제목 줄, 내용
- Variants: 홈 히어로, 패널, 단어 목록, 결과 패널
- States: default
- Token references: color.surface.base, color.border.subtle, radius.card

- Interaction kind: non-interactive
- Interaction reason: 내용을 담는 틀일 뿐 그 자체는 누를 수 없다 (누르는 덱 카드는 deck-card)

### Rules

- 누를 수 있는 것은 모두 키보드 포커스 링(color.link 2px)을 보인다.

- 고른 상태는 색만으로 알리지 않는다. 굵은 글자, 밑줄, 테두리처럼 다른 표시를 같이 쓴다.

- 카드와 버튼은 마우스를 올려도 위치나 크기가 바뀌지 않는다.

- 별표는 ★ 기호로 그린다. 꺼짐은 color.text.muted, 켜짐은 color.star.

<!-- design-md:section layout-platforms -->
## 5. Layout & Platforms

### Responsive constraints

- Minimum supported width: 320px
- Reflow target: 200% zoom

### Layout rules

- 375·820·1024·1280px 폭에서 가로 스크롤이 생기지 않는다 (e2e/tests/layout.spec.ts가 확인한다).

- 769px 이상은 왼쪽 사이드바 232px에 본문 최대 1060px, 768px 이하는 위쪽 바와 아래 탭바로 바뀐다.

- 학습 카드 화면은 폰에서도 스크롤 없이 카드와 답 버튼이 한 화면에 들어온다.

- 누를 수 있는 것의 높이는 44px 이상으로 한다.

- 카드와 카드 사이는 space.gap(16px).

### Platform: web

- React + Vite 화면이고, 색과 모양은 frontend/src/index.css 맨 위 :root 변수에서 시작한다.
- 최신 Chrome·Safari·Firefox와 폰 브라우저를 지원한다.

<!-- design-md:section content-locales -->
## 6. Content & Locales

### Voice

- 해요체로 짧고 분명하게 쓴다

- 느낌표와 장식용 이모지를 쓰지 않는다

- 버튼은 무엇을 하는지 동사로 쓴다 (복습 시작, 학습하기, 추가)

### Terminology

| Term | Preferred form |
|---|---|
| 덱 | 단어 묶음 하나 |
| 몰라요 / 알아요 | 학습 카드의 두 가지 답 |
| 별표 | 틀린 단어에 다는 ★ 표시 |
| 복습 | 라이트너 박스 일정에 맞춰 다시 보는 것 |
| 카드 | 단어 한 장 (단어·읽기·뜻·설명) |

### Locale: ko (supported)

- 기본 언어. 화면 글자는 한국어 원문을 키로 쓴다 (frontend/src/i18n).

### Locale: ja (supported)

- 일본어 화면은 Noto Sans JP를 먼저 쓴다.

### Locale: en (supported)

- 영어 화면 문구는 frontend/src/i18n/en.ts.

### Locale: zh (supported)

- 중국어 화면은 Noto Sans SC를 먼저 쓴다.

<!-- design-md:section governance -->
## 7. Governance

<!-- design-md:claim authority kind=project-system lang=en -->
### Authority

This document is the project design contract for the declared scope.
<!-- design-md:claim-end -->

<!-- design-md:claim application-priority order=prompt-fact,repository-fact,system-contract,reference-inspiration lang=en -->
### Application priority

1. Direct user instructions for the requested scope.
2. Repository facts.
3. This system contract.
4. Reference inspiration.
<!-- design-md:claim-end -->

<!-- design-md:claim unknowns policy=absent-at-smallest-unresolved-boundary lang=en -->
### Unknowns

Omit only the smallest unresolved value or group. Do not replace it with a plausible default.
<!-- design-md:claim-end -->

<!-- design-md:claim changes policy=review-record-validate-before-adoption lang=en -->
### Changes

Record, review, and validate changes before adoption.
<!-- design-md:claim-end -->

### Project priority details

1. 사용자가 그 작업에서 직접 한 말

2. 저장소에 이미 있는 사실 (코드, 테스트, ADR)

3. 이 기준표

4. 참고 서비스 Blinkist에서 얻은 영감

### Additional change rules

- 기준표를 바꿀 때는 그래프와 DESIGN.md를 함께 바꾸고 다시 검토를 받는다.

- 색을 바꾸면 대비 짝(contrast pairs)과 frontend/scripts/test-contrast.mjs를 같이 고친다.
