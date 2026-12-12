import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './styles/paper.css'
import './styles/deck-paper.css'
import './styles/study-paper.css'
import './styles/practice-paper.css'
import { applySettings } from './lib/settings'

applySettings()   // 카드 배경과 모션, 덱 열 수를 첫 렌더 전에 적용한다
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
