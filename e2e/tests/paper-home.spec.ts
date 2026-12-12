import { test, expect, makeDeck } from './support'

test('홈에서 단어와 판화를 미리 봐도 답하지 않고, 한 장을 제출하면 통계에도 같은 도장이 남는다', async ({ page, request }) => {
  const id = await makeDeck(request, '도장', ['雪明かり|ゆきあかり|눈빛'])
  const submissions: string[] = []
  page.on('request', req => {
    if (req.method() === 'POST' && req.url().includes('/reviews/')) submissions.push(req.url())
  })
  // 최근 덱으로 만들고, 답하지 않은 채 홈으로 돌아간다.
  await page.goto(`/app/study?deckId=${id}`)
  await expect(page.locator('.study-word')).toHaveText('雪明かり')
  await page.goto('/app/')
  await expect(page.locator('.entry h2')).toBeVisible()
  await expect(page.locator('.gloss')).toHaveCount(0)
  await page.getByRole('button', { name: '뜻 보기' }).click()
  await expect(page.locator('.gloss')).not.toBeEmpty()
  const image = page.locator('.landscape img')
  const initial = await image.getAttribute('src')
  await page.getByRole('button', { name: '다음 그림' }).click()
  await expect(image).not.toHaveAttribute('src', initial!)
  await expect.poll(() => image.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
  await page.getByRole('button', { name: '뜻 가리기' }).click()
  await expect(page.locator('.gloss')).toHaveCount(0)
  expect(submissions).toEqual([])

  await page.goto(`/app/study?deckId=${id}`)
  await page.locator('.answer-yes').click()
  await page.getByRole('button', { name: '학습 완료' }).click()
  await page.getByRole('button', { name: '오늘의 도장 찍기' }).click()
  const date = await page.locator('.review-seal').getAttribute('aria-label')
  expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  await page.getByRole('link', { name: /복습 도장첩/ }).click()
  await expect(page.locator('.stamp-book .review-seal').last()).toHaveAttribute('aria-label', date!)
  expect(submissions).toHaveLength(1)
})

test('서버에서 이미 반영한 답안의 재시도에는 새 날짜 도장을 찍지 않는다', async ({ page, request }) => {
  const id = await makeDeck(request, '제출 복구', ['空|하늘'])
  await page.route('**/reviews/answers/batch', route => route.fulfill({
    json: { total: 1, known: 1, unknown: 0, alreadySubmitted: true },
  }))
  await page.goto(`/app/study?deckId=${id}`)
  await page.locator('.answer-yes').click()
  await page.getByRole('button', { name: '학습 완료' }).click()
  await expect(page.getByRole('heading', { name: '복습 완료' })).toBeVisible()
  await expect(page.locator('.stamp-receipt')).toHaveCount(0)
})
