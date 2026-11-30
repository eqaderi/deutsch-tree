import { test as base, expect } from '@playwright/test'

/**
 * Import `test` and `expect` from here in every browser test.
 *
 * It adds one rule to every test: the site may talk only to the server it was
 * loaded from. A request to a font service, an analytics service or any other
 * host fails the test.
 *
 * The site opens in Persian on a first visit. Most journeys are written in
 * English, so every test starts as a learner who chose English, unless it says
 * `test.use({ firstLanguage: null })` (a true first visit) or picks another
 * language. A language the test then chooses is remembered as usual.
 */
export const test = base.extend<{ firstLanguage: 'en' | 'fa' | 'de' | null; sameOriginOnly: undefined }>({
  firstLanguage: ['en', { option: true }],
  page: async ({ page, firstLanguage }, use) => {
    if (firstLanguage !== null) {
      await page.addInitScript((language) => {
        try {
          if (localStorage.getItem('deutsch-tree.language') === null) {
            localStorage.setItem('deutsch-tree.language', language)
          }
        } catch {
          // A page without storage (about:blank) has no choice to remember.
        }
      }, firstLanguage)
    }
    await use(page)
  },
  sameOriginOnly: [
    async ({ page, baseURL }, use) => {
      const origin = new URL(baseURL ?? '').origin
      const foreign: string[] = []
      page.on('request', (request) => {
        const url = new URL(request.url())
        if (url.protocol.startsWith('http') && url.origin !== origin) foreign.push(request.url())
      })
      await use(undefined)
      expect(foreign, 'requests to other servers').toEqual([])
    },
    { auto: true },
  ],
})

export { expect }
