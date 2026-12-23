import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// O padrão é o modo noturno (já vem no index.html). Só quem escolheu o "Modo claro" no menu fica no claro.
try {
  if (localStorage.getItem('tema') === 'light') {
    document.documentElement.dataset.theme = 'light'
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#1f5c39')
  }
} catch { /* sem storage: fica no modo noturno */ }

// Toque em qualquer botão: vibração curtinha (Android; o iPhone não permite vibrar pelo navegador).
document.addEventListener('click', (e) => {
  const b = e.target instanceof Element && e.target.closest('button, [role="button"], a[href], input[type="checkbox"], label')
  if (b && !b.disabled) { try { navigator.vibrate?.(10) } catch { /* sem vibração */ } }
}, true)

// Tela "estreita" (celular com zoom de tela ou fonte grande): o app é montado com 360 px de largura
// e o próprio navegador reduz para caber, em vez de apertar e quebrar os cartões. Pelo viewport (e não
// por CSS zoom) para os popups, a rolagem e o arrastar continuarem com as medidas certas.
if (window.innerWidth < 360) document.querySelector('meta[name="viewport"]')?.setAttribute('content', 'width=360')

// Registra o service worker (necessário para "Instalar app"); só no site publicado.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js')
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
