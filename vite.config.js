import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { relative, resolve } from 'node:path'

// Número único desta publicação (muda a cada build). O app compara com o
// version.json publicado para saber quando existe versão nova.
const BUILD_ID = String(Date.now())

// https://vite.dev/config/
export default defineConfig({
  // 'base' relativo garante que os assets carreguem corretamente no GitHub Pages
  base: './',
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'gravar-version-json',
      apply: 'build',
      closeBundle() {
        // Diz ao service worker quais arquivos guardar para abrir sem internet.
        const arquivos = readdirSync(resolve('dist'), { recursive: true, withFileTypes: true })
          .filter((f) => f.isFile())
          .map((f) => relative(resolve('dist'), resolve(f.parentPath ?? f.path, f.name)).replaceAll('\\', '/'))
          .filter((f) => !['sw.js', 'version.json'].includes(f) && !f.startsWith('metas/')) // metas/ é outro app, com o sw dele
        const sw = readFileSync(resolve('dist/sw.js'), 'utf8')
        const pronto = sw.replace('const VERSAO = "dev"', `const VERSAO = "${BUILD_ID}"`).replace('const ARQUIVOS = []', `const ARQUIVOS = ${JSON.stringify(arquivos)}`)
        if (!pronto.includes(BUILD_ID) || !pronto.includes('"index.html"')) throw new Error('sw.js sem a lista de arquivos')
        writeFileSync(resolve('dist/sw.js'), pronto)
        writeFileSync(resolve('dist/version.json'), JSON.stringify({ id: BUILD_ID }))
      },
    },
  ],
})
