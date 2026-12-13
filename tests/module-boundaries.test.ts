import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, normalize, sep } from 'node:path'
import { parse } from '@babel/parser'
import { traverseFast } from '@babel/types'
import { expect, it } from 'vitest'

// Production dependencies only. Integration tests intentionally compose multiple domains.
const dependencies: Record<string, string[]> = {
  shared: [],
  auth: [],
  chips: [],
  groups: ['chips'],
  sessions: ['auth', 'chips', 'groups'],
  leaderboard: ['chips', 'groups', 'sessions'],
  players: ['chips', 'groups', 'sessions'],
  navigation: ['auth', 'groups', 'sessions'],
}

function domain(path: string) {
  const [root, name] = path.split(sep)
  return root === 'features' ? name : root
}

function imports(file: string) {
  const ast = parse(readFileSync(file, 'utf8'), {
    sourceType: 'module',
    plugins: file.endsWith('.tsx') ? ['typescript', 'jsx'] : ['typescript'],
    createImportExpressions: true,
  })
  const paths: string[] = []
  traverseFast(ast, node => {
    switch (node.type) {
      case 'ImportDeclaration':
      case 'ExportAllDeclaration':
      case 'ExportNamedDeclaration':
      case 'ImportExpression':
        if (node.source?.type === 'StringLiteral') paths.push(node.source.value)
    }
  })
  return paths
}

it('keeps shared independent and feature imports within their declared boundaries', () => {
  const violations: string[] = []
  for (const root of ['features', 'shared']) {
    for (const entry of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
      if (!/\.tsx?$/.test(entry) || /\.test\.tsx?$/.test(entry)) continue
      const file = join(root, entry)
      const owner = domain(file)
      const allowed = dependencies[owner]
      expect(allowed, file).toBeDefined()
      for (const fileName of imports(file)) {
        if (!fileName.startsWith('.') && !fileName.startsWith('@/')) continue
        const target = domain(fileName.startsWith('@/') ? normalize(fileName.slice(2)) : join(dirname(file), fileName))
        if (target !== owner && target !== 'shared' && !allowed.includes(target)) {
          violations.push(`${file} imports ${fileName}`)
        }
      }
    }
  }
  expect(violations).toEqual([])
})
