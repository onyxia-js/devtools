import { readFileSync } from 'node:fs'
import { isAbsolute, relative, sep } from 'node:path'
import ts from 'typescript'

const defaultSource = /(?:^|\/)styled-system\/css(?:\/index)?(?:\.[cm]?[jt]s)?$/
const sourceFiles = /\.(?:[cm]?[jt]s|[jt]sx)$/
const printer = ts.createPrinter({ removeComments: true })

function wrapCssCalls(path: string, localPath: string, source: string) {
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true)
  const bindings = new Map<ts.Node, 'namespace' | 'named'>()

  for (const statement of file.statements) {
    if (
      !ts.isImportDeclaration(statement) ||
      !ts.isStringLiteral(statement.moduleSpecifier) ||
      !defaultSource.test(statement.moduleSpecifier.text)
    ) {
      continue
    }

    const clause = statement.importClause
    const imports = clause?.namedBindings

    if (!imports || clause.isTypeOnly) {
      continue
    }

    if (ts.isNamespaceImport(imports)) {
      bindings.set(imports, 'namespace')
    } else {
      for (const item of imports.elements) {
        if (!item.isTypeOnly && (item.propertyName ?? item.name).text === 'css') {
          bindings.set(item, 'named')
        }
      }
    }
  }

  if (!bindings.size) {
    return
  }

  // Bind this file to distinguish imports from shadowed locals, without resolving
  // dependencies or loading a project-wide TypeScript program for each module.
  const program = ts.createProgram(
    [path],
    { noLib: true, noResolve: true },
    {
      ...ts.createCompilerHost({}),
      getSourceFile: (name) => (name === path ? file : undefined),
    },
  )

  const checker = program.getTypeChecker()
  let helper = '__onyxiaRecordStyle'

  while (source.includes(helper)) {
    helper += '_'
  }

  const inserts: { at: number; text: string }[] = []

  function isImportedCss(expression: ts.Expression) {
    if (ts.isIdentifier(expression)) {
      const declaration = checker.getSymbolAtLocation(expression)?.declarations?.[0]

      return declaration && bindings.get(declaration) === 'named'
    }

    if (
      ts.isPropertyAccessExpression(expression) &&
      expression.name.text === 'css' &&
      ts.isIdentifier(expression.expression)
    ) {
      const declaration = checker.getSymbolAtLocation(expression.expression)?.declarations?.[0]

      return declaration && bindings.get(declaration) === 'namespace'
    }

    return false
  }

  function visit(node: ts.Node) {
    if (ts.isCallExpression(node) && isImportedCss(node.expression)) {
      const start = node.getStart(file)
      const { line, character } = file.getLineAndCharacterOfPosition(start)
      const location = `${localPath.split(sep).join('/')}:${line + 1}:${character + 1}`
      const printed = printer.printNode(ts.EmitHint.Expression, node, file)
      const authored = printed.length > 1024 ? `${printed.slice(0, 1023)}…` : printed

      inserts.push(
        { at: start, text: `${helper}(` },
        {
          at: node.end,
          text: `,${JSON.stringify(location)},${JSON.stringify(authored)})`,
        },
      )
    }

    ts.forEachChild(node, visit)
  }

  visit(file)
  if (!inserts.length) {
    return
  }

  let code = ''
  let cursor = 0

  for (const { at, text } of inserts.sort((left, right) => left.at - right.at)) {
    code += source.slice(cursor, at) + text
    cursor = at
  }

  return `${code}${source.slice(cursor)}\nimport { recordDevtoolsStyle as ${helper} } from "@onyxia-js/devtools/bridge";\n`
}

/** Contributes the Styles panel and Panda CSS instrumentation to DevTools. */
export const devtoolsModule: import('../index.js').DevtoolsModule = {
  tabs: new URL('./tabs.js', import.meta.url),
  setup(build, root) {
    build.onLoad({ filter: sourceFiles }, ({ path }) => {
      const localPath = relative(root, path)

      if (
        isAbsolute(localPath) ||
        localPath === '..' ||
        localPath.startsWith(`..${sep}`) ||
        localPath.split(sep).includes('node_modules')
      ) {
        return
      }

      const source = readFileSync(path, 'utf8')
      const contents = wrapCssCalls(path, localPath, source)

      if (contents === undefined) {
        return
      }

      const loader = path.endsWith('.tsx')
        ? 'tsx'
        : path.endsWith('.jsx')
          ? 'jsx'
          : path.endsWith('ts')
            ? 'ts'
            : 'js'

      return { contents, loader }
    })
  },
}
