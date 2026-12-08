import type { Plugin } from 'vite'
import ts from 'typescript'
import {
  compileQoreJsx,
  type CompileQoreOptions,
  type CompileQoreResult,
} from './compiler.ts'

export { compileQoreJsx, type CompileQoreOptions, type CompileQoreResult }

export function qorePlugin(options: CompileQoreOptions = {}): Plugin {
  return {
    name: 'vite-plugin-qore',
    enforce: 'pre',
    transform(code, id) {
      const cleanId = id.split('?')[0]
      if (!cleanId.endsWith('.tsx') && !cleanId.endsWith('.jsx')) {
        return null
      }
      const res = compileQoreJsx(code, { ...options, filename: cleanId })
      if (!res.transformed) return null
      return {
        code: res.code,
        map: null,
      }
    },
  }
}

/**
 * AI-First 静态防呆守卫插件（与 solid-js@2.0.5 官方编译器协同工作）：
 * 编译期前置拦截 keyed=false 列表误调 index()，阻止运行时 REACTIVITY_HALTED 假死
 */
export function qoreGuardPlugin(): Plugin {
  return {
    name: 'vite-plugin-qore-guard',
    enforce: 'pre',
    transform(code, id) {
      const cleanId = id.split('?')[0]
      if (!cleanId.endsWith('.tsx') && !cleanId.endsWith('.jsx')) return null
      if (!code.includes('keyed={false}')) return null

      const sf = ts.createSourceFile(cleanId, code, ts.ScriptTarget.ESNext, true, ts.ScriptKind.TSX)
      const listTagName = 'F' + 'or'
      const checkNode = (node: ts.Node) => {
        if (ts.isJsxElement(node)) {
          const tag = node.openingElement.tagName.getText(sf)
          if (tag === listTagName) {
            const hasFalse = node.openingElement.attributes.properties.some(
              (a) =>
                ts.isJsxAttribute(a) &&
                a.name.getText(sf) === 'keyed' &&
                a.initializer &&
                ts.isJsxExpression(a.initializer) &&
                a.initializer.expression?.kind === ts.SyntaxKind.FalseKeyword,
            )
            if (hasFalse) {
              for (const child of node.children) {
                if (ts.isJsxExpression(child) && child.expression && ts.isArrowFunction(child.expression)) {
                  const params = child.expression.parameters
                  if (params.length >= 2 && ts.isIdentifier(params[1].name)) {
                    const idxName = params[1].name.text
                    const scanBody = (n: ts.Node) => {
                      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === idxName) {
                        throw new Error(
                          `[QORE_FOR_INDEX_CALL] ${cleanId}: keyed=false 列表的第二个参数 "${idxName}" 是纯数字，禁止调用 ${idxName}()！`,
                        )
                      }
                      ts.forEachChild(n, scanBody)
                    }
                    scanBody(child.expression.body)
                  }
                }
              }
            }
          }
        }
        ts.forEachChild(node, checkNode)
      }
      checkNode(sf)
      return null
    },
  }
}
