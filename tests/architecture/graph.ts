import { readFileSync, readdirSync } from 'node:fs'
import { join, posix, sep } from 'node:path'
import { parse } from '@babel/parser'
import { traverseFast, type Node } from '@babel/types'

function moduleSpecifier(node: Node) {
  switch (node.type) {
    case 'ImportDeclaration':
    case 'ExportAllDeclaration':
    case 'ExportNamedDeclaration':
    case 'ImportExpression':
      return node.source
    case 'TSImportType':
      return node.argument
    case 'TSExternalModuleReference':
      return node.expression
    case 'CallExpression':
      if (node.callee.type === 'Identifier' && node.callee.name === 'require') return node.arguments[0]
  }
}

export function inspect(file: string, source: string) {
  const ast = parse(source, {
    sourceType: 'module',
    plugins: file.endsWith('.tsx') ? ['typescript', 'jsx'] : ['typescript'],
    createImportExpressions: true,
  })
  const paths: string[] = []
  traverseFast(ast, node => {
    const ref = moduleSpecifier(node)
    if (ref?.type === 'StringLiteral') paths.push(ref.value)
    if (ref?.type === 'TemplateLiteral' && ref.expressions.length === 0) {
      const value = ref.quasis[0].value.cooked
      if (value != null) paths.push(value)
    }
  })
  const client = ast.program.directives.some(d => d.value.value === 'use client')
  const serverOnly = ast.program.body.some(node =>
    node.type === 'ImportDeclaration' && node.source.value === 'server-only' &&
    node.importKind !== 'type' && node.specifiers.length === 0
  )
  return { client, serverOnly, paths }
}

// Normalize repository paths once so the same rules run on Windows and Unix.
export function resolveLocal(file: string, path: string) {
  if (path.startsWith('@/')) return posix.normalize(path.slice(2))
  if (path.startsWith('.')) return posix.join(posix.dirname(file), path)
}

export const modules = new Map<string, ReturnType<typeof inspect>>()
for (const entry of readdirSync('src', { recursive: true, encoding: 'utf8' })) {
  if (!/\.tsx?$/.test(entry) || /\.test\.tsx?$/.test(entry)) continue
  const file = entry.split(sep).join('/')
  modules.set(file, inspect(file, readFileSync(join('src', entry), 'utf8')))
}

export function edges(file: string, graph = modules) {
  const result: string[] = []
  for (const path of graph.get(file)!.paths) {
    const local = resolveLocal(file, path)
    if (!local) continue
    const stem = local.replace(/\.jsx?$/, '')
    const target = [stem, stem + '.ts', stem + '.tsx', stem + '/index.ts', stem + '/index.tsx']
      .find(candidate => graph.has(candidate))
    if (target) result.push(target)
  }
  return result
}
