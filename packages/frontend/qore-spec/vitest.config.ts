import { defineConfig } from 'vitest/config'
import { createRequire } from 'node:module'
import path from 'node:path'

const req = createRequire(import.meta.url)
const target = process.env.QORE_TARGET || 'solid'

const alias: Record<string, string> = {
  '@xmcore/qore-vite': path.resolve(import.meta.dirname, '../../toolchain/qore-vite/src/index.ts'),
  '@xmcore/qore-signals': path.resolve(import.meta.dirname, '../qore-signals/src/index.ts'),
  '@xmcore/qore-core': path.resolve(import.meta.dirname, '../qore-core/src/index.ts'),
  '@xmcore/qore-canvas': path.resolve(import.meta.dirname, '../qore-canvas/src/index.ts'),
  '@xmcore/qore-mini': path.resolve(import.meta.dirname, '../qore-mini/src/index.ts'),
  '@xmcore/qore-dom': path.resolve(import.meta.dirname, '../qore-dom/src/index.ts'),
  '@xmcore/qore-router': path.resolve(import.meta.dirname, '../qore-router/src/index.ts'),
  '@xmcore/qore': path.resolve(import.meta.dirname, '../qore/src/index.ts'),
  ...(target === 'qore'
    ? {
        'solid-js/web': path.resolve(import.meta.dirname, '../qore-dom/src/index.ts'),
        'solid-js': path.resolve(import.meta.dirname, '../qore-signals/src/index.ts'),
        '@solidjs/signals': path.resolve(import.meta.dirname, '../qore-signals/src/index.ts'),
        '@solidjs/web': path.resolve(import.meta.dirname, '../qore-dom/src/index.ts'),
      }
    : {
        'solid-js': path.join(
          path.dirname(req.resolve('solid-js/package.json')),
          'dist/solid.dev.js',
        ),
      }),
}

export default defineConfig({
  resolve: {
    conditions: ['browser', 'development'],
    alias,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
