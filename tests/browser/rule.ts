/**
 * The rule of the fixture's grammar-102 "Fixture plurals", the grammar node
 * whose points have lines, as the journeys about the rule open it.
 */
import type { Page } from '@playwright/test'
import { expect } from './test.ts'

/** The name of the rule's region in each language of the page. */
const RULE_NAME = { en: 'Rule', fa: 'قاعده' } as const

/** Opens grammar-102 in `language` and returns its rule, once its points show. */
export async function openRule(page: Page, language: 'en' | 'fa') {
  await page.goto('./#/node/grammar-102')
  if (language === 'fa') await page.getByRole('button', { name: 'فارسی' }).click()
  const rule = page.getByRole('region', { name: RULE_NAME[language] })
  await expect(rule.getByRole('listitem').first()).toBeVisible()
  return rule
}
