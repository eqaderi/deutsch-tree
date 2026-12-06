import { expect, test } from './test.ts'

/**
 * A conversation in the tree and on its page, until its page is built (spec
 * #248): a row of its chapter with its kind label, and a page with its title
 * and the line that says where the people are. The fixture has a published
 * conversation in the chapter "Fixture basics" and one that is coming soon in
 * "Fixture set phrases" (B2).
 */
const TITLE = 'Fixture conversation with a new neighbour'

test('a conversation is the last row of its chapter, with its kind label', async ({ page }) => {
  await page.goto('./')

  const chapter = page.getByRole('main').getByRole('group').filter({ hasText: 'Fixture basics' })
  // The chapter stays a grammar chapter, and counts its conversation among its topics.
  await expect(chapter.locator('summary')).toContainText('Grammar')
  await expect(chapter.locator('summary')).toContainText('0 of 3 done')
  const rows = chapter.getByRole('listitem')
  await expect(rows).toHaveCount(3)
  await expect(rows.last()).toContainText(TITLE)
  await expect(rows.last()).toContainText('Conversations')
  // The other rows of the chapter are of its kind and carry no label.
  await expect(rows.first()).not.toContainText('Grammar')
})

test('the page of a conversation shows its title and where the people are', async ({ page }) => {
  await page.goto('./')
  await page
    .getByRole('main')
    .getByRole('link', { name: new RegExp(TITLE) })
    .click()

  await expect(page.getByRole('heading', { level: 1, name: TITLE })).toBeVisible()
  const main = page.getByRole('main')
  await expect(main.locator('.page-head')).toContainText('Conversations')
  await expect(main).toContainText('Anna and Tom meet in front of their house. They are new neighbours.')
  // Nothing of the talk or of its items yet.
  await expect(main).not.toContainText('Wohnst du auch hier?')
  await expect(main.getByRole('link', { name: 'Take the test' })).toHaveCount(0)
})

test('in Persian the page shows the title and the line in Persian', async ({ page }) => {
  await page.goto('./#/node/conversation-fixture-basics')
  await page.evaluate(() => localStorage.setItem('deutsch-tree.language', 'fa'))
  await page.reload()

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('گفت‌وگوی آزمایشی با همسایهٔ تازه')
  await expect(page.getByRole('main')).toContainText('آنا و تام جلوی خانه‌شان همدیگر را می‌بینند.')
  await expect(page.getByRole('main').locator('.page-head')).toContainText('گفت‌وگوها')
})

test('the tree can be filtered by conversations: the chapters that end with one, each with its conversation alone', async ({
  page,
}) => {
  await page.goto('./')

  await page
    .getByRole('navigation', { name: 'Kinds of topic' })
    .getByRole('link', { name: /Conversations/ })
    .click()

  const chapters = page.getByRole('main').getByRole('group')
  await expect(chapters).toHaveCount(1)
  await expect(chapters.getByRole('heading', { level: 3 })).toHaveText('Fixture basics')
  await expect(chapters.getByRole('listitem')).toHaveCount(1)
  await expect(chapters.getByRole('listitem')).toContainText(TITLE)
})

test('a conversation that is coming soon is a row that leads nowhere', async ({ page }) => {
  await page.goto('./#/?level=B2')

  // The first chapter of the level is open.
  const chapter = page.getByRole('main').getByRole('group').filter({ hasText: 'Fixture set phrases' })
  const row = chapter.getByRole('listitem').filter({ hasText: 'Fixture conversation at the door' })
  await expect(row).toContainText('Coming soon')
  await expect(row).toContainText('Conversations')
  await expect(row.getByRole('link')).toHaveCount(0)
})
