import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'

function setup() {
  const db = new DatabaseSync(':memory:')
  db.exec(readFileSync('salebot/schema.sql', 'utf8'))
  db.exec("UPDATE straus_config SET value='1' WHERE name IN('commerce_enabled','migration_ready')")
  db.exec("INSERT INTO straus_accounts(client_id,telegram_id) VALUES(1,'42'),(2,'43')")
  return db
}
function command(db: DatabaseSync, id: string, action: string, args: object = {}, client = 1) {
  db.prepare('INSERT OR IGNORE INTO straus_commands(id,client_id,action,args) VALUES(?,?,?,?)').run(id,client,action,JSON.stringify(args))
  const row = db.prepare('SELECT response FROM straus_commands WHERE id=? AND client_id=?').get(id,client)!
  return JSON.parse(String(row.response))
}
function credit(db: DatabaseSync, id='seed', amount=100, client=1) {
  db.prepare('INSERT INTO straus_ledger(id,client_id,delta,reason) VALUES(?,?,?,?)').run(id,client,amount,'opening')
}
test('schema installs idempotently and commerce defaults off', () => {
  const db = new DatabaseSync(':memory:')
  const sql = readFileSync('salebot/schema.sql','utf8')
  db.exec(sql); db.exec(sql)
  assert.equal(db.prepare("SELECT value FROM straus_config WHERE name='commerce_enabled'").get()!.value,'0')
  db.close()
})
test('balance order is atomic, deduplicated, reserves stock and cannot overspend', () => {
  const db=setup(); credit(db)
  db.exec("INSERT INTO straus_stock(id,tariff_id,vpn_key,state) VALUES('k1','1m','vmess://fixture','free')")
  const args={kind:'subscription',tariffId:'1m',method:'balance'}
  const first=command(db,'a','order.create',args)
  assert.equal(first.order.status,'fulfilled')
  assert.deepEqual(command(db,'a','order.create',args),first)
  assert.equal(db.prepare('SELECT balance FROM straus_accounts WHERE client_id=1').get()!.balance,1)
  assert.equal(db.prepare('SELECT count(*) AS n FROM straus_ledger WHERE delta<0').get()!.n,1)
  assert.equal(command(db,'b','order.create',args).error,'insufficient_balance')
  assert.equal(command(db,'c','order.create',args,2).error,'insufficient_balance')
  assert.equal(db.prepare("SELECT count(*) AS n FROM straus_stock WHERE state='issued'").get()!.n,1)
  db.close()
})

test('subscription dates use activation time, renewal adds calendar months once and keeps the existing key', () => {
  const db=setup(); credit(db,'seed',1000)
  db.exec(readFileSync('salebot/reminders.sql','utf8'))
  db.exec("INSERT INTO straus_stock(id,tariff_id,vpn_key,state) VALUES('k1','1m','vmess://fixture','free')")
  const args={kind:'subscription',tariffId:'1m',method:'balance'}
  assert.equal(command(db,'first','order.create',args).order.status,'fulfilled')
  const first=db.prepare('SELECT * FROM straus_subscriptions WHERE client_id=1').get()!
  assert.equal(first.status,'active')
  assert.equal(first.provider_verified,1)
  assert.ok(Number(first.ends_at)>Date.now()/1000+27*86400)
  assert.equal(db.prepare('SELECT count(*) AS n FROM straus_reminders').get()!.n,3)
  assert.equal(command(db,'renew','order.create',args).order.status,'fulfilled')
  const next=db.prepare('SELECT * FROM straus_subscriptions WHERE client_id=1').get()!
  assert.equal(next.vpn_key,first.vpn_key)
  assert.ok(Number(next.ends_at)>Number(first.ends_at)+27*86400)
  command(db,'renew','order.create',args)
  command(db,'read','order.get',{orderId:'renew'})
  assert.equal(db.prepare('SELECT ends_at FROM straus_subscriptions WHERE client_id=1').get()!.ends_at,next.ends_at)
  assert.equal(db.prepare('SELECT count(*) AS n FROM straus_stock').get()!.n,1)
  db.close()
})

test('unknown legacy expiry stays unknown until a new paid period; calendar month clamps end-of-month', () => {
  const db=setup(); credit(db,'seed',1000)
  db.exec("INSERT INTO straus_subscriptions(client_id,vpn_key) VALUES(1,'vmess://legacy')")
  assert.equal(command(db,'profile','profile').profile.subscription.endsAt,null)
  assert.equal(command(db,'renew','order.create',{kind:'subscription',tariffId:'1m',method:'balance'}).order.status,'fulfilled')
  assert.equal(command(db,'profile2','profile').profile.subscription.status,'active')
  const period=db.prepare("SELECT strftime('%Y-%m-%d',ends_at,'unixepoch') AS date FROM straus_period_calculation WHERE order_id=?")
  db.exec("INSERT INTO straus_orders(id,client_id,kind,tariff_id,method,amount,currency,status,paid_at) VALUES('jan',2,'subscription','1m','stars',99,'XTR','paid',unixepoch('2028-01-31T12:30:00Z'))")
  assert.equal(period.get('jan')!.date,'2028-02-29')
  db.close()
})
test('paid order without stock waits, fulfilment retry does not charge again', () => {
  const db=setup(); credit(db)
  const result=command(db,'a','order.create',{kind:'subscription',tariffId:'1m',method:'balance'})
  assert.equal(result.order.status,'awaiting_key')
  db.exec("INSERT INTO straus_stock(id,tariff_id,vpn_key,state) VALUES('k1','1m','vmess://fixture','free')")
  const next=command(db,'b','order.get',{orderId:'a'})
  assert.equal(next.order.status,'fulfilled')
  assert.equal(db.prepare('SELECT balance FROM straus_accounts WHERE client_id=1').get()!.balance,1)
  assert.equal(command(db,'c','order.get',{orderId:'a'},2).error,'not_found')
  db.close()
})
test('topup credits only matching verified payment once; rejects wrong amount/currency', () => {
  const db=setup()
  const created=command(db,'a','order.create',{kind:'topup',amountStars:100,method:'stars'})
  assert.equal(created.order.status,'pending')
  assert.equal(db.prepare('SELECT balance FROM straus_accounts WHERE client_id=1').get()!.balance,0)
  const event=db.prepare('INSERT INTO straus_payment_events(id,order_id,client_id,provider,currency,amount,invoice_id) VALUES(?,?,?,?,?,?,?)')
  assert.throws(()=>event.run('wrong','a',1,'stars','XTR',99,'invoice-a'))
  assert.throws(()=>event.run('wrong2','a',1,'stars','USDT',100,'invoice-a'))
  db.prepare("UPDATE straus_orders SET invoice_id='invoice-a' WHERE id='a'").run()
  event.run('paid','a',1,'stars','XTR',100,'invoice-a')
  assert.equal(command(db,'b','order.get',{orderId:'a'}).order.status,'fulfilled')
  assert.throws(()=>event.run('paid','a',1,'stars','XTR',100,'invoice-a'))
  assert.throws(()=>event.run('another','a',1,'stars','XTR',100,'invoice-a'))
  assert.equal(db.prepare('SELECT balance FROM straus_accounts WHERE client_id=1').get()!.balance,100)
  db.close()
})
test('gift can be claimed by one recipient, retries preserve it and stock absence does not lose it', () => {
  const db=setup(); credit(db)
  const result=command(db,'gift-order','order.create',{kind:'gift',tariffId:'1m',method:'balance'})
  assert.equal(result.order.status,'fulfilled')
  const token=db.prepare("SELECT token FROM straus_gifts WHERE order_id='gift-order'").get()!.token
  const first=command(db,'claim1','gift.claim',{token},2)
  assert.equal(first.order.status,'awaiting_key')
  assert.equal(command(db,'claim2','gift.claim',{token},1).error,'gift_claimed')
  db.exec("INSERT INTO straus_stock(id,tariff_id,vpn_key,state) VALUES('k1','1m','vmess://fixture','free')")
  assert.equal(command(db,'claim3','gift.claim',{token},2).order.status,'fulfilled')
  assert.equal(db.prepare('SELECT count(*) AS n FROM straus_ledger WHERE delta<0').get()!.n,1)
  db.close()
})
test('forged prices, unsupported actions and disabled commerce cannot mutate money', () => {
  const db=setup(); credit(db)
  assert.equal(command(db,'a','admin.credit',{}).error,'invalid_action')
  assert.equal(command(db,'b','order.create',{kind:'topup',amountStars:1,method:'stars'}).error,'invalid_order')
  db.exec("UPDATE straus_config SET value='0' WHERE name='commerce_enabled'")
  assert.equal(command(db,'c','order.create',{kind:'subscription',tariffId:'1m',method:'balance',price:0}).error,'unavailable')
  assert.equal(db.prepare('SELECT balance FROM straus_accounts WHERE client_id=1').get()!.balance,100)
  db.close()
})

test('invoice lease belongs to one worker; verified receipt settles the owned order once',()=>{
 const db=setup()
 command(db,'order','order.create',{kind:'topup',method:'stars',amountStars:100})
 assert.equal(command(db,'claim','invoice.claim',{orderId:'order'}).claimId,'claim')
 assert.equal(command(db,'claim-other','invoice.claim',{orderId:'order'}).claimId,null)
 assert.equal(command(db,'attach-wrong','invoice.attach',{orderId:'order',claimId:'wrong',invoiceId:'straus:order',invoiceUrl:'https://t.me/$fixture'}).error,'invalid_order')
 assert.equal(command(db,'attach','invoice.attach',{orderId:'order',claimId:'claim',invoiceId:'straus:order',invoiceUrl:'https://t.me/$fixture'}).order.invoiceUrl,'https://t.me/$fixture')
 const receipt={orderId:'order',paymentId:'charge-1',provider:'stars',currency:'XTR',amount:100,invoiceId:'straus:order',paidAt:Math.floor(Date.now()/1000)}
 assert.equal(command(db,'foreign','payment.confirm',receipt,2).error,'invalid_order')
 assert.equal(command(db,'wrong-amount','payment.confirm',{...receipt,amount:1}).error,'invalid_order')
 assert.equal(command(db,'confirm','payment.confirm',receipt).order.status,'fulfilled')
 assert.equal(command(db,'repeat','payment.confirm',receipt).order.status,'fulfilled')
 assert.equal(db.prepare('SELECT balance FROM straus_accounts WHERE client_id=1').get()!.balance,100)
 db.close()
})

test('Stars delivery is attempted once and receipts remain reconcilable after a lost send response',()=>{
 const db=setup()
 command(db,'order','order.create',{kind:'topup',method:'stars',amountStars:100})
 assert.equal(command(db,'first-attempt','invoice.claim',{orderId:'order'}).claimId,'first-attempt')
 db.exec('UPDATE straus_invoice_jobs SET claimed_at=unixepoch()-120')
 assert.equal(command(db,'retry-attempt','invoice.claim',{orderId:'order'}).claimId,null)
 const result=command(db,'confirm-without-attach','payment.confirm',{orderId:'order',paymentId:'charge',provider:'stars',currency:'XTR',amount:100,invoiceId:'straus:order',paidAt:Math.floor(Date.now()/1000)})
 assert.equal(result.order.status,'fulfilled')
 assert.equal(db.prepare('SELECT balance FROM straus_accounts WHERE client_id=1').get()!.balance,100)
 db.close()
})

test('unpaid Stars intent does not block another tariff or gift; delayed receipt preserves the actual paid time',()=>{
 const db=setup();credit(db,'gift-money',1000,2)
 command(db,'abandoned','order.create',{kind:'subscription',tariffId:'1m',method:'stars'})
 assert.equal(command(db,'another','order.create',{kind:'subscription',tariffId:'3m',method:'stars'}).order.status,'pending')
 command(db,'present','order.create',{kind:'gift',tariffId:'1m',method:'balance'},2)
 const token=db.prepare("SELECT token FROM straus_gifts WHERE order_id='present'").get()!.token
 assert.equal(command(db,'claim-present','gift.claim',{token}).order.status,'awaiting_key')
 db.exec("UPDATE straus_orders SET created_at=unixepoch()-864000,invoice_id='invoice' WHERE id='another'")
 const paidAt=Number(db.prepare('SELECT unixepoch()-432000 AS t').get()!.t)
 const receipt={orderId:'another',paymentId:'late',provider:'stars',currency:'XTR',amount:249,invoiceId:'invoice',paidAt}
 assert.equal(command(db,'confirmed','payment.confirm',receipt).order.status,'awaiting_key')
 assert.equal(db.prepare("SELECT paid_at FROM straus_orders WHERE id='another'").get()!.paid_at,paidAt)
 db.exec("INSERT INTO straus_stock(id,tariff_id,vpn_key,state) VALUES('key','3m','vmess://key','free')")
 command(db,'deliver','order.get',{orderId:'another'})
 assert.equal(db.prepare("SELECT starts_at FROM straus_period_grants WHERE order_id='another'").get()!.starts_at,paidAt)
 db.close()
})

test('attaching a key retains an existing verified period, but ignores an unverified date',()=>{
 const db=setup();credit(db,'one',1000);credit(db,'two',1000,2)
 const end=Number(db.prepare('SELECT unixepoch()+864000 AS t').get()!.t)
 db.prepare("INSERT INTO straus_subscriptions(client_id,status,ends_at,provider_verified) VALUES(1,'active',?,1),(2,'unknown',?,0)").run(end,end)
 db.exec("INSERT INTO straus_stock(id,tariff_id,vpn_key,state) VALUES('k1','1m','vmess://one','free'),('k2','1m','vmess://two','free')")
 const args={kind:'subscription',tariffId:'1m',method:'balance'}
 command(db,'one','order.create',args)
 command(db,'two','order.create',args,2)
 assert.equal(db.prepare("SELECT starts_at FROM straus_period_grants WHERE order_id='one'").get()!.starts_at,end)
 assert.ok(Number(db.prepare("SELECT starts_at FROM straus_period_grants WHERE order_id='two'").get()!.starts_at)<end)
 db.close()
})

test('shared legacy keys retain independent subscription periods; expired renewal starts now',()=>{
 const db=setup(); credit(db,'one',1000);credit(db,'two',1000,2)
 db.exec("INSERT INTO straus_subscriptions(client_id,vpn_key,status,ends_at,provider_verified) VALUES(1,'vmess://shared','expired',unixepoch()-86400,1),(2,'vmess://shared','unknown',NULL,0)")
 const before=Number(db.prepare('SELECT unixepoch() AS now').get()!.now)
 const args={kind:'subscription',tariffId:'3m',method:'balance'}
 assert.equal(command(db,'renew-one','order.create',args).order.status,'fulfilled')
 const start=Number(db.prepare("SELECT starts_at FROM straus_period_grants WHERE order_id='renew-one'").get()!.starts_at)
 assert.ok(start>=before && start<=Math.floor(Date.now()/1000))
 assert.equal(command(db,'other-profile','profile',{},2).profile.subscription.endsAt,null)
 assert.equal(command(db,'renew-two','order.create',{...args,tariffId:'12m'},2).order.status,'fulfilled')
 const rows=db.prepare('SELECT ends_at FROM straus_subscriptions ORDER BY client_id').all()
 assert.ok(Number(rows[1]!.ends_at)>Number(rows[0]!.ends_at))
 db.close()
})

test('only the owner and stored expired invoice can release a pending USDT order',()=>{
 const db=setup();db.exec("UPDATE straus_config SET value='1' WHERE name='usdt_enabled'")
 command(db,'order','order.create',{kind:'subscription',tariffId:'1m',method:'usdt'})
 db.exec("UPDATE straus_orders SET invoice_id='123' WHERE id='order'")
 assert.equal(command(db,'foreign-expire','order.expire',{orderId:'order',invoiceId:'123'},2).error,'invalid_order')
 assert.equal(command(db,'wrong-expire','order.expire',{orderId:'order',invoiceId:'124'}).error,'invalid_order')
 assert.equal(command(db,'expire','order.expire',{orderId:'order',invoiceId:'123'}).order.status,'expired')
 assert.equal(command(db,'next','order.create',{kind:'subscription',tariffId:'1m',method:'usdt'}).order.status,'pending')
 db.close()
})
