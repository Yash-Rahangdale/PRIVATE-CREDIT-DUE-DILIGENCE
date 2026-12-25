import { describe, it, expect } from 'vitest'
import { matchScore, findContradiction } from './match'

describe('legal matching', () => {
  it('ignores legal suffixes', () => expect(matchScore('Acme Steel, Inc.', 'ACME STEEL LLC')).toBe(1))
  it('scores a different company low', () => expect(matchScore('Acme Steel', 'Apex Foods')).toBe(0))
  it('finds a denial', () =>
    expect(findContradiction('lawsuit', [{ field: 'legal', value: 'No pending litigation', context: '' }])).toContain('No pending'))
  it('ignores a disclosure', () =>
    expect(findContradiction('lawsuit', [{ field: 'legal', value: 'One lawsuit is pending', context: '' }])).toBeNull())
})
