import { expect, test } from 'vitest'
import { lintBaseline, lintWithPlugin } from '../support/biome'

const plugin = 'no-class-name-assertions'
const screens = 'apps/desktop/src/renderer/src/screens/calendar'

test('reports a component test that asserts on class names', () => {
  const { reported } = lintWithPlugin(plugin, {
    [`${screens}/A.test.tsx`]: [
      "expect(title).toHaveClass('line-through')",
      "expect(title).not.toHaveClass('opacity-60')",
      "document.getElementsByClassName('event-span')",
      "expect(title.className).toContain('x')",
      "expect(title.classList.contains('x')).toBe(true)",
      '',
    ].join('\n'),
  })
  expect(reported).toEqual(Array(5).fill(`${screens}/A.test.tsx`))
})

test('passes assertions on roles, names and states, and class names outside tests', () => {
  const { reported } = lintWithPlugin(plugin, {
    [`${screens}/A.test.tsx`]: [
      "expect(screen.getByRole('checkbox', { name: 'Done' })).toBeChecked()",
      "expect(cell).toHaveAttribute('aria-selected', 'true')",
      '',
    ].join('\n'),
    [`${screens}/A.tsx`]: 'export const a = (el: HTMLElement) => el.className\n',
  })
  expect(reported).toEqual([])
})

test('every file of its baseline still breaks it', () => {
  const { reported, baseline } = lintBaseline(plugin)
  expect(new Set(reported)).toEqual(new Set(baseline))
})
