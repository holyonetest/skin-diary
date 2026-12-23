import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const setup = async (page: Page) => {
  await button(page, 'Составить уход').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await button(page, 'Составить уход').last().click()
  await expect(page.getByRole('heading', { name: '3 шага' })).toBeVisible()
}
const errors = new WeakMap<Page, string[]>()
test.beforeEach(async ({ page }) => {
  const issues: string[] = []
  errors.set(page, issues)
  page.on('pageerror', (e) => issues.push(e.message))
  page.on('request', (req) => {
    if (/^https?:/.test(req.url()) && !req.url().startsWith('http://127.0.0.1:4173/'))
      issues.push('external')
  })
  await page.clock.setFixedTime(new Date('2026-03-15T17:00:00Z'))
  await page.goto('/')
  await expect(button(page, 'Составить уход')).toBeVisible()
})
test.afterEach(({ page }) => expect(errors.get(page)).toEqual([]))

test('автоматический уход без знакомства, пропуск, повторный вход офлайн', async ({ page, context }) => {
  await setup(page)
  await expect(page.getByText('Следующее знакомство')).toHaveCount(0)
  await expect(page.locator('.clean-step').filter({ hasText: 'epii' })).toBeVisible()
  await button(page, 'Начать уход').click()
  await button(page, 'Выполнено').click()
  await expect(page.getByRole('dialog').getByText(/epii/)).toBeVisible()
  await button(page, 'Пропустить шаг').click()
  await button(page, 'Выполнено').click()
  await expect(page.getByRole('heading', { name: 'Уход завершён' })).toBeVisible()
  await button(page, 'Расписание').click()
  await button(page, 'Следующая неделя').click()
  await page.locator('.week-grid button').filter({ hasText: '16' }).click()
  await page.getByRole('button', { name: /Вечер ·/ }).click()
  await expect(page.locator('.clean-step').filter({ hasText: 'epii' })).toBeVisible()
  await button(page, 'Сегодня').first().click()
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Уход завершён' })).toBeVisible()
})

test('три экрана, поиск, новое средство и реакция кожи', async ({ page }) => {
  await setup(page)
  await expect(page.getByRole('navigation').getByRole('button')).toHaveCount(3)
  await button(page, 'Косметичка').click()
  await expect(page.locator('.simple-product')).toHaveCount(18)
  await page.getByLabel('Поиск средств').fill('Celimax')
  await expect(page.locator('.simple-product')).toHaveCount(3)
  await button(page, 'Добавить средство').click()
  await page.getByLabel('Название').fill('Тестовый крем')
  await page.getByLabel('Роль').selectOption('7')
  await page.getByLabel('Состав с упаковки (INCI)').fill('Aqua')
  await page.getByLabel('Инструкция с упаковки').fill('Ежедневно')
  await page.getByLabel('Максимум дней в неделю по инструкции').fill('7')
  await page.getByRole('dialog').getByRole('button', { name: 'Добавить средство', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByLabel('Поиск средств').fill('Тестовый крем')
  await expect(page.locator('.simple-product')).toHaveCount(1)
  await button(page, 'Сегодня').click()
  await expect(page.locator('.clean-step').filter({ hasText: 'Тестовый крем' })).toBeVisible()
  await button(page, 'Косметичка').click()
  await button(page, 'Добавить средство').click()
  await page.getByLabel('Название').fill('Тестовый SPF')
  await page.getByLabel('Роль').selectOption('10')
  await page.getByLabel('Инструкция с упаковки').fill('Ежедневно')
  await page.getByRole('dialog').getByRole('button', { name: 'Добавить средство', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await button(page, 'Сегодня').click()
  await expect(
    page.locator('.clean-step').filter({ hasText: 'Retinal Shot Tightening Dual Cream' }),
  ).toBeVisible()
  await page.getByRole('button', { name: /Как чувствует себя кожа/ }).click()
  await button(page, 'Жжение').click()
  await expect(page.getByText(/Дополнительные средства на паузе/)).toBeVisible()
  await expect(
    page.locator('.clean-step').filter({ hasText: 'Retinal Shot Tightening Dual Cream' }),
  ).toHaveCount(0)
  await page.getByRole('button', { name: /Как чувствует себя кожа/ }).click()
  await button(page, 'Комфортно').click()
  await expect(page.getByText(/Дополнительные средства на паузе/)).toHaveCount(0)
  await expect(
    page.locator('.clean-step').filter({ hasText: 'Retinal Shot Tightening Dual Cream' }),
  ).toBeVisible()
})

test('косметичка добавляет всю коллекцию и отдельные средства одним нажатием', async ({ page }) => {
  await button(page, 'Косметичка').click()
  await expect(page.getByRole('button', { name: 'Добавить все (17)', exact: true })).toBeVisible()
  await button(page, 'Добавить все (17)').click()
  await expect(page.getByText('17 в программе', { exact: true })).toBeVisible()
  const epii = page.locator('.catalog-product').filter({ hasText: 'epii' })
  const toner = page.locator('.catalog-product').filter({ hasText: 'By Wishtrend' })
  await epii.getByRole('button', { name: /Убрать из ухода/ }).click()
  await toner.getByRole('button', { name: /Убрать из ухода/ }).click()
  await expect(page.getByText('15 в программе', { exact: true })).toBeVisible()
  await epii.getByRole('button', { name: /Добавить в уход/ }).click()
  await expect(page.getByText('16 в программе', { exact: true })).toBeVisible()
  await button(page, 'Добавить все (1)').click()
  await expect(page.getByText('17 в программе', { exact: true })).toBeVisible()
  await expect(page.locator('.catalog-bulk')).toHaveAttribute('aria-busy', 'false')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await button(page, 'Сегодня').click()
  await expect(page.locator('.clean-step').filter({ hasText: 'epii' })).toBeVisible()
  await page.reload()
  await button(page, 'Косметичка').click()
  await expect(page.getByText('17 в программе', { exact: true })).toBeVisible()
  await page.locator('.catalog-product').filter({ hasText: 'epii' }).locator('.catalog-detail').click()
  await expect(page.getByLabel('Есть в моей косметичке и программе')).toHaveCount(0)
  await button(page, 'Закрыть').click()
})

for (const width of [320, 390, 430])
  test(`мобильная ширина ${width}, доступность и быстрая навигация`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 844 })
    await setup(page)
    await page.getByRole('button', { name: 'Утро', exact: true }).click()
    await page.getByRole('button', { name: 'Вечер', exact: true }).click()
    await page.getByRole('button', { name: 'Утро', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Утро', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    for (const name of ['Сегодня', 'Расписание', 'Косметичка']) {
      await page.getByRole('navigation').getByRole('button', { name, exact: true }).click()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      expect(
        (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze())
          .violations,
      ).toEqual([])
      await page.screenshot({ path: info.outputPath(`${name}-${width}.png`), fullPage: true })
    }
    await button(page, 'Косметичка').click()
    await button(page, 'Добавить средство').click()
    await button(page, 'Закрыть').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
