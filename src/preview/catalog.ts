import { existsSync, readFileSync } from 'node:fs'
import { basename, relative, resolve } from 'node:path'
import ts from 'typescript'

function discover(path: string) {
  const names = new Map<string, number>()
  let source: string
  try {
    source = readFileSync(path, 'utf8')
  } catch (error) {
    // A rename can land between the glob scan and this read.
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return names
    throw error
  }
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true)
  function add(node: ts.Node, name: string) {
    if (/^[A-Z]/.test(name))
      names.set(name, file.getLineAndCharacterOfPosition(node.getStart()).line + 1)
  }
  for (const item of file.statements) {
    if (ts.isExportDeclaration(item)) {
      if (!item.isTypeOnly && item.exportClause && ts.isNamedExports(item.exportClause))
        for (const spec of item.exportClause.elements)
          if (!spec.isTypeOnly) add(spec, spec.name.text)
      continue
    }
    const mods = ts.canHaveModifiers(item) ? ts.getModifiers(item) : undefined
    if (
      !mods?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) ||
      mods.some(
        (m) => m.kind === ts.SyntaxKind.DefaultKeyword || m.kind === ts.SyntaxKind.DeclareKeyword,
      )
    )
      continue
    if ((ts.isFunctionDeclaration(item) || ts.isClassDeclaration(item)) && item.name)
      add(item, item.name.text)
    if (ts.isVariableStatement(item))
      for (const decl of item.declarationList.declarations) {
        const expr = decl.initializer
        if (
          ts.isIdentifier(decl.name) &&
          expr &&
          (ts.isArrowFunction(expr) ||
            ts.isFunctionExpression(expr) ||
            ts.isCallExpression(expr) ||
            ts.isIdentifier(expr))
        )
          add(decl, decl.name.text)
      }
  }
  return names
}

// Only the development launcher materializes this module, outside the app graph.
export function generateCatalog(root: string, include: readonly string[] = ['**/*.preview.tsx']) {
  const paths = new Set<string>()
  for (const glob of include)
    for (const path of new Bun.Glob(glob).scanSync({
      cwd: root,
      absolute: true,
      onlyFiles: true,
    })) {
      const parts = relative(root, path).split('/')
      if (
        !parts.some(
          (part) =>
            (part.startsWith('.') && part !== '..') ||
            ['node_modules', 'dist', 'build', 'coverage', 'generated'].includes(part),
        )
      )
        paths.add(resolve(path))
    }
  const sources = new Map<string, string>()
  const entries = []
  for (const path of [...paths].sort()) {
    const source = relative(root, path)
    const groupId = source.replace(/\.preview\.tsx$/, '')
    for (const [exportName, line] of discover(path)) {
      sources.set(source, path)
      const entry = {
        id: groupId + '#' + exportName,
        groupId,
        group: basename(groupId),
        source,
        line,
        exportName,
        name: exportName.replace(/([a-z0-9])([A-Z])/g, '$1 $2'),
      }
      entries.push(
        '{...' + JSON.stringify(entry) + ',load:()=>import(' + JSON.stringify(path) + ')}',
      )
    }
  }
  const setup = resolve(root, 'preview.setup.tsx')
  const contents =
    (existsSync(setup)
      ? 'export {default as Setup} from ' + JSON.stringify(setup)
      : 'export {Fragment as Setup} from "react"') +
    '\nexport const previews=[' +
    entries.join(',\n') +
    ']\n'
  return { contents, sources }
}
