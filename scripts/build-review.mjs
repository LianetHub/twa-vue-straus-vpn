import { spawnSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const env = { ...process.env, VITE_USE_MOCKS: 'false', VITE_API_BASE_URL: '' }
for (const [script, args] of [
  ['scripts/check-functions-build.mjs', []],
  ['node_modules/vue-tsc/bin/vue-tsc.js', ['-b']],
  ['node_modules/vite/bin/vite.js', ['build', '--config', 'vite.review.config.ts']],
]) {
  const result = spawnSync(process.execPath, [script, ...args], { env, stdio: 'inherit' })
  if (result.status !== 0) process.exit(result.status ?? 1)
}
writeFileSync('dist-review/review-manifest.json', JSON.stringify({ purpose: 'visual-review-only', backend: false, realPayments: false, realVpnKeys: false }, null, 2) + '\n')
writeFileSync('dist-review/vercel.json', JSON.stringify({ framework: null, buildCommand: null, outputDirectory: '.', rewrites: [{ source: '/((?!assets/).*)', destination: '/index.html' }] }, null, 2) + '\n')
writeFileSync('dist-review/README-REVIEW.txt', `STRAUS VPN — версия для визуального ревью

Это автономный макет: данные искусственные, VPN-ключ нерабочий, счета не создаются.
Постоянных тестовых надписей в интерфейсе нет. Ограничение оплаты видно при нажатии покупки.
Проверить можно четыре вкладки, цены Stars/USDT, копирование, инструкции и анимацию.
В шапке — пример баланса 100 Stars. Нажатие открывает выбор суммы пополнения; счёт не создаётся и баланс не изменяется.
Заставка появляется при каждом открытии/перезагрузке; вкладки её не перезапускают.
Постоянный просмотр заставки: добавьте ?preloader=1 к адресу сайта.
Чтобы вернуться к приложению, уберите этот параметр и перезагрузите страницу.

Для размещения используйте ТОЛЬКО содержимое этой папки как отдельный статический проект.
Файлы .env, api, исходники и ключи не нужны. Не подключайте макет к рабочему боту.
Vercel: Framework Other, без сборки, Output Directory '.', настройки уже в vercel.json.
Из корня репозитория: vercel --cwd dist-review
Это обычная статическая папка, а не формат --prebuilt (.vercel/output).

Для локального просмотра из исходного проекта: npm run preview:review
Открыть: http://127.0.0.1:5175
Не открывайте index.html двойным кликом: для модулей и маршрутов нужен HTTP-сервер.
`)
const result = spawnSync(process.execPath, ['scripts/check-review-build.mjs'], { stdio: 'inherit' })
process.exit(result.status ?? 1)
