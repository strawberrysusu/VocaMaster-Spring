import { t } from '../i18n'

// 채점 표시 (ADR-068 — ✅·❌ 이모지 대신). ○ = 맞음, × = 틀림. 모양이 달라 색을 못 봐도 구분되고,
// 화면 읽기 프로그램에는 '맞음'·'틀림'으로 읽힌다
export default function Mark({ ok }: { ok: boolean | null | undefined }) {
  return (
    <span className={`mark ${ok ? 'mark-ok' : 'mark-ng'}`} role="img" aria-label={ok ? t('맞음') : t('틀림')}>
      {ok ? '○' : '×'}
    </span>
  )
}
