interface Page {
  goto(url: string): Promise<unknown>
  locator(selector: string): { boundingBox(): Promise<{ x: number; y: number } | null> }
  getByRole(role: string): unknown
  mouse: { move(x: number, y: number): Promise<void>; down(): Promise<void>; up(): Promise<void> }
  waitForTimeout(ms: number): Promise<void>
}
declare function test(name: string, fn: (fixtures: { page: Page }) => Promise<void>): void
declare function expect(value: unknown): { toBeVisible(): Promise<void> }
// ---8<---
// import { test, expect } from '@playwright/test'

test('a long press opens the menu', async ({ page }) => {
  await page.goto('/')
  const box = (await page.locator('#canvas').boundingBox())!
  await page.mouse.move(box.x + 100, box.y + 100)
  await page.mouse.down()
  await page.waitForTimeout(400)                         // past holdMs
  await page.mouse.up()
  await expect(page.getByRole('menu')).toBeVisible()
})
