import { expect, it } from 'vitest'
import { edges, modules } from './graph'

function cycles(files: Iterable<string>, dependencies: (file: string) => string[]) {
  const done = new Set<string>()
  const stack: string[] = []
  const errors: string[] = []

  function visit(file: string) {
    if (done.has(file)) return
    const index = stack.indexOf(file)
    if (index !== -1) {
      errors.push([...stack.slice(index), file].join(' -> '))
      return
    }
    stack.push(file)
    dependencies(file).forEach(visit)
    stack.pop()
    done.add(file)
  }

  for (const file of files) visit(file)
  return errors
}

it('reports the path through a cycle', () => {
  expect(cycles(['a'], file => file === 'a' ? ['b'] : ['a'])).toEqual(['a -> b -> a'])
})

it('keeps application imports acyclic, including types and lazy imports', () => {
  expect(cycles(modules.keys(), edges)).toEqual([])
})
