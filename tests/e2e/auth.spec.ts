import { test, expect, button, password, visit } from './fixtures'

test('protects routes and APIs, rejects an invalid password and signs out', async ({ page }) => {
  expect((await page.request.get('/api/groups')).status()).toBe(401)
  await visit(page, '/groups/new')
  await expect(page).toHaveURL(/\/login\?next=/)
  const field = page.getByLabel('Password')
  await field.fill(crypto.randomUUID())
  await button(page, 'Enter').click()
  await expect(page.getByText('Wrong password.')).toBeVisible()
  await field.fill(password())
  await button(page, 'Enter').click()
  await expect(page.getByPlaceholder('group name')).toBeVisible()
  await button(page, 'Sign out').click()
  await expect(field).toBeVisible()
  expect((await page.request.get('/api/groups')).status()).toBe(401)
})
