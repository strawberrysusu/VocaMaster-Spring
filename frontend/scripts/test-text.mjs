// 글자 처리 검사 — JWT 이메일을 UTF-8로 읽기(jwt.ts), 발음 언어 판별(detectLang.ts) (11/14 검토)
//   npm test --prefix frontend
import { loadTs } from './load-ts.mjs'

const here = (p) => new URL(p, import.meta.url)
const { jwtEmail } = await loadTs(here('../src/lib/jwt.ts'))
const { detectLang, speechText } = await loadTs(here('../src/lib/detectLang.ts'))

let failed = 0
let total = 0
const check = (label, got, want) => {
  total++
  if (got !== want) {
    failed++
    console.error(`FAIL ${label} — ${JSON.stringify(got)} (기대 ${JSON.stringify(want)})`)
  }
}

// 서버가 만드는 것과 같은 꼴의 토큰: base64url(헤더).base64url(본문).서명
const b64url = (obj) => Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url')
const token = (payload) => `${b64url({ alg: 'HS256' })}.${b64url(payload)}.sig`

check('ASCII 이메일', jwtEmail(token({ email: 'user@example.com' })), 'user@example.com')
check('한글 이메일 (atob만 쓰면 깨짐)', jwtEmail(token({ email: '홍길동@example.com' })), '홍길동@example.com')
check('일본어 이메일', jwtEmail(token({ email: 'たろう@example.jp' })), 'たろう@example.jp')
check('토큰 없음', jwtEmail(null), '')
check('깨진 토큰', jwtEmail('not-a-token'), '')
check('이메일 칸 없음', jwtEmail(token({ sub: '2' })), '')

check('가나', detectLang('かいぎ'), 'ja-JP')
check('BMP 한자', detectLang('会議'), 'ja-JP')
check('BMP 밖 한자만 (𩸽 U+29E3D)', detectLang('𩸽'), 'ja-JP')
check('확장 A 한자만 (㐂 U+3402)', detectLang('㐂'), 'ja-JP')
check('호환 한자만 (﨑 U+FA11)', detectLang('﨑'), 'ja-JP')
check('한글', detectLang('사과'), 'ko-KR')
check('영어', detectLang('meticulous'), 'en-US')

// 🔊가 읽는 글자 — 괄호 속 한글 발음·발음 기호는 빼고, 언어도 뺀 글자로 고른다 (ADR-069)
check('한글 발음 메모', speechText('record (n. 레커드 / v. 리코드)'), 'record')
check('한글 발음 메모 → 영어 목소리', detectLang(speechText('record (n. 레커드 / v. 리코드)')), 'en-US')
check('겹괄호', speechText('permit (v. 퍼밋(뒤) / n. 퍼밋(앞))'), 'permit')
check('한 장짜리 카드', speechText('desert (디저트(뒤))'), 'desert')
check('발음 기호', speechText('row (/raʊ/)'), 'row')
check('대문자 강세 표시', speechText('increase (IN-crease)'), 'increase')
check('가운데 괄호', speechText('look (sth) up'), 'look up')
check('전각 괄호', speechText('会議（かいぎ）'), '会議')
check('괄호 없음', speechText('  meticulous '), 'meticulous')
check('괄호뿐이면 원래 글자', speechText('(する)'), '(する)')
check('닫는 괄호 없음은 그대로', speechText('row (/raʊ/'), 'row (/raʊ/')

if (failed) {
  console.error(`${failed}/${total} 실패`)
  process.exit(1)
}
console.log(`text: ${total}개 검사 모두 통과`)
