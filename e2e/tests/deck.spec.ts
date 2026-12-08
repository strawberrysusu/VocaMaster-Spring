import fs from 'node:fs'
import type { Locator, Page } from '@playwright/test'
import { test, expect, makeDeck, makeEmptyDeck, addCard, listCards, toggleStar, isStarred, setStars, shareDeckByLink } from './support'

// 덱 화면·학습 카드의 설명 줄(ADR-054)과 Word 시험지(ADR-052)

test('덱 화면: 설명 줄이 뜻 아래 보이고, 추가 줄에서 설명까지 넣을 수 있다', async ({ page, request }) => {
  const deckId = await makeDeck(request, '설명', ['感謝|かんしゃ|감사'])
  await addCard(request, deckId, {
    front: '滅私奉公',
    reading: 'めっしほうこう',
    back: '멸사봉공',
    memo: '사사로운 이익을 버리고 나라·조직을 위해 힘씀',
  })
  await page.goto(`/app/decks/${deckId}`)
  await expect(page.locator('.word-memo', { hasText: '사사로운 이익을 버리고' })).toBeVisible()

  const add = page.locator('.create-row')
  await add.getByLabel('단어').fill('運輸')
  await add.getByLabel('읽기').fill('うんゆ')
  await add.getByLabel('뜻').fill('운수')
  await add.getByLabel('설명').fill('사람·화물을 실어 나름')
  await add.getByRole('button', { name: '추가' }).click()
  await expect(page.locator('.word-memo', { hasText: '사람·화물을 실어 나름' })).toBeVisible()

  const saved = (await listCards(request, deckId)).find((c) => c.front === '運輸')
  expect(saved).toMatchObject({ reading: 'うんゆ', back: '운수', memo: '사람·화물을 실어 나름' })
})

// 11/14 검토: 맥·아이폰 Safari는 입력기 변환을 확정하는 Enter를 keyCode 229 keydown으로 보낸다 —
// 그걸 '저장'으로 치면 설명을 다 쓰기 전에 카드가 저장됐다 (lib/keys.ts isPlainEnter)
test('덱 화면: 입력기 변환 확정 Enter로는 카드가 저장되지 않고, 진짜 Enter로 저장된다', async ({ page, request }) => {
  const deckId = await makeDeck(request, '입력기', ['感謝|かんしゃ|감사'])
  await page.goto(`/app/decks/${deckId}`)
  const add = page.locator('.create-row')
  await add.getByLabel('단어').fill('運輸')
  await add.getByLabel('뜻').fill('운수')
  await add.getByLabel('설명').fill('사람·화물을 실어 나름')
  await add.getByLabel('설명').dispatchEvent('keydown', { key: 'Enter', keyCode: 229 }) // Safari의 변환 확정 Enter
  await page.waitForTimeout(500)
  expect(await listCards(request, deckId)).toHaveLength(1)

  await add.getByLabel('설명').press('Enter')
  await expect(page.locator('.word-memo', { hasText: '사람·화물을 실어 나름' })).toBeVisible()
  expect(await listCards(request, deckId)).toHaveLength(2)
})

// 11/14 검토: 두 번째 클릭이 막 열린 창의 바깥 영역에 떨어져 창이 바로 닫혔다
test('시험지 버튼을 더블클릭해도 창이 열린 채로 있다', async ({ page, request }) => {
  const deckId = await makeDeck(request, '시험지더블', ['感謝|かんしゃ|감사'])
  await page.goto(`/app/decks/${deckId}`)
  await page.locator('.mode-buttons').getByRole('button', { name: /시험지/ }).dblclick()
  await page.waitForTimeout(500)
  await expect(page.getByRole('dialog', { name: '시험지 만들기' })).toBeVisible()
})

test('학습 카드: 뒤집으면 뜻 아래 설명 줄이 보인다', async ({ page, request }) => {
  const deckId = await makeEmptyDeck(request, '학습')
  await addCard(request, deckId, { front: '会議', reading: 'かいぎ', back: '회의', memo: '여럿이 모여 의논함' })
  await page.goto(`/app/study?deckId=${deckId}`)
  await page.locator('.study-card').click()
  await expect(page.locator('.study-memo')).toHaveText('여럿이 모여 의논함')
})

test('시험지: Word 파일이 단어가 들어간 채로 받아진다', async ({ page, request }) => {
  const deckId = await makeDeck(request, '시험지', ['感謝|かんしゃ|감사', 'ざら|아주 흔함'])
  await page.goto(`/app/decks/${deckId}`)
  await page.locator('.mode-buttons').getByRole('button', { name: /시험지/ }).click()
  const dialog = page.getByRole('dialog', { name: '시험지 만들기' })
  await expect(dialog).toBeVisible()

  const downloading = page.waitForEvent('download')
  await dialog.getByRole('button', { name: 'Word 파일 받기' }).click()
  const download = await downloading
  expect(download.suggestedFilename()).toMatch(/_시험지\.docx$/)

  const bytes = fs.readFileSync(await download.path())
  expect(bytes.subarray(0, 4).toString('hex'), 'zip 서명').toBe('504b0304')
  expect(bytes.includes(Buffer.from('word/document.xml'))).toBe(true)
  // 무압축 zip이라 본문 글자가 그대로 들어 있다 — 단어가 실제로 시험지에 실렸는지
  expect(bytes.includes(Buffer.from('感謝'))).toBe(true)
  expect(bytes.includes(Buffer.from('ざら'))).toBe(true)
})

// 학습 버튼 (11/14 사용자 요청) — '복습 학습 (Leitner)'·'⭐ 별표 복습' 두 버튼을 '낱말카드' 하나로: 누르면 범위를 고른다
test('낱말카드 — 누르면 카드 학습 / 전체 복습 / 별표만 복습 중에서 고른다', async ({ page, request }) => {
  const deckId = await makeDeck(request, '낱말카드메뉴', ['感謝|かんしゃ|감사', 'ざら|아주 흔함'])
  const [first] = await listCards(request, deckId)
  await toggleStar(request, first.id)

  await page.goto(`/app/decks/${deckId}`)
  await page.locator('.mode-buttons').getByRole('button', { name: '낱말카드' }).click()
  const menu = page.getByRole('menu')
  await expect(menu.getByRole('menuitem', { name: '카드 학습' })).toHaveAttribute('href', `/app/study?deckId=${deckId}&mode=browse`)
  await expect(menu.getByRole('menuitem', { name: '전체 복습' })).toHaveAttribute('href', `/app/study?deckId=${deckId}`)
  await menu.getByRole('menuitem', { name: '별표만 복습 (1장)' }).click()
  await expect(page).toHaveURL(new RegExp(`/app/study\\?deckId=${deckId}&starredOnly=1$`))
})

test('카드 학습 — 알아요·몰라요 없이 넘겨 보고, 서버에 아무것도 보내지 않는다', async ({ page, request }) => {
  const deckId = await makeDeck(request, '카드학습', ['感謝|かんしゃ|감사', 'ざら|아주 흔함'])
  const sent: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('/reviews/')) sent.push(r.url())
  })

  await page.goto(`/app/study?deckId=${deckId}&mode=browse`)
  await expect(page.getByText('1 / 2 · 카드 학습')).toBeVisible()
  await expect(page.getByRole('button', { name: '알아요' })).toHaveCount(0)
  await page.keyboard.press('Space') // 뒤집기 — 카드 순서는 최신순이라 어느 카드든 뒷면(뜻)이 보이면 된다
  await expect(page.locator('.study-answer')).toBeVisible()
  await page.keyboard.press('KeyD') // 채점 키는 듣지 않는다 — 넘어가지 않는다
  await expect(page.getByText('1 / 2 · 카드 학습')).toBeVisible()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight') // 마지막 카드를 지나면 마칠지 묻는다
  await expect(page.getByText('2장을 다 봤어요')).toBeVisible()
  await page.getByRole('button', { name: '학습 완료' }).click()
  await expect(page.getByRole('heading', { name: '카드 보기 완료' })).toBeVisible()
  expect(sent, '카드 학습은 복습 기록 API를 부르지 않는다').toEqual([])
})

// 11/16: 닉네임 저장과 같은 종류 — 카드 추가 응답이 오면 네 칸을 통째로 비워서, 느린 망에서 응답 전에 친 다음 단어가 지워졌다
test('덱 화면: 카드 추가 응답을 기다리는 동안 친 다음 단어는 지워지지 않는다', async ({ page, request }) => {
  const deckId = await makeEmptyDeck(request, '연속추가')
  await page.goto(`/app/decks/${deckId}`)
  const isAdd = (method: string, url: string) => method === 'POST' && new URL(url).pathname === `/decks/${deckId}/cards`

  let release: () => void = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route(`**/decks/${deckId}/cards`, async (route) => {
    if (isAdd(route.request().method(), route.request().url())) await held // 추가 요청의 응답을 붙잡아 둔다
    await route.continue()
  })

  const add = page.locator('.create-row')
  await add.getByLabel('단어').fill('会議')
  await add.getByLabel('뜻').fill('회의')
  await add.getByLabel('뜻').press('Enter')
  await expect(add.getByRole('button', { name: '추가 중...' })).toBeVisible()
  await add.getByLabel('단어').fill('感謝') // 응답이 오기 전에 다음 카드의 단어를 친다
  const added = page.waitForResponse((r) => isAdd(r.request().method(), r.url()))
  release()
  await added

  await expect(add.getByRole('button', { name: '추가', exact: true })).toBeVisible() // 추가가 끝났다
  await expect(add.getByLabel('단어')).toHaveValue('感謝') // 예전엔 여기서 비워졌다
  await expect(add.getByLabel('뜻')).toHaveValue('') // 보낸 값 그대로였던 칸은 비운다
  expect((await listCards(request, deckId)).map((c) => c.front)).toEqual(['会議']) // 첫 카드는 저장됐다
})

// 11/18: 별표를 누르면 목록 전체를 다시 불러, 그동안 목록이 '불러오는 중' 문구로 바뀌며 스크롤이 맨 위로 돌아갔다
// (별표 74개를 끄다가 확인 · Codex 8차 검산도 125장 덱의 110번째 카드에서 재현) → 그 카드 한 줄만 바꾼다
test('긴 덱에서 별표를 켜고 꺼도 스크롤 위치가 그대로다', async ({ page, request }) => {
  const lines = Array.from({ length: 60 }, (_, i) => `word${i + 1}|뜻${i + 1}`)
  const deckId = await makeDeck(request, '별표스크롤', lines)
  await page.goto(`/app/decks/${deckId}`)
  await expect(page.getByText('카드 60장 · 별표 0장')).toBeVisible()

  const lastRow = page.locator('.row-actions').last()
  await lastRow.scrollIntoViewIfNeeded()
  const word = ((await lastRow.locator('.edit-btn').getAttribute('aria-label')) ?? '').replace(/ 수정$/, '')
  const star = lastRow.locator('.star-btn')
  const scrollY = () => page.evaluate(() => Math.round(window.scrollY))
  const starTop = async () => Math.round((await star.boundingBox())!.y)
  // 화면이 자리 잡은 뒤의 위치를 기준으로 삼는다 — 글꼴이 늦게 바뀌면 문서 높이가 조금 줄어 스크롤도 따라 움직인다
  // (처음엔 바로 쟀다가 별표와 상관없이 44px 달라져 실패했다)
  await page.evaluate(() => document.fonts.ready)
  let before = -1
  await expect
    .poll(async () => {
      const y = await scrollY()
      const settled = y === before
      before = y
      return settled
    }, { intervals: [250] })
    .toBe(true)
  expect(before).toBeGreaterThan(500) // 맨 아래 카드까지 내려와 있다
  const topBefore = await starTop()

  await star.click()
  await expect(star).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('카드 60장 · 별표 1장')).toBeVisible() // 별표 수도 다시 부르지 않고 맞게 바뀐다
  expect(Math.abs((await scrollY()) - before)).toBeLessThanOrEqual(1)
  expect(Math.abs((await starTop()) - topBefore)).toBeLessThanOrEqual(1) // 누른 단추가 화면에서 제자리다
  expect(await isStarred(request, deckId, word)).toBe(true)

  await star.click()
  await expect(star).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByText('카드 60장 · 별표 0장')).toBeVisible()
  expect(Math.abs((await scrollY()) - before)).toBeLessThanOrEqual(1)
  expect(Math.abs((await starTop()) - topBefore)).toBeLessThanOrEqual(1)
  expect(await isStarred(request, deckId, word)).toBe(false)
})

// ADR-067 (11/30 사용자 요청) — 퀴즐렛처럼 학습하기를 누르지 않고 덱 화면에서 별표 카드만 보기
test('덱 화면: 별표 보기 — 별표 카드만 원래 번호로 보이고, 끈 줄은 보기를 바꿀 때까지 흐리게 남는다', async ({ page, request }) => {
  const deckId = await makeDeck(request, '별표보기', ['apple|사과', 'bread|빵', 'cloud|구름', 'dream|꿈'])
  const cards = await listCards(request, deckId)
  const idOf = (front: string) => cards.find((c) => c.front === front)!.id
  await setStars(request, deckId, [idOf('bread'), idOf('dream')], true)

  await page.goto(`/app/decks/${deckId}`)
  const view = page.getByRole('group', { name: '보기' })
  const all = view.getByRole('button', { name: /^전체 \(\d+\)$/ })
  const starred = view.getByRole('button', { name: /^별표 \(\d+\)$/ })
  const rows = page.locator('.word-row')
  await expect(all).toHaveAttribute('aria-pressed', 'true')
  await expect(all).toHaveText('전체 (4)')
  await expect(starred).toHaveText('★ 별표 (2)')
  await expect(rows).toHaveCount(4)
  // 전체 보기에서의 번호 — 별표 보기에서도 이 번호 그대로여야 한다 (목록 순서는 서버가 정한다)
  const numberOf = async (front: string) => ((await rows.filter({ hasText: front }).locator('.word-idx').textContent()) ?? '').trim()
  const breadNo = await numberOf('bread')
  const dreamNo = await numberOf('dream')
  const byNumber = (list: string[]) => [...list].sort((a, b) => Number(a) - Number(b))

  // 별표 카드만, 번호는 전체 목록 그대로 — 주소에 남아 새로고침해도 그대로
  await starred.click()
  await expect(page).toHaveURL(/[?&]view=starred(&|$)/)
  await expect(rows.locator('.word-idx')).toHaveText(byNumber([breadNo, dreamNo]))
  await expect(page.getByRole('heading', { name: '몰라요 (2)' })).toBeVisible()
  await expect(page.getByText('별표한 단어 중 ‘알아요’ 상태인 단어는 없어요.')).toBeVisible()
  await page.reload()
  await expect(starred).toHaveAttribute('aria-pressed', 'true')
  await expect(rows.locator('.word-idx')).toHaveText(byNumber([breadNo, dreamNo]))

  // 별표를 끄면 그 줄은 흐리게 남고(잘못 끈 것을 다시 켤 수 있게) 개수만 준다
  const bread = rows.filter({ hasText: 'bread' })
  await bread.locator('.star-btn').click()
  await expect(bread.locator('.star-btn')).toHaveAttribute('aria-pressed', 'false')
  await expect(bread).toHaveClass(/\bstar-cleared\b/)
  await expect(rows).toHaveCount(2)
  await expect(starred).toHaveText('★ 별표 (1)')
  await expect(page.getByRole('heading', { name: '몰라요 (1)' })).toBeVisible()
  expect(await isStarred(request, deckId, 'bread')).toBe(false)

  // 보기를 바꿨다 돌아오면 빠진다
  await all.click()
  await expect(page).not.toHaveURL(/view=starred/)
  await expect(rows).toHaveCount(4)
  await starred.click()
  await expect(rows.locator('.word-idx')).toHaveText([dreamNo])

  // 남은 하나까지 끄고 다시 누르면 빈 안내
  await rows.locator('.star-btn').click()
  await expect(rows.locator('.star-btn')).toHaveAttribute('aria-pressed', 'false')
  await starred.click()
  await expect(page.getByText('별표한 단어가 없어요. 단어 옆 ★을 누르면 여기 모여요.')).toBeVisible()
  await expect(rows).toHaveCount(0)

  // 별표 보기에서 카드를 추가하면 전체 보기로 돌아가 새 카드가 보인다 (새 카드는 별표가 없다)
  const add = page.locator('.create-row')
  await add.getByLabel('단어').fill('eagle')
  await add.getByLabel('뜻').fill('독수리')
  await add.getByRole('button', { name: '추가' }).click()
  await expect(all).toHaveText('전체 (5)')
  await expect(all).toHaveAttribute('aria-pressed', 'true')
  await expect(page).not.toHaveURL(/view=starred/)
  await expect(rows.filter({ hasText: 'eagle' })).toBeVisible()
})

// ── 회귀: Codex 9차 검산(11/18) — 별표를 그 카드 한 줄만 바꾸게 한 뒤(#44) 생긴 틈 세 가지.
//    세 개 모두 고치기 전 코드에서 실패하는 것을 먼저 확인했다
test.describe('회귀 — 덱 화면 별표와 응답 순서 (Codex 9차 검산 11/18)', () => {
  const CARD_STAR_API = '**/cards/*/star' // 카드 한 장의 별표 토글 (일괄 API /decks/N/cards/star 와는 다른 주소)

  // 고치기 전: 두 번 누르면 요청이 둘 나가 서버는 켜기 → 끄기로 끝나는데, 첫 응답(켜짐)이 늦게 오면 화면만 켜진 채 남았다
  // ('별표만 복습 (1장)'까지 눌리게 됨). 이제 응답이 오기 전에 또 누른 것은 보내지 않는다
  test('같은 별표를 응답이 오기 전에 또 눌러도 화면과 서버의 별표가 같다', async ({ page, request }) => {
    const deckId = await makeDeck(request, '별표연타', ['apple|사과'])
    await page.goto(`/app/decks/${deckId}`)
    await expect(page.getByText('카드 1장 · 별표 0장')).toBeVisible()

    // 첫 요청: 서버에는 바로 보내고(저장됨) 응답만 늦게 돌려준다. 둘째 요청이 나간다면 그 응답은 바로 돌려준다
    let release = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    let delivered = () => {}
    const firstDelivered = new Promise<void>((resolve) => (delivered = resolve))
    let calls = 0
    await page.route(CARD_STAR_API, async (route) => {
      const n = ++calls
      const response = await route.fetch()
      if (n === 1) await held
      await route.fulfill({ response })
      if (n === 1) delivered()
    })
    const star = page.locator('.star-btn')
    await star.click()
    await star.click() // 응답이 오기 전에 한 번 더
    await page.waitForTimeout(500) // 둘째 요청이 나갔다면 그 응답이 먼저 화면에 닿을 시간
    release()
    await firstDelivered
    await page.waitForTimeout(300) // 늦게 온 첫 응답까지 화면에 반영될 시간

    const server = await isStarred(request, deckId, 'apple')
    expect(await star.getAttribute('aria-pressed'), '화면의 별표 = 서버의 별표').toBe(String(server))
    await expect(page.getByText(`카드 1장 · 별표 ${server ? 1 : 0}장`)).toBeVisible()
    expect(calls, '응답 전에 또 누른 것은 보내지 않는다').toBe(1)
    expect(server).toBe(true) // 한 번 누른 것으로 친다
  })

  // 고치기 전: 별표 요청이 서버에 닿기 전에 목록을 다시 읽으면(카드 추가 등), 별표가 바뀌기 전 목록이 별표 응답보다
  // 늦게 화면에 닿아 서버는 ⭐인데 화면은 꺼져 보였다. 이제 목록 읽기는 진행 중인 별표 요청이 끝난 뒤에 출발한다
  test('별표를 누른 직후 카드를 추가해도(목록을 다시 읽어도) 화면의 별표가 서버와 같다', async ({ page, request }) => {
    const deckId = await makeDeck(request, '별표겹침', ['apple|사과'])
    await page.goto(`/app/decks/${deckId}`)
    await expect(page.getByText('카드 1장 · 별표 0장')).toBeVisible()

    // 별표 요청은 release()까지 서버에 보내지 않는다 (느린 망)
    let release = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    let starDone = () => {}
    const starDelivered = new Promise<void>((resolve) => (starDone = resolve))
    await page.route(CARD_STAR_API, async (route) => {
      await held
      const response = await route.fetch()
      await route.fulfill({ response })
      starDone()
    })
    // 카드 목록 조회: 요청이 오면 그 순간 서버에서 읽어 두고, 별표 응답이 화면에 간 뒤에야 돌려준다
    await page.route(`**/decks/${deckId}/cards?*`, async (route) => {
      const response = await route.fetch()
      await starDelivered
      await route.fulfill({ response })
    })

    await page.locator('.star-btn').click() // 별표 요청 출발 (붙잡혀 있음)
    const add = page.locator('.create-row')
    await add.getByLabel('단어').fill('banana')
    await add.getByLabel('뜻').fill('바나나')
    const added = page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === `/decks/${deckId}/cards`)
    await add.getByLabel('뜻').press('Enter')
    await added
    await page.waitForTimeout(500) // 고치기 전이라면 이 사이에 목록 조회가 나가 '별표 전' 목록을 읽는다
    release()

    await expect(page.getByText('카드 2장 · 별표 1장')).toBeVisible()
    const starOf = (word: string) => page.locator('.owned-card-row', { hasText: word }).locator('.star-btn')
    await expect(starOf('apple')).toHaveAttribute('aria-pressed', 'true')
    expect(await isStarred(request, deckId, 'apple')).toBe(true)
  })

  // 고치기 전: 별표 요청이 실패해 뜬 오류 문구가, 다시 눌러 성공한 뒤에도 남았다 (#44 전에는 목록을 다시 부르면서 지워졌다)
  test('별표 요청이 실패한 뒤 다시 눌러 성공하면 오류 문구가 사라진다', async ({ page, request, errors }) => {
    const deckId = await makeDeck(request, '별표재시도', ['apple|사과'])
    await page.goto(`/app/decks/${deckId}`)
    await expect(page.getByText('카드 1장 · 별표 0장')).toBeVisible()
    await page.route(CARD_STAR_API, (route) => route.abort('failed'), { times: 1 }) // 서버까지 안 감

    const star = page.locator('.star-btn')
    await star.click()
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(star).toHaveAttribute('aria-pressed', 'false')
    errors.length = 0 // 일부러 끊은 요청의 콘솔 오류는 빼고 본다

    await star.click()
    await expect(star).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('alert')).toHaveCount(0)
    expect(await isStarred(request, deckId, 'apple')).toBe(true)
  })
})

// 발음 요청만 기록한다. 클릭, 드래그, 글자 선택, 복사·붙여넣기는 브라우저 기본 동작을 사용한다.
async function trackSpeech(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>
    const spoken: { text: string; lang: string }[] = []
    w.__spoken = spoken
    if (typeof w.SpeechSynthesisUtterance === 'undefined') {
      w.SpeechSynthesisUtterance = class {
        text: string
        lang = ''
        constructor(text: string) {
          this.text = text
        }
      }
    }
    const fake = {
      speak: (u: { text: string; lang: string }) => spoken.push({ text: u.text, lang: u.lang }),
      cancel: () => {},
      getVoices: () => [],
      onvoiceschanged: null,
    }
    Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true })
  })
  return () => page.evaluate(() => (window as unknown as { __spoken: { text: string; lang: string }[] }).__spoken)
}

// 넓은 열이나 버튼의 중앙 대신 실제 문자열의 시작과 끝을 잰다.
async function textBounds(cell: Locator, text: string) {
  await cell.scrollIntoViewIfNeeded()
  await cell.page().evaluate(() => document.fonts.ready)
  return cell.evaluate((cell, text) => {
    const nodes = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT)
    while (nodes.nextNode()) {
      const node = nodes.currentNode
      const start = node.textContent?.indexOf(text) ?? -1
      if (start === -1) continue
      const range = document.createRange()
      range.setStart(node, start)
      range.setEnd(node, start + text.length)
      const { left, right, top, height } = range.getBoundingClientRect()
      return { left: left + 1, right: right - 1, y: top + height / 2 }
    }
    throw new Error(`글자를 찾지 못했어요: ${text}`)
  }, text)
}

// ADR-069·070: 괄호 속 한글 메모를 빼고 영어 목소리로 읽는다.
test('덱 화면: 단어 글자를 누르면 괄호 속 메모를 뺀 단어를 영어로 읽는다', async ({ page, request }) => {
  const spoken = await trackSpeech(page)
  const deckId = await makeEmptyDeck(request, '발음')
  await addCard(request, deckId, { front: 'record (n. 레커드 / v. 리코드)', back: 'n. 기록 v. 기록하다' })
  await page.goto(`/app/decks/${deckId}`)

  const word = await textBounds(page.locator('.word-front'), 'record')
  await page.mouse.click((word.left + word.right) / 2, word.y)
  await expect.poll(spoken).toEqual([{ text: 'record', lang: 'en-US' }])
})

test('별표 덱: 단어를 드래그해 복사하고, 빈 곳·뜻·별표를 눌러도 읽지 않는다', async ({ page, request }) => {
  const spoken = await trackSpeech(page)
  const deckId = await makeDeck(request, '발음과선택', ['exceed|넘다'])
  const [card] = await listCards(request, deckId)
  await toggleStar(request, card.id)
  await page.goto(`/app/decks/${deckId}?view=starred`)

  const row = page.locator('.word-row')
  const cell = row.locator('.word-front')
  const part = await textBounds(cell, 'xcee')
  await page.mouse.move(part.left, part.y)
  await page.mouse.down()
  await page.mouse.move(part.right, part.y, { steps: 10 })
  await page.mouse.up()
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe('xcee')
  await page.keyboard.press('ControlOrMeta+c')
  expect(await spoken()).toEqual([])

  // 일부 브라우저는 선택한 글자를 다시 누르면 click이 끝나고 나서 선택을 해제한다.
  await page.mouse.click((part.left + part.right) / 2, part.y)
  const once = [{ text: 'exceed', lang: 'en-US' }]
  await expect.poll(spoken).toEqual(once)

  const input = page.locator('.create-row').getByRole('textbox', { name: '단어', exact: true })
  await input.click()
  await page.keyboard.press('ControlOrMeta+v')
  await expect(input).toHaveValue('xcee')

  await cell.scrollIntoViewIfNeeded()
  const bounds = (await cell.boundingBox())!
  await page.mouse.click(bounds.x + bounds.width - 2, bounds.y + bounds.height / 2)
  await row.locator('.word-back').click()
  await row.locator('.star-btn').click()
  await expect(row.locator('.star-btn')).toHaveAttribute('aria-pressed', 'false')
  expect(await spoken()).toEqual(once)
})

test('공개 덱: 후리가나와 스피커를 누르거나 키보드로 발음 버튼을 실행하면 읽기를 한 번씩 재생한다', async ({ page, request }) => {
  const spoken = await trackSpeech(page)
  const deckId = await makeDeck(request, '공개덱발음', ['会議|かいぎ|회의'])
  await shareDeckByLink(request, deckId)
  await page.goto(`/app/explore/${deckId}`)

  const cell = page.locator('.word-front')
  const reading = { text: 'かいぎ', lang: 'ja-JP' }
  await cell.locator('rt').click()
  expect(await spoken()).toEqual([reading])
  await cell.locator('svg').click()
  expect(await spoken()).toEqual([reading, reading])
  const button = cell.getByRole('button', { name: '会議 발음 듣기' })
  await button.press('Enter')
  expect(await spoken()).toEqual(Array(3).fill(reading))
  await button.press('Space')
  expect(await spoken()).toEqual(Array(4).fill(reading))
})

test('좁은 덱 화면: 줄바꿈된 표현의 마지막 줄 빈 곳을 누르면 발음이 나오지 않는다', async ({ page, request }) => {
  const spoken = await trackSpeech(page)
  const phrase = 'exceed expectations at work'
  const deckId = await makeDeck(request, '여러줄발음', [`${phrase}|직장에서 기대를 넘다`])
  await page.setViewportSize({ width: 448, height: 844 })
  await page.goto(`/app/decks/${deckId}`)
  const cell = page.locator('.word-front')
  const start = await textBounds(cell, 'exceed')
  const end = await textBounds(cell, 'work')
  expect(end.y).toBeGreaterThan(start.y)
  const icon = (await cell.locator('svg').boundingBox())!
  const bounds = (await cell.boundingBox())!
  const blankX = Math.max(end.right, icon.x + icon.width) + 8
  expect(blankX).toBeLessThan(bounds.x + bounds.width)
  await page.mouse.click(blankX, end.y)
  expect(await spoken()).toEqual([])
  await page.mouse.click((end.left + end.right) / 2, end.y)
  expect(await spoken()).toEqual([{ text: phrase, lang: 'en-US' }])
})
