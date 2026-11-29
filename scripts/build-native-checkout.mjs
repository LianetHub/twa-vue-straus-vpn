import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'

// Installation payloads belong only in ignored _local; never print credentials.
const target='_local/.salebot/native-checkout'
mkdirSync(target,{recursive:true})
const registration=readFileSync('salebot/legacy-register.calculator.txt','utf8').split('\n').filter(line=>!line.startsWith('delivery_msg')).join('\n').trim()
const gate=`twa_pay_enabled = sql_value("SELECT CASE WHEN (SELECT value FROM straus_config WHERE name='commerce_enabled')='1' AND (SELECT value FROM straus_config WHERE name='migration_ready')='1' AND (SELECT value FROM straus_config WHERE name='worker_enabled')='1' THEN 1 ELSE 0 END")`
const token=process.env.CRYPTO_PAY_API_TOKEN
if(!token || !/^[A-Za-z0-9:_-]+$/.test(token))throw Error('CRYPTO_PAY_API_TOKEN required')
for(const [tariff,months,stars,usdt] of [['1m',1,99,'1.5'],['3m',3,249,'4'],['6m',6,449,'7'],['12m',12,790,'12']]){
 const title=`STRAUS VPN · ${months} мес.`
 const starCode=`/* Personal Stars invoice; confirmed receipts use the shared SQL ledger. */
${gate}
twa_invoice_message = 'Оплата временно недоступна. Попробуйте позже.'
if (twa_pay_enabled == 1) {
${registration}
twa_invoice_result = tg_send_invoice('', platform_id, '${title}', 'Подписка STRAUS VPN на ${months} мес.', 'XTR', '[["${months} мес.", ${stars}]]', null, 'vpn_${tariff}')
twa_invoice_message = 'Счёт на ${stars} ⭐ отправлен в этот чат. Нажмите кнопку оплаты в счёте. После подтверждения ключ и срок появятся в личном кабинете.'
}
`
 const cryptoCode=`/* Every created invoice is registered before showing its payment link. */
${gate}
crypto_pay_url = 'https://t.me/Ctrausbot'
twa_invoice_message = 'Не удалось создать счёт. Попробуйте выбрать тариф ещё раз.'
if (twa_pay_enabled == 1 and sql_value("SELECT value FROM straus_config WHERE name='usdt_enabled'") == '1') {
local resp = requests_post('https://pay.crypt.bot/api/createInvoice', 'json', '${JSON.stringify({'Content-Type':'application/json','Crypto-Pay-API-Token':token})}', null, '${JSON.stringify({asset:'USDT',amount:usdt,description:title,expires_in:3600,allow_comments:false,allow_anonymous:false})}')
if (resp['ok'] == true) {
crypto_invoice_id = resp['result']['invoice_id']
crypto_tariff = '${tariff}'
${registration}
crypto_pay_url = resp['result']['bot_invoice_url']
twa_invoice_message = 'Подписка STRAUS VPN на ${months} мес. — ${usdt} USDT. Нажмите «Оплатить через CryptoBot». После оплаты вернитесь и нажмите «Я оплатил». Подтверждённый платёж будет обработан автоматически.'
}
}
`
 writeFileSync(`${target}/stars-${tariff}.txt`,starCode)
 writeFileSync(`${target}/usdt-${tariff}.txt`,cryptoCode)
}
console.log('Prepared 8 private installation files; no credentials in tracked sources.')
