import { mkdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright-core'
import { base } from './helpers.mjs'

const axe = readFileSync(path.join(process.cwd(), 'node_modules/axe-core/axe.min.js'), 'utf8')
export const widths = { desktop: { width: 1366, height: 900 }, tablet: { width: 820, height: 1100 }, mobile: { width: 375, height: 760 } }
export const launch = () => chromium.launch(process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: process.env.BROWSER_CHANNEL ?? 'chrome' })

export async function openAs(browser, client, viewport = widths.desktop) {
  const context = await browser.newContext({ viewport, baseURL: base, extraHTTPHeaders: { 'cf-connecting-ip': client?.ip ?? `10.9.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` }, reducedMotion: 'reduce' })
  if (client) { const [name, value] = client.cookie.split('='); await context.addCookies([{ name, value, url: base }]) }
  const page = await context.newPage()
  page.setDefaultTimeout(15_000)
  const problems = []
  page.on('pageerror', error => problems.push(`script error: ${error.message}`))
  page.on('console', message => { if (message.type() === 'error') problems.push(`console: ${message.text()}`) })
  page.on('response', response => { if (response.status() >= 500) problems.push(`${response.status()} ${response.url()}`) })
  return { context, page, problems }
}
export async function visit(page, url) {
  await page.goto(url)
  await page.locator('h1').first().waitFor()
  await page.waitForFunction(() => !document.querySelector('.skeleton'))
}
export const overflow = page => page.evaluate(() => {
  const limit = document.documentElement.clientWidth
  if (document.documentElement.scrollWidth <= limit + 1) return null
  const wide = [...document.querySelectorAll('body *')].filter(element => element.getBoundingClientRect().right > limit + 1 && !element.closest('.table-wrap, .tabs'))
  return `page is ${document.documentElement.scrollWidth}px wide in ${limit}px: ${wide.slice(0, 3).map(element => `${element.tagName}.${element.className}`).join(', ')}`
})
export async function accessibility(page) {
  await page.evaluate(source => { if (!window.axe) (0, eval)(source) }, axe)
  const found = await page.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }).then(result => result.violations.map(item => `${item.id} (${item.impact}): ${item.nodes.slice(0, 2).map(node => node.html.slice(0, 160)).join(' | ')}`)))
  return found
}
export async function screenshot(page, name) {
  if (!process.env.SCREENSHOTS) return
  mkdirSync(process.env.SCREENSHOTS, { recursive: true })
  await page.screenshot({ path: path.join(process.env.SCREENSHOTS, `${name}.png`), fullPage: true })
}
