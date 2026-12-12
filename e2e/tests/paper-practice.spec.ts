import { test, expect, makeDeck } from './support'

test('쪽지시험은 응답 전까지 정답을 숨기고 채점 후 선택한 칸을 강조하며 효과음을 한 번 낸다', async ({ page, request }) => {
  const id = await makeDeck(request, '쪽지시험', ['余韻|よいん|여운', '予約|よやく|예약'])
  // 스피커 유무와 관계없이 실제 Web Audio 재생 요청 횟수를 센다.
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      const data = document.documentElement.dataset
      data.cues = String(Number(data.cues ?? 0) + 1)
      start.apply(this, args)
    }
  })
  await page.goto(`/app/quiz/${id}`)
  await expect(page.getByRole('spinbutton', { name: '문제 수' })).toHaveValue('2')
  await page.getByRole('button', { name: '시작' }).click()
  const first = (await page.locator('.quiz-question').innerText()).includes('余韻')
  const chosen = page.locator('.choice', { hasText: first ? '예약' : '여운' })
  const answer = page.locator('.choice', { hasText: first ? '여운' : '예약' })

  // 실제 채점 요청을 잠시 보류해 응답 속도와 무관하게 제출 중 화면을 점검한다.
  let release!: () => void
  const gate = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/quiz-sessions/*/answers', async (route) => {
    await gate
    await route.continue()
  }, { times: 1 })
  try {
    await chosen.click()
    await expect(chosen).toHaveClass(/pending/)
    await expect(answer).toBeDisabled()
    await expect(page.locator('.choice-mark, .quiz-question .reading')).toHaveCount(0)
    await expect(page.locator('html')).not.toHaveAttribute('data-cues')
  } finally {
    release()
  }
  await expect(chosen).toHaveClass(/paper-burst/)
  await expect(chosen.getByRole('img', { name: '틀림' })).toBeVisible()
  await expect(answer.getByRole('img', { name: '맞음' })).toBeVisible()
  await expect(answer).not.toHaveClass(/paper-burst/)
  await expect(page.locator('.quiz-question .reading')).toHaveText(first ? 'よいん' : 'よやく')
  await page.keyboard.press('Enter')
  await expect(page.locator('.choice-mark, .quiz-question .reading')).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('data-cues', '1')
})

test('듣기 재생 중지와 문항별 재생은 작성 중인 답을 유지하며 채점하면 재생이 멈춘다', async ({ page, request }) => {
  const id = await makeDeck(request, '듣기중지', ['apple|사과', 'banana|바나나'])
  // OS 음성 엔진이 없거나 즉시 끝나는 환경에서도 재생 중인 상태로 유지한다.
  await page.addInitScript(() => { window.speechSynthesis.speak = () => {} })
  await page.goto(`/app/listening/${id}`)
  await page.getByRole('button', { name: /시험 시작/ }).click()
  await expect(page.getByText('1번 재생 중')).toBeVisible()
  const spelling = page.getByRole('textbox', { name: '1번 스펠링' })
  await spelling.fill('apple')
  await page.getByRole('button', { name: '재생 중지' }).click()
  await expect(page.locator('.listen-row.playing')).toHaveCount(0)
  await page.getByRole('button', { name: '이 문제 다시 듣기' }).nth(1).click()
  await expect(page.getByText('2번 재생 중')).toBeVisible()
  await expect(spelling).toHaveValue('apple')
  await page.getByRole('button', { name: '채점하기' }).click()
  await expect(page.locator('.cassette.spinning, .listen-row.playing')).toHaveCount(0)
  await expect(spelling).toBeDisabled()
})
