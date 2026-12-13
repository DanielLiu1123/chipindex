import { describe, expect, it } from 'vitest'

import {
  getSessionPaginationItems,
  readSessionPageQuery,
  sessionPageHref,
} from './session-pagination'

describe('session pagination parameters', () => {
  it.each([
    [1, 20, [1, 2, 3, 4, 5, 6, 'ellipsis', 20]],
    [3, 20, [1, 2, 3, 4, 5, 6, 'ellipsis', 20]],
    [5, 20, [1, 'ellipsis', 3, 4, 5, 6, 7, 'ellipsis', 20]],
    [19, 20, [1, 'ellipsis', 15, 16, 17, 18, 19, 20]],
    [20, 20, [1, 'ellipsis', 15, 16, 17, 18, 19, 20]],
  ])('keeps five interior pages for page %s of %s', (page, total, items) => {
    expect(getSessionPaginationItems(page, total)).toEqual(items)
  })

  it('includes endpoints and a consecutive five-page window at every position', () => {
    for (const total of [8, 20, 100]) {
      for (let page = 1; page <= total; page++) {
        const items = getSessionPaginationItems(page, total)
        const numbers = items.filter((item): item is number => typeof item === 'number')
        expect(numbers).toHaveLength(7)
        expect(numbers).toContain(page)
        expect(numbers[0]).toBe(1)
        expect(numbers.at(-1)).toBe(total)
        expect(numbers).toEqual([...new Set(numbers)].sort((a, b) => a - b))
        const middle = numbers.slice(1, -1)
        expect(middle[4] - middle[0]).toBe(4)
        if (page >= 4 && page <= total - 3) expect(middle[2]).toBe(page)
      }
    }
  })

  it.each([
    [1, [1, 2, 3, 4, 'ellipsis', 1000]],
    [500, [1, 'ellipsis', 499, 500, 501, 'ellipsis', 1000]],
    [1000, [1, 'ellipsis', 997, 998, 999, 1000]],
  ])('clamps a three-page window at page %s', (page, expected) => {
    expect(getSessionPaginationItems(page, 1000, 3)).toEqual(expected)
  })

  it('centers a long pagination range around the current page', () => {
    expect(getSessionPaginationItems(6, 20)).toEqual([
      1,
      'ellipsis',
      4,
      5,
      6,
      7,
      8,
      'ellipsis',
      20,
    ])
  })

  it('shows every page when the total is seven or fewer', () => {
    expect(getSessionPaginationItems(1, 6)).toEqual([1, 2, 3, 4, 5, 6])
  })

  it('keeps a custom page size while navigating between pages', () => {
    expect(sessionPageHref('/groups/g1/sessions', 3, 25))
      .toBe('/groups/g1/sessions?page=3&page_size=25')
  })

  it('always includes the default page and page size', () => {
    expect(sessionPageHref('/groups/g1/sessions', 1, 10))
      .toBe('/groups/g1/sessions?page=1&page_size=10')
  })

  it('accepts omitted defaults and compares the first value against the actual page', () => {
    expect(readSessionPageQuery({}).isCanonical(1, 10)).toBe(true)
    const query = readSessionPageQuery({ page: ['3', '5'], page_size: '10' })
    expect(query.requestedPage).toBe(3)
    expect(query.isCanonical(3, 10)).toBe(true)
    expect(query.isCanonical(2, 10)).toBe(false)
  })

  it('normalizes invalid and excessive numeric input without losing redirect information', () => {
    const invalid = readSessionPageQuery({ page: 'invalid', page_size: '-2' })
    expect(invalid).toMatchObject({ requestedPage: 1, requestedPageSize: 10 })
    expect(invalid.isCanonical(1, 10)).toBe(false)
    const excessive = readSessionPageQuery({ page_size: '500' })
    expect(excessive.requestedPageSize).toBe(100)
    expect(excessive.isCanonical(1, 100)).toBe(false)
  })
})
