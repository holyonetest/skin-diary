import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { readFile } from 'node:fs/promises'
const button = (p: Page, name: string) =>
  p.getByRole('button', { name, exact: name !== 'Запись о коже' })
const click = (p: Page, name: string) => button(p, name).click()
const errors = new WeakMap<Page, string[]>()
test.beforeEach(async ({ page: p }) => {
  const issues: string[] = []
  errors.set(p, issues)
  p.on('pageerror', (e) => issues.push(e.message))
  p.on('request', (req) => {
    if (/^https?:/.test(req.url()) && !req.url().startsWith('http://127.0.0.1:4173/'))
      issues.push('external')
  })
  await p.clock.setFixedTime(new Date('2026-03-15T17:00:00Z'))
  await p.goto('/')
  await expect(p.getByText('Вечерний уход')).toBeVisible()
})
test.afterEach(({ page }) => expect(errors.get(page)).toEqual([]))
test('офлайн, повторный короткий уход и пропуск анкеты', async ({ page: p, context }) => {
  await click(p, 'Утро')
  await click(p, 'Очищение')
  await expect(p.getByText('1 из 2')).toBeVisible()
  await click(p, 'Вечер')
  await click(p, 'Очищение')
  await expect(p.getByText('1 из 2')).toBeVisible()
  await click(p, 'Я устала')
  await click(p, 'Вернуть полный уход')
  await click(p, 'Я устала')
  await click(p, 'Отметить все шаги')
  await click(p, 'Позже')
  await p.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await context.setOffline(true)
  await p.reload()
  await expect(p.getByText('2 из 2')).toBeVisible()
  await click(p, 'Вернуть полный уход')
  await click(p, 'Утро')
  await expect(p.getByText('1 из 2')).toBeVisible()
  await p.locator('.item').filter({ hasText: 'Holika Holika' }).click()
  await click(p, 'Пропустить шаг')
  await expect(p.getByText('Пропущено')).toBeVisible()
  await click(p, 'Прогресс')
  await expect(p.getByText(/Заполнено 0\/28/)).toBeVisible()
  await click(p, 'Косметичка')
  await expect(p.locator('.product')).toHaveCount(18)
})
test('дневник, карта, календарь и статистика', async ({ page: p }) => {
  await click(p, 'Запись о коже')
  await click(p, '4+')
  await click(p, 'Сухость')
  await click(p, 'Комфортно')
  await expect(button(p, 'Сухость')).toHaveAttribute('aria-pressed', 'false')
  await click(p, 'Короткий')
  await p.getByText(/Карта лица ·/).click()
  await click(p, 'Левая щека')
  await click(p, '+ Новое воспаление')
  await click(p, 'Сохранить запись')
  await click(p, 'Прогресс')
  await expect(p.getByText('Не менее 4')).toBeVisible()
  await expect(p.getByText('100%')).toBeVisible()
  await click(p, 'Календарь')
  await expect(p.getByText('Новые воспаления · 4+')).toBeVisible()
  await click(p, 'Запись о коже')
  await p.locator('dialog').getByRole('button', { name: '0', exact: true }).click()
  await click(p, 'Взять итог с карты · 1')
  await click(p, 'Сохранить запись')
  await expect(p.getByText('Новые воспаления · 1')).toBeVisible()
  await p.getByRole('button', { name: /14 марта,/ }).click()
  await click(p, 'Запись о коже')
  await p.locator('dialog').getByRole('button', { name: '0', exact: true }).click()
  await click(p, 'Сохранить запись')
  await click(p, 'Прогресс')
  await expect(p.getByText('Дни без новых воспалений · 1')).toBeVisible()
})
test('предупреждение P18 и ручная запись факта', async ({ page: p }) => {
  await click(p, 'Вне плана')
  await p.getByText(/AXIS-Y/).click()
  await click(p, 'Сохранить факт')
  await click(p, 'Вне плана')
  await p.getByText(/Celimax The Vita-A Retinol/).click()
  await expect(p.getByText(/В этом тонере есть ретиналь/)).toBeVisible()
  await click(p, 'Сохранить факт')
  await expect(p.locator('.extra')).toHaveCount(2)
})
test('копия с кадром и циклом, восстановление в пустой профиль, удаление', async ({
  page: p,
  browser,
}) => {
  await click(p, 'Настройки')
  await p.getByLabel('Отмечать начало цикла').click()
  await expect(p.getByLabel('Отмечать начало цикла')).toBeChecked()
  await click(p, 'Закрыть')
  await click(p, 'Запись о коже')
  await click(p, '2')
  await p.getByText('Заметка и самочувствие').click()
  await p.getByLabel('Начало цикла').check()
  await p.getByText('Фотографии', { exact: true }).click()
  await p.getByLabel('Из галереи').setInputFiles('public/apple.png')
  await expect(p.getByText('Фото сохранено')).toBeVisible()
  await click(p, 'Сохранить запись')
  await click(p, 'Настройки')
  await click(p, 'Копия и восстановление')
  await p.getByLabel(/Включить фото/).check()
  await p.getByLabel(/Включить цикл/).check()
  const pass = 'Example diary password'
  await p.getByLabel('Пароль для файла').fill(pass)
  await p.getByLabel(/Повтори пароль/).fill(pass)
  const download = p.waitForEvent('download', { timeout: 8500 })
  await click(p, 'Скачать копию')
  const data = await readFile(await (await download).path())
  const q = await browser.newPage({ baseURL: 'http://127.0.0.1:4173', timezoneId: 'Europe/Moscow' })
  try {
    await q.clock.setFixedTime(new Date('2026-03-15T17:00:00Z'))
    await q.goto('/')
    await click(q, 'Восстановить копию')
    await q.getByLabel('Пароль для файла').fill(pass + '!')
    await q
      .getByLabel('Выбрать резервную копию')
      .setInputFiles({ name: 'test.diary', mimeType: 'application/octet-stream', buffer: data })
    await click(q, 'Проверить копию')
    await expect(q.getByText(/Не удалось проверить/)).toBeVisible()
    await q.getByLabel('Пароль для файла').fill(pass)
    await click(q, 'Проверить копию')
    await expect(q.getByText(/Фото · 1. Дат цикла · 1/)).toBeVisible()
    await click(q, 'Заменить дневник из копии')
    await expect(q.getByRole('dialog')).toHaveCount(0)
    await click(q, 'Календарь')
    await expect(q.getByText('Новые воспаления · 2')).toBeVisible()
    await q.locator('.thumbs img').click()
    await expect(q.locator('.inspect img')).toBeVisible()
    await click(q, 'Удалить фото')
    await click(q, 'Подтвердить удаление')
    await expect(q.locator('.thumbs')).toHaveCount(0)
    await click(q, 'Настройки')
    await click(q, 'Удалить даты и сводки · 1')
    await click(q, 'Да, удалить даты')
    await expect(q.getByLabel('Отмечать начало цикла')).not.toBeChecked()
    await click(q, 'Удалить все данные')
    await click(q, 'Подтверждаю полный сброс')
    await expect(q.getByText('Настроить дневник')).toBeVisible()
    await click(q, 'Прогресс')
    await expect(q.getByText(/Заполнено 0\/28/)).toBeVisible()
  } finally {
    await q.close()
  }
})
test('ширины, крупный текст и уменьшение движения', async ({ page: p }) => {
  await p.emulateMedia({ reducedMotion: 'reduce' })
  for (const [width, height] of [
    [320, 680],
    [375, 812],
    [390, 844],
    [430, 932],
    [844, 390],
    [768, 1024],
    [1024, 768],
  ]) {
    await p.setViewportSize({ width, height })
    for (const size of [100, 190]) {
      await p.evaluate((n) => (document.documentElement.style.fontSize = n + '%'), size)
      for (const name of ['Календарь', 'Косметичка', 'Прогресс', 'Сегодня']) {
        await click(p, name)
        expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      }
    }
  }
})

test('первый запуск, ручной пропуск, короткий вечер и напоминание', async ({ page: p }) => {
  await click(p, 'Настроить дневник')
  await p.getByLabel('Как к тебе обращаться?').fill('Лена')
  await p.getByLabel(/La Roche/).check()
  await p.getByLabel(/Holika/).check()
  await p.getByLabel(/Напомнить вечером/).fill('19:30')
  await click(p, 'Готово')
  await expect(p.getByText('Добрый вечер, Лена!')).toBeVisible()
  await click(p, 'Время вечернего ухода')
  await click(p, 'Был макияж')
  await expect(p.getByText('0 из 3')).toBeVisible()
  await p.locator('.item').filter({ hasText: 'Holika' }).click()
  await click(p, 'Пропустить шаг')
  await click(p, 'Отметить все шаги')
  await click(p, 'Позже')
  await expect(p.getByText('2 из 3')).toBeVisible()
  await expect(p.getByText('Пропущено')).toBeVisible()
  await click(p, 'Настройки')
  const download = p.waitForEvent('download')
  await click(p, 'Напоминание для календаря')
  const text = await readFile(await (await download).path(), 'utf8')
  expect(text).toContain('T193000')
  expect(text).not.toContain('Лена')
  await p.getByLabel('Приостановить напоминания').check()
  await click(p, 'Сохранить настройки')
  await expect(p.getByText('Настройки сохранены')).toBeVisible()
  await p.reload()
  await expect(p.getByText('2 из 3')).toBeVisible()
  await expect(p.getByText('Время вечернего ухода', { exact: true })).toHaveCount(0)
})
test('добавление SPF и однодневный план на завтра', async ({ page: p }) => {
  await click(p, 'Косметичка')
  await click(p, 'Добавить')
  await p.getByLabel('Бренд и название').fill('Пример SPF')
  await p.getByRole('combobox', { name: 'Шаг' }).selectOption({ label: 'Защита SPF' })
  await click(p, 'Сохранить средство')
  await expect(p.getByText('Сохранено', { exact: true })).toBeVisible()
  await click(p, 'Закрыть')
  await click(p, 'Календарь')
  await p.getByRole('button', { name: /16 марта,/ }).click()
  await click(p, 'Утро')
  await click(p, 'Изменить план')
  await p.locator('.product').filter({ hasText: 'Пример SPF' }).click()
  await click(p, 'Сохранить · Утро')
  await expect(p.locator('.item').filter({ hasText: 'Пример SPF' })).toHaveCount(1)
  await p.getByRole('button', { name: /17 марта,/ }).click()
  await expect(p.locator('.item').filter({ hasText: 'Пример SPF' })).toHaveCount(0)
})
test('фото двух дат, ползунок, увеличение и недоступный файл', async ({ page: p }) => {
  await click(p, 'Календарь')
  for (const day of [14, 15]) {
    await p.getByRole('button', { name: new RegExp(day + ' марта,') }).click()
    await click(p, 'Запись о коже')
    await p.getByText('Фотографии', { exact: true }).click()
    const field = p.getByLabel('Из галереи')
    await field.setInputFiles({
      name: 'invalid.jpg',
      mimeType: 'image/jpeg',
      buffer: Buffer.from('bad'),
    })
    await expect(p.getByText(/Не удалось открыть фото/)).toBeVisible()
    await field.setInputFiles('public/apple.png')
    await expect(p.getByText('Фото сохранено')).toBeVisible()
    await click(p, 'Позже')
  }
  await click(p, 'Прогресс')
  await expect(p.locator('.compare img')).toHaveCount(2)
  await click(p, 'Ползунок')
  await click(p, 'Левее')
  await expect(p.getByLabel('Граница сравнения')).toHaveValue('40')
  await click(p, 'Увеличить')
  await expect(p.getByText('1.5×', { exact: true })).toBeVisible()
})
test('ошибка места и защита данных в двух окнах', async ({ page: p, context }) => {
  await click(p, 'Очищение')
  await expect(p.getByText('1 из 2')).toBeVisible()
  await p.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'journal') {
        this.transaction.abort()
        throw new DOMException('Full', 'QuotaExceededError')
      }
      return put.apply(this, args)
    }
  })
  await click(p, 'Увлажнение')
  await expect(p.getByRole('alert')).toContainText('Не удалось сохранить')
  await p.reload()
  await expect(p.getByText('1 из 2')).toBeVisible()
  const q = await context.newPage()
  await q.goto('/')
  await expect(q.getByText('Сегодня', { exact: true }).first()).toBeVisible()
  await click(p, 'Очищение')
  await expect(p.getByText('0 из 2')).toBeVisible()
  await click(q, 'Очищение')
  await expect(q.getByRole('alert')).toContainText('другом окне')
  await q.close()
})
test('доступность вкладок и формы с системной тёмной темой', async ({ page: p }) => {
  await p.emulateMedia({ colorScheme: 'dark' })
  for (const name of ['Календарь', 'Косметичка', 'Прогресс', 'Сегодня', 'Запись о коже']) {
    await click(p, name)
    await p.evaluate(async () => {
      await document.fonts.ready
      await Promise.all(
        document
          .getAnimations()
          .filter(
            (a) =>
              a.effect?.getTiming().duration !== undefined &&
              Number(a.effect.getTiming().duration) < 1000,
          )
          .map((a) => a.finished.catch(() => {})),
      )
    })
    const result = await new AxeBuilder({ page: p })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect(result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
  }
})
test('даты истории после смены часового пояса', async ({ page: p, context, browser }) => {
  await click(p, 'Запись о коже')
  await click(p, '1')
  await click(p, 'Сохранить запись')
  await expect(p.getByRole('dialog')).toHaveCount(0)
  const state = await context.storageState({ indexedDB: true })
  const q = await browser.newPage({
    baseURL: 'http://127.0.0.1:4173',
    timezoneId: 'Asia/Tokyo',
    storageState: state,
  })
  try {
    await q.clock.setFixedTime(new Date('2026-03-15T17:00:00Z'))
    await q.goto('/')
    await expect(q.locator('.cover .hello small')).toHaveText(/16 марта/)
    await click(q, 'Календарь')
    await expect(q.getByText('Новые воспаления · Записи нет')).toBeVisible()
    await q.getByRole('button', { name: /15 марта,/ }).click()
    await expect(q.getByText('Новые воспаления · 1')).toBeVisible()
  } finally {
    await q.close()
  }
})
test('отмена выбора фото и отсутствие разрешений не мешают дневнику', async ({ page: p, context }) => {
  await context.clearPermissions()
  await click(p, 'Запись о коже')
  await p.getByText('Фотографии', { exact: true }).click()
  const pending = p.waitForEvent('filechooser')
  await p.getByLabel('Сделать фото').click()
  const chooser = await pending
  await chooser.setFiles([])
  await click(p, 'Комфортно')
  await click(p, 'Сохранить запись')
  await click(p, 'Календарь')
  await expect(p.getByText('Комфортно')).toBeVisible()
  await expect(p.locator('.thumbs')).toHaveCount(0)
  await click(p, 'Настройки')
  await expect(p.getByText('Дневник готов к работе без сети.')).toBeVisible()
  await expect(p.getByText(/Фоновая доставка отключена/)).toBeVisible()
})
test('статический кэш и манифест PWA', async ({ page: p }) => {
  const result = await p.evaluate(async () => {
    await navigator.serviceWorker.ready
    const urls = (
      await Promise.all(
        (await caches.keys()).map(async (key) =>
          (await (await caches.open(key)).keys()).map((r) => new URL(r.url).pathname),
        ),
      )
    ).flat()
    const manifest = await (await fetch('/manifest.webmanifest')).json()
    return { urls, manifest }
  })
  expect(result.manifest.display).toBe('standalone')
  expect(result.urls).toContain('/index.html')
  expect(result.urls).toContain('/512.png')
  expect(result.urls).toContain('/vanity-pouch.webp')
  for (const url of result.urls)
    expect(url).toMatch(
      /^\/(index\.html|manifest\.webmanifest|flower\.svg|[\da-z]+\.png|peony\.webp|vanity-pouch\.webp|products\/P\d{2}\.webp|assets\/[\w-]+\.(js|css|woff2))$/,
    )
})
test('18 разных фото доступны в каталоге и без сети', async ({ page: p, context }) => {
  await p.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await context.setOffline(true)
  await p.reload()
  await click(p, 'Косметичка')
  const images = p.locator('.product .packshot img')
  await expect(images).toHaveCount(18)
  const paths = await images.evaluateAll((nodes) =>
    Promise.all(
      nodes.map(async (n) => {
        const img = n as HTMLImageElement
        await img.decode()
        if (!img.naturalWidth) throw Error('Фото отсутствует')
        return img.getAttribute('src')
      }),
    ),
  )
  expect(paths).toEqual(
    Array.from({ length: 18 }, (_, i) => '/products/P' + String(i + 1).padStart(2, '0') + '.webp'),
  )
  await p.locator('.product').nth(5).click()
  await expect(p.locator('.showcase img')).toHaveAttribute('src', '/products/P06.webp')
})
test('косметичка открывается, сохраняет фильтр и меняет вид коллекции', async ({ page: p }) => {
  await click(p, 'Косметичка')
  await expect(p.locator('.collection-list .product')).toHaveCount(18)
  await p
    .getByRole('button', { name: /Быстрый доступ:/ })
    .first()
    .click()
  await expect(p.getByRole('dialog')).toBeVisible()
  await click(p, 'Закрыть')
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await click(p, 'Список')
  await expect(p.getByRole('button', { name: 'Список' })).toHaveAttribute('aria-pressed', 'true')
  await p.getByRole('searchbox', { name: 'Поиск' }).fill('Holika')
  await expect(p.locator('.collection-list .product')).toHaveCount(1)
  await click(p, 'Закрыть косметичку')
  await expect(p.locator('.collection-contents')).toBeHidden()
  await click(p, 'Открыть косметичку')
  await expect(p.getByRole('searchbox', { name: 'Поиск' })).toHaveValue('Holika')
  await p.locator('.vanity-toggle').evaluate((node: HTMLButtonElement) => {
    node.click()
    node.click()
  })
  await expect(p.locator('.collection-contents')).toBeVisible()
  await click(p, 'Полка')
  await expect(p.locator('.collection-list')).toHaveClass(/shelf/)
})
test('переходы по дням из календаря и интерактивного графика', async ({ page: p }) => {
  await click(p, 'Запись о коже')
  await click(p, '1')
  await click(p, 'Сохранить запись')
  await click(p, 'Прогресс')
  await click(p, 'Предыдущая неделя наблюдений')
  await expect(p.locator('.observation-week-head')).toContainText('2 марта — 8 марта')
  await click(p, 'Следующая неделя наблюдений')
  const slider = p.getByRole('slider', { name: 'День на графике' })
  await expect(slider).toHaveAttribute('aria-valuetext', /15 марта/)
  await slider.press('ArrowLeft')
  await expect(slider).toHaveAttribute('aria-valuetext', /14 марта/)
  await p.locator('.chart-day-detail').click()
  await expect(p.locator('.date-ribbon')).toContainText('14 марта')
  await click(p, 'Следующий день')
  await expect(p.locator('.date-ribbon')).toContainText('15 марта')
  await click(p, 'Предыдущий день')
  await expect(p.locator('.date-ribbon')).toContainText('14 марта')
})
test('чек-лист с фото и отдельное подтверждение предложенного ухода', async ({ page: p }) => {
  await expect(p.locator('.item img').first()).toHaveAttribute('src', '/products/P01.webp')
  await expect(p.locator('.item img').last()).toHaveAttribute('src', '/products/P05.webp')
  await click(p, 'Отметить все шаги')
  await expect(button(p, 'Отметить выбранное')).toBeDisabled()
  await p.getByLabel(/La Roche/).check()
  await click(p, 'Отметить выбранное')
  await expect(p.getByText('1 из 2')).toBeVisible()
  await p.reload()
  await expect(p.locator('.taken')).toContainText('Lipikar Syndet AP+')
  await expect(p.locator('.taken img')).toHaveAttribute('src', '/products/P01.webp')
  await click(p, 'Календарь')
  await expect(p.locator('.taken img')).toHaveAttribute('src', '/products/P01.webp')
  await expect(p.locator('.taken')).toHaveCount(1)
})
test('фото назначенного дополнения остаётся при сокращении вечера', async ({ page: p }) => {
  await click(p, 'Изменить план')
  await p.locator('.product').filter({ hasText: 'epii' }).click()
  await click(p, 'Сохранить · Вечер')
  await expect(p.locator('.item img[src="/products/P08.webp"]')).toBeVisible()
  await expect(p.locator('.item img')).toHaveCount(3)
  await click(p, 'Сыворотка')
  await click(p, 'Я устала')
  await expect(p.locator('.extra img')).toHaveAttribute('src', '/products/P08.webp')
  await click(p, 'Вернуть полный уход')
  await expect(p.locator('.taken img')).toHaveAttribute('src', '/products/P08.webp')
})

test('сборка многонедельной программы, объяснение шага и сохранение офлайн', async ({
  page: p,
  context,
}) => {
  await p.getByRole('button', { name: /Составить умный уход/ }).click()
  await p.getByText(/Остальная косметичка/).click()
  await p.getByLabel(/Знакомо и подходит · epii/).check()
  await click(p, 'Посмотреть программу')
  await expect(p.getByText('Предложенная программа')).toBeVisible()
  await expect(p.getByText(/Почему остальные средства не вошли/)).toBeVisible()
  await expect(p.getByText(/Знакомство с косметикой · 8 средств/)).toBeVisible()
  await p.getByLabel('Неделя программы').selectOption('1')
  await expect(
    p.locator('.program-day').filter({ hasText: 'есть условное знакомство' }).first(),
  ).toBeVisible()
  await click(p, 'Подтвердить программу')
  await expect(p.getByText('Моя программа ухода')).toBeVisible()
  await p.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await context.setOffline(true)
  await p.reload()
  await click(p, 'Календарь')
  await p.getByRole('button', { name: /16 марта,/ }).click()
  await expect(p.locator('.item img[src="/products/P08.webp"]')).toBeVisible()
  await p.locator('.item').filter({ hasText: 'epii' }).click()
  await expect(p.getByText('Почему этот шаг?')).toBeVisible()
  await expect(p.getByText('Дополнительное увлажнение перед кремом.')).toBeVisible()
  await click(p, 'Закрыть')
  await p.getByRole('button', { name: /Моя программа ухода/ }).click()
  await expect(p.getByText('Моя программа', { exact: true })).toBeVisible()
  await expect(p.locator('.program-day')).toHaveCount(7)
  await click(p, 'Закрыть')
})

test('новая косметика из адвента получает даты знакомства, после подтверждения входит в уход', async ({
  page: p,
}) => {
  await p.getByRole('button', { name: /Составить умный уход/ }).click()
  await click(p, 'Выбрать всё имеющееся')
  await click(p, 'Посмотреть программу')
  await expect(p.getByText('Знакомство с косметикой · 9 средств')).toBeVisible()
  await p.getByLabel('Неделя программы').selectOption('1')
  await expect(p.locator('.program-day').filter({ hasText: 'epii' }).first()).toBeVisible()
  await click(p, 'Подтвердить программу')
  await expect(p.getByText('Моя программа ухода')).toBeVisible()
  await expect(p.locator('.item img[src="/products/P08.webp"]')).toHaveCount(0)
  await p.clock.setFixedTime(new Date('2026-03-25T17:00:00Z'))
  await p.reload()
  await expect(p.locator('.item img[src="/products/P08.webp"]')).toHaveCount(0)
  await click(p, 'Проверила инструкцию и переносимость · включить')
  await expect(p.locator('.item img[src="/products/P08.webp"]')).toBeVisible()
  await p.reload()
  await expect(p.locator('.item img[src="/products/P08.webp"]')).toBeVisible()
  await click(p, 'Сыворотка')
  await expect(p.getByText('Как кожа после нового средства?')).toBeVisible()
  await click(p, 'После средства был дискомфорт · поставить на паузу')
  await expect(p.getByText(/Программа адаптирована/)).toBeVisible()
  await p.reload()
  await expect(p.getByText(/Программа адаптирована/)).toBeVisible()
})

test('проверенное средство включается сразу, активный вечер и анализ доступны', async ({ page: p }) => {
  await p.getByRole('button', { name: /Составить умный уход/ }).click()
  await p.getByRole('button', { name: 'Выбрать всё имеющееся', exact: true }).click()
  await p.getByLabel('Активное средство', { exact: true }).selectOption('P12')
  await p.getByLabel('Уже применяла эту упаковку и переношу').check()
  await p
    .getByLabel(
      'Проверила этикетку, ограничения, частоту и наличие солнцезащиты; согласна на активные вечера',
    )
    .check()
  await click(p, 'Посмотреть программу')
  await click(p, 'Подтвердить программу')
  await expect(p.locator('.item img[src="/products/P12.webp"]')).toBeVisible()
  await click(p, 'Прогресс')
  await expect(p.getByText('Анализ состояния кожи')).toBeVisible()
  await p.getByLabel('Средство для анализа').selectOption('P12')
  await expect(p.getByText(/Пока нет отметок фактического применения/)).toBeVisible()
})

test('пошаговый уход и предложенная замена закончившегося крема сохраняют факт', async ({ page: p }) => {
  await click(p, 'Косметичка')
  await click(p, 'Добавить')
  await p.getByLabel('Бренд и название').fill('Тестовый крем')
  await p.getByRole('combobox', { name: 'Шаг' }).selectOption({ label: 'Увлажнение' })
  await click(p, 'Сохранить средство')
  await click(p, 'Закрыть')
  await click(p, 'Сегодня')
  await p.getByRole('button', { name: /Составить умный уход/ }).click()
  await click(p, 'Посмотреть программу')
  await click(p, 'Подтвердить программу')
  await click(p, 'Начать уход')
  await expect(p.getByRole('dialog')).toContainText('Lipikar Syndet AP+')
  await click(p, 'Выполнено')
  await expect(p.getByRole('dialog')).toContainText('Holika Holika')
  await click(p, 'Средство закончилось')
  await click(p, 'Сохранить средство')
  await expect(p.getByText('Возможная замена')).toBeVisible()
  await click(p, 'Тестовый крем')
  await p.getByLabel('Знакомо и подходит · Тестовый крем').check()
  await click(p, 'Посмотреть программу')
  await click(p, 'Подтвердить программу')
  await expect(p.getByRole('dialog', { name: 'Предложенная программа' })).toHaveCount(0)
  await p.getByRole('dialog', { name: 'О средстве' }).getByLabel('Закрыть').click()
  await expect(p.locator('.taken')).toContainText('Lipikar Syndet AP+')
  await click(p, 'Календарь')
  await p.getByRole('button', { name: /16 марта,/ }).click()
  await expect(p.locator('.item').filter({ hasText: 'Тестовый крем' })).toBeVisible()
  await expect(p.locator('.item').filter({ hasText: 'Holika Holika' })).toHaveCount(0)
})
