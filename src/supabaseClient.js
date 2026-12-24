import { createClient } from '@supabase/supabase-js'

// O Vite injeta as variaveis do .env.local em import.meta.env
// (apenas as que comecam com VITE_ ficam disponiveis no frontend).
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseKey = import.meta.env.VITE_SUPABASE_KEY

// Aviso util durante o desenvolvimento caso o .env.local nao esteja preenchido.
if (!supabaseUrl || !supabaseKey) {
  console.warn(
    '[supabase] VITE_SUPABASE_URL ou VITE_SUPABASE_KEY nao definidas. ' +
      'Preencha o arquivo .env.local.'
  )
}

// Mesmo nome que o Supabase ja usa por padrao (nao muda: mudar deslogaria todo mundo).
const CHAVE_SESSAO = `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`

// Login guardado neste aparelho, mesmo vencido. Sem internet o Supabase nao consegue renovar e responde
// "sem sessao", mas o login continua aqui; so some quando a pessoa sai ou o servidor recusa de verdade.
export const sessaoGuardada = () => {
  try {
    const s = JSON.parse(localStorage.getItem(CHAVE_SESSAO) || 'null')
    return s?.user?.id && s.refresh_token ? s : null
  } catch { return null }
}
export const apagarSessaoGuardada = () => { try { localStorage.removeItem(CHAVE_SESSAO) } catch { /* sem storage */ } }

// Consultas ao banco:
// - Com o login guardado mas sem renovar, o Supabase consultaria como "anonimo": o banco responde vazio, sem
//   erro, e o app entenderia "acesso removido" ou "nenhum aparelho". Aqui isso vira falha de rede, que e o que e.
// - Leitura tem limite de tempo, para nada ficar girando numa rede sem internet. Gravacao nao tem.
const buscar = (url, op = {}) => {
  if (String(url).includes('/rest/v1/')) {
    if (new Headers(op.headers).get('Authorization') === `Bearer ${supabaseKey}` && sessaoGuardada()) return Promise.reject(new TypeError('sem internet para renovar o login'))
    if (!op.signal && (op.method || 'GET') === 'GET') return fetch(url, { ...op, signal: AbortSignal.timeout?.(12000) })
  }
  // Renovar o login: sem limite, um pedido perdido numa rede "muda" travaria todas as consultas ate fechar o app.
  // Repetir e seguro: se a resposta se perdeu, o Supabase aceita de novo o codigo anterior.
  if (String(url).includes('grant_type=refresh_token')) return fetch(url, { ...op, signal: AbortSignal.timeout?.(15000) })
  return fetch(url, op)
}

// Cliente unico do Supabase, reutilizado em todo o app.
export const supabase = createClient(supabaseUrl, supabaseKey, { auth: { storageKey: CHAVE_SESSAO }, global: { fetch: buscar } })
