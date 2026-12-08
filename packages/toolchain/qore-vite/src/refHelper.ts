import ts from 'typescript'

function hasMutableVarBinding(sf: ts.SourceFile, name: string): boolean {
  let found = false
  const scan = (n: ts.Node): void => {
    if (found) return
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.name.text === name) {
      const list = n.parent
      if (ts.isVariableDeclarationList(list) && !(list.flags & ts.NodeFlags.Const)) {
        found = true
        return
      }
    }
    ts.forEachChild(n, scan)
  }
  scan(sf)
  return found
}

export function compileRefHandler(sf: ts.SourceFile, expr: ts.Expression, code: string): string {
  const canAssign =
    ts.isPropertyAccessExpression(expr) ||
    ts.isElementAccessExpression(expr) ||
    (ts.isIdentifier(expr) && hasMutableVarBinding(sf, expr.text))
  if (canAssign) {
    return `(_el) => { const _r = ${code}; if (typeof _r === "function") _r(_el); else try { ${code} = _el; } catch {} }`
  }
  if (ts.isIdentifier(expr)) {
    return `(_el) => { const _r = ${code}; if (typeof _r === "function") _r(_el); }`
  }
  return code
}
