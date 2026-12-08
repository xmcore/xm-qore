import fs from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'

const ROOT = path.resolve(__dirname, '../../../..')
const PRODUCTS_DIR = path.join(ROOT, 'products')
const FORBIDDEN_DEPS = ['solid-js', '@solidjs/web', '@solidjs/signals', '@solidjs/router', '@solidjs/vite-plugin']
const FORBIDDEN_IMPORT_RE = /from\s+['"](?:solid-js(?:\/(?:web|store))?|@solidjs\/(?:web|signals|router))['"]/

function walkTsFiles(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'target') continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walkTsFiles(full, out)
    else if (entry.isFile() && /\.(ts|tsx|mts|cts)$/.test(entry.name)) out.push(full)
  }
  return out
}

describe('Qore Gate · 纯净 Qore 产品禁止回流 solid-js 依赖与导入', () => {
  it('所有 jsxImportSource=@xmcore/qore 的产品零 solid-js 依赖与导入', () => {
    const pureProducts: string[] = []
    for (const entry of fs.readdirSync(PRODUCTS_DIR, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const base = path.join(PRODUCTS_DIR, entry.name)
      for (const candidate of [base, path.join(base, 'frontend')]) {
        const tsFile = path.join(candidate, 'tsconfig.json')
        const pkgFile = path.join(candidate, 'package.json')
        if (!fs.existsSync(tsFile) || !fs.existsSync(pkgFile)) continue
        const tsRaw = fs.readFileSync(tsFile, 'utf8')
        if (!/"jsxImportSource"\s*:\s*"@xm\/qore"/.test(tsRaw)) continue

        pureProducts.push(path.relative(ROOT, candidate))
        const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'))
        const allDeps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) }
        for (const dep of FORBIDDEN_DEPS) {
          expect(dep in allDeps, `${candidate} package.json 禁止包含 ${dep}`).toBe(false)
        }
        for (const file of walkTsFiles(path.join(candidate, 'src'))) {
          const content = fs.readFileSync(file, 'utf8')
          expect(FORBIDDEN_IMPORT_RE.test(content), `${file} 禁止再导入 solid-js / @solidjs/*`).toBe(false)
        }
      }
    }
    expect(pureProducts.length).toBeGreaterThan(0)
  })
})
