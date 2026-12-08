import ts from 'typescript'
import { compileRefHandler } from './refHelper.ts'

export interface CompileQoreOptions {
  filename?: string
  runtimeModule?: string
  signalsModule?: string
  emitJs?: boolean
}

export interface CompileQoreResult {
  code: string
  transformed: boolean
}

function getTagName(node: ts.JsxTagNameExpression): string {
  if (ts.isIdentifier(node)) return node.text
  if (ts.isPropertyAccessExpression(node)) return node.getText()
  return node.getText()
}

function isComponentTag(tag: string): boolean {
  return /^[A-Z]/.test(tag) || tag.includes('.')
}

function checkForNonKeyedIndexCall(
  node: ts.JsxOpeningLikeElement,
  children: readonly ts.JsxChild[],
  filename: string,
): void {
  const tag = getTagName(node.tagName)
  if (tag !== 'F' + 'or') return

  let isNonKeyed = false
  for (const attr of node.attributes.properties) {
    if (
      ts.isJsxAttribute(attr) &&
      attr.name.getText() === 'keyed' &&
      attr.initializer &&
      ts.isJsxExpression(attr.initializer) &&
      attr.initializer.expression?.kind === ts.SyntaxKind.FalseKeyword
    ) {
      isNonKeyed = true
    }
  }
  if (!isNonKeyed) return

  for (const child of children) {
    if (ts.isJsxExpression(child) && child.expression && ts.isArrowFunction(child.expression)) {
      const params = child.expression.parameters
      if (params.length >= 2 && ts.isIdentifier(params[1].name)) {
        const indexName = params[1].name.text
        const visit = (n: ts.Node) => {
          if (
            ts.isCallExpression(n) &&
            ts.isIdentifier(n.expression) &&
            n.expression.text === indexName
          ) {
            throw new Error(
              `[QORE_FOR_INDEX_CALL] ${filename}: keyed=false 列表的第二个参数 "${indexName}" 是纯数字，禁止调用 ${indexName}()！`,
            )
          }
          ts.forEachChild(n, visit)
        }
        visit(child.expression.body)
      }
    }
  }
}

export function compileQoreJsx(
  source: string,
  options: CompileQoreOptions = {},
): CompileQoreResult {
  const filename = options.filename ?? 'module.tsx'
  const runtimeMod = options.runtimeModule ?? '@xmcore/qore-dom'
  const signalsMod = options.signalsModule ?? '@xmcore/qore-signals'

  if (!filename.endsWith('.tsx') && !filename.endsWith('.jsx')) {
    return { code: source, transformed: false }
  }

  // Step 1: 先剥离 TS 类型与注释，产出标准 JS+JSX（彻底避免类型注解导致的换行歧义）
  const stripped = ts.transpileModule(source, {
    fileName: filename,
    compilerOptions: {
      target: ts.ScriptTarget.ESNext,
      module: ts.ModuleKind.ESNext,
      jsx: ts.JsxEmit.Preserve,
      removeComments: true,
      verbatimModuleSyntax: false,
    },
  }).outputText

  const sf = ts.createSourceFile(
    filename.replace(/\.tsx$/, '.jsx'),
    stripped,
    ts.ScriptTarget.ESNext,
    true,
    ts.ScriptKind.JSX,
  )
  let hasJsx = false
  let elCounter = 0

  const printer = ts.createPrinter({ newLine: ts.NewLineKind.LineFeed, removeComments: true })

  function parseExpr(code: string): ts.Expression {
    const tmp = ts.createSourceFile(
      '__qore_expr.js',
      `(${code})`,
      ts.ScriptTarget.ESNext,
      false,
      ts.ScriptKind.JS,
    )
    const stmt = tmp.statements[0]
    if (!stmt || !ts.isExpressionStatement(stmt)) {
      throw new Error(`[QORE_COMPILER] 无法解析表达式: ${code}`)
    }
    return stmt.expression
  }

  function printExpr(expr: ts.Expression): string {
    return printer.printNode(ts.EmitHint.Expression, expr, sf)
  }

  function visitNode<T extends ts.Node>(node: T, inSvg = false): T {
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node)) {
      return transformJsx(node, inSvg) as unknown as T
    }
    return ts.visitEachChild(node, (child) => visitNode(child, inSvg), undefined)
  }

  function transformChild(child: ts.JsxChild, inSvg = false, wrapExprAsThunk = true): string | null {
    if (ts.isJsxText(child)) {
      const text = child.text.replace(/\s+/g, ' ')
      if (!text.trim()) return null
      return JSON.stringify(text)
    }
    if (ts.isJsxExpression(child)) {
      if (!child.expression) return null
      const expr = visitNode(child.expression, inSvg)
      if (ts.isStringLiteral(expr) || ts.isNumericLiteral(expr)) {
        return printExpr(expr)
      }
      if (ts.isArrowFunction(expr) || ts.isFunctionExpression(expr)) {
        return printExpr(expr)
      }
      return wrapExprAsThunk ? `() => (${printExpr(expr)})` : `(${printExpr(expr)})`
    }
    if (ts.isJsxElement(child) || ts.isJsxSelfClosingElement(child) || ts.isJsxFragment(child)) {
      return printExpr(transformJsx(child, inSvg))
    }
    return null
  }

  function buildComponentProps(attrs: ts.JsxAttributes, children: readonly ts.JsxChild[]): string {
    const propsParts: string[] = []
    for (const attr of attrs.properties) {
      if (ts.isJsxSpreadAttribute(attr)) {
        propsParts.push(`...(${printExpr(visitNode(attr.expression))})`)
      } else if (ts.isJsxAttribute(attr)) {
        const key = attr.name.getText(sf)
        if (!attr.initializer) {
          propsParts.push(`${JSON.stringify(key)}: true`)
        } else if (ts.isStringLiteral(attr.initializer)) {
          propsParts.push(`${JSON.stringify(key)}: ${JSON.stringify(attr.initializer.text)}`)
        } else if (ts.isJsxExpression(attr.initializer) && attr.initializer.expression) {
          const expr = visitNode(attr.initializer.expression)
          const code = printExpr(expr)
          if (key === 'ref') {
            propsParts.push(`"ref": ${compileRefHandler(sf, expr, code)}`)
          } else if (
            key.startsWith('on') ||
            ts.isArrowFunction(expr) ||
            ts.isFunctionExpression(expr) ||
            ts.isLiteralExpression(expr)
          ) {
            propsParts.push(`${JSON.stringify(key)}: ${code}`)
          } else {
            propsParts.push(`get ${JSON.stringify(key)}() { return (${code}); }`)
          }
        }
      }
    }

    const childExprs = children
      .map((c) => transformChild(c, false, false))
      .filter((x): x is string => x !== null)
    if (childExprs.length === 1) {
      propsParts.push(`get children() { return (${childExprs[0]}); }`)
    } else if (childExprs.length > 1) {
      propsParts.push(`get children() { return [${childExprs.join(', ')}]; }`)
    }

    return `{ ${propsParts.join(', ')} }`
  }

  function transformJsx(
    node: ts.JsxElement | ts.JsxSelfClosingElement | ts.JsxFragment,
    inSvg = false,
  ): ts.Expression {
    hasJsx = true
    if (ts.isJsxFragment(node)) {
      const items = node.children
        .map((c) => transformChild(c, inSvg))
        .filter((x): x is string => x !== null)
      return parseExpr(`[${items.join(', ')}]`)
    }

    const opening = ts.isJsxElement(node) ? node.openingElement : node
    const children = ts.isJsxElement(node) ? node.children : []
    checkForNonKeyedIndexCall(opening, children, filename)

    const tag = getTagName(opening.tagName)
    if (isComponentTag(tag)) {
      const propsCode = buildComponentProps(opening.attributes, children)
      return parseExpr(`_$createComponent(${tag}, ${propsCode})`)
    }

    const isSvg = inSvg || tag === 'svg'
    const childInSvg = tag === 'foreignObject' ? false : isSvg
    const varName = `_el$${++elCounter}`
    const stmts: string[] = [
      isSvg
        ? `const ${varName} = _$createElement(${JSON.stringify(tag)}, true)`
        : `const ${varName} = _$createElement(${JSON.stringify(tag)})`,
    ]

    for (const attr of opening.attributes.properties) {
      if (ts.isJsxSpreadAttribute(attr)) {
        stmts.push(`_$spread(${varName}, ${printExpr(visitNode(attr.expression))})`)
      } else if (ts.isJsxAttribute(attr)) {
        const key = attr.name.getText(sf)
        if (!attr.initializer) {
          stmts.push(`_$setAttribute(${varName}, ${JSON.stringify(key)}, true)`)
        } else if (ts.isStringLiteral(attr.initializer)) {
          stmts.push(
            `_$setAttribute(${varName}, ${JSON.stringify(key)}, ${JSON.stringify(attr.initializer.text)})`,
          )
        } else if (ts.isJsxExpression(attr.initializer) && attr.initializer.expression) {
          const expr = visitNode(attr.initializer.expression)
          const code = printExpr(expr)
          if (key === 'ref') {
            stmts.push(`_$setAttribute(${varName}, "ref", ${compileRefHandler(sf, expr, code)})`)
          } else if (key.startsWith('on') || ts.isLiteralExpression(expr)) {
            stmts.push(`_$setAttribute(${varName}, ${JSON.stringify(key)}, ${code})`)
          } else {
            stmts.push(
              `_$effect(() => (${code}), (_v) => _$setAttribute(${varName}, ${JSON.stringify(key)}, _v))`,
            )
          }
        }
      }
    }

    const validChildren = children
      .map((c) => transformChild(c, childInSvg))
      .filter((x): x is string => x !== null)

    if (validChildren.length <= 1) {
      for (const childCode of validChildren) {
        stmts.push(`_$insert(${varName}, ${childCode})`)
      }
    } else {
      for (const childCode of validChildren) {
        const isStaticText = childCode.startsWith('"')
        if (isStaticText) {
          stmts.push(`_$insert(${varName}, ${childCode})`)
        } else {
          const markerVar = `_m$${++elCounter}`
          stmts.push(`const ${markerVar} = ${varName}.appendChild(document.createTextNode(""))`)
          stmts.push(`_$insert(${varName}, ${childCode}, ${markerVar})`)
        }
      }
    }

    stmts.push(`return ${varName}`)
    return parseExpr(`(() => { ${stmts.join('; ')}; })()`)
  }

  const transformedSf = visitNode(sf)
  if (!hasJsx) {
    return { code: stripped, transformed: true }
  }

  const header =
    `import { createElement as _$createElement, setAttribute as _$setAttribute, spread as _$spread, insert as _$insert, createComponent as _$createComponent } from ${JSON.stringify(runtimeMod)};\n` +
    `import { createEffect as _$effect } from ${JSON.stringify(signalsMod)};\n`

  return {
    code: header + printer.printFile(transformedSf),
    transformed: true,
  }
}
