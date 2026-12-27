/** The empty day under the objects; jsdom lays nothing out, so it is given 24 rows of 40px. */
export function emptyDay(container: HTMLElement, date: string): HTMLElement {
  const slots = container.querySelector<HTMLElement>(`[data-slots="${date}"]`)
  if (!slots) throw new Error(`No empty day for ${date}`)
  slots.getBoundingClientRect = () => ({ top: 0, height: 960 }) as DOMRect
  return slots
}
