import assert from 'node:assert/strict'
import { after, before, describe, test } from 'node:test'
import { base, closeDatabase, seedSchool } from '../helpers.mjs'
import { launch, openAs, visit } from '../browser.mjs'

let browser
let school
before(async () => { [school, browser] = await Promise.all([seedSchool(), launch()]) })
after(async () => { await browser?.close(); await closeDatabase() })

const controls = 'main button:enabled:not([aria-selected="true"]):not([aria-current]):not(.col), header button:enabled'
const behindDialog = page => page.locator('dialog[open]').count()
const slug = href => href.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, 'id')
const state = page => page.evaluate(() => `${location.href}|${document.querySelectorAll('dialog[open], .toast, [role="alert"]').length}|${document.activeElement?.tagName}|${document.body.innerHTML.length}|${[...document.querySelectorAll('[aria-pressed], [aria-busy], [aria-selected], input, textarea')].map(item => `${item.getAttribute('aria-pressed')}${item.getAttribute('aria-selected')}${item.getAttribute('type')}${item.value?.length ?? ''}`).join()}`)

// Follows every link and presses every button, one at a time, to find any that fail or do nothing.
describe('controls', { concurrency: 4 }, () => { for (const area of ['student', 'teacher', 'parent', 'admin']) {
  test(`every ${area} link opens a page and every button does something`, async () => {
    const queue = [`/${area}/dashboard`]
    const seen = new Set(queue.map(slug))
    const failures = []
    let pressed = 0
    let working = 0
    const worker = async () => {
      const { context, page, problems } = await openAs(browser, school[area])
      let chooser = false
      page.on('filechooser', () => { chooser = true }); page.on('download', () => { chooser = true }); page.on('popup', popup => { chooser = true; void popup.close() })
      while (queue.length || working) {
        const url = queue.shift()
        if (!url) { await new Promise(resolve => setTimeout(resolve, 100)); continue }
        working++
        let last = ''
        try {
          problems.length = 0
          await visit(page, url)
          if (await page.getByRole('heading', { name: /not found|could not be loaded/i }).count()) failures.push(`${url}: does not open`)
          for (const href of await page.locator('a[href]').evaluateAll(links => links.map(link => link.getAttribute('href')))) {
            const target = href.split('#')[0]
            if (!target.startsWith(`/${area}/`) || seen.has(slug(target))) continue
            seen.add(slug(target)); queue.push(target)
          }
          // An open dialog covers the rest of the page, so only its own buttons can be pressed.
          const buttons = await behindDialog(page) ? page.locator('dialog[open] button:enabled') : page.locator(controls)
          const labels = await buttons.evaluateAll(items => items.map(item => (item.getAttribute('aria-label') ?? item.textContent).trim()))
          const tried = new Set()
          for (const [index, label] of labels.entries()) {
            const kind = label.replace(/\d+/g, '#').split(' ').slice(0, 2).join(' ')
            if (tried.has(kind) || label === 'Sign out') continue
            tried.add(kind)
            if (tried.size > 1) await visit(page, url)
            const button = buttons.nth(index)
            if (!await button.count() || !await button.isVisible()) continue
            last = label
            const before = await state(page)
            chooser = false
            await button.click({ timeout: 5000 })
            const deadline = Date.now() + 2500
            let changed = false
            while (!(changed = chooser || await state(page).catch(() => 'moved') !== before) && Date.now() < deadline) await page.waitForTimeout(50)
            pressed++
            if (!changed) failures.push(`${slug(url)}: “${label}” does nothing`)
          }
          failures.push(...problems.filter(item => !/status of 4\d\d/.test(item)).map(item => `${slug(url)}: ${item}`))
        } catch (error) { failures.push(`${slug(url)}: ${error.message.split('\n').slice(0, 1).join()} ${last}`) }
        finally { working-- }
      }
      await context.close()
    }
    await Promise.all([worker(), worker(), worker()])
    console.log(`${area}: ${seen.size} pages, ${pressed} buttons on ${base}`)
    assert.deepEqual(failures, [])
  })
} })
