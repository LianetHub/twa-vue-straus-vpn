import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {test} from 'node:test'

test('native trial activation records exactly three days once and reserves its inventory key',()=>{
 const db=new DatabaseSync(':memory:')
 for(const file of ['schema','reminders','trial'])db.exec(readFileSync(`salebot/${file}.sql`,'utf8'))
 db.exec("INSERT INTO straus_stock(id,tariff_id,vpn_key,state) VALUES('trial-key','trial','vmess://test','free')")
 const insert=db.prepare('INSERT OR IGNORE INTO straus_trial_grants(client_id,telegram_id,vpn_key) VALUES(?,?,?)')
 insert.run(1,'42','vmess://test')
 const sub=db.prepare('SELECT * FROM straus_subscriptions WHERE client_id=1').get()!
 const grant=db.prepare('SELECT * FROM straus_trial_grants WHERE client_id=1').get()!
 assert.equal(sub.status,'trial');assert.equal(sub.provider_verified,1)
 assert.equal(sub.ends_at,Number(grant.activated_at)+259200)
 assert.equal(db.prepare("SELECT state FROM straus_stock WHERE id='trial-key'").get()!.state,'issued')
 insert.run(1,'42','vmess://test')
 assert.equal(db.prepare('SELECT ends_at FROM straus_subscriptions WHERE client_id=1').get()!.ends_at,sub.ends_at)
 db.exec("UPDATE straus_subscriptions SET status='active',ends_at=unixepoch()+999999,revision=revision+1 WHERE client_id=1")
 insert.run(1,'42','vmess://another')
 assert.equal(db.prepare('SELECT status FROM straus_subscriptions WHERE client_id=1').get()!.status,'active')
 insert.run(2,'43','')
 assert.equal(db.prepare('SELECT count(*) AS n FROM straus_trial_grants WHERE client_id=2').get()!.n,0)
 db.close()
})

test('a topup or a gift purchase does not prevent a first trial from getting dates',()=>{
 for(const kind of ['topup','gift']) {
 const db=new DatabaseSync(':memory:')
 for(const file of ['schema','reminders','trial'])db.exec(readFileSync(`salebot/${file}.sql`,'utf8'))
 db.exec(`INSERT INTO straus_accounts(client_id,telegram_id) VALUES(1,'42');
 INSERT INTO straus_orders(id,client_id,kind,tariff_id,method,amount,currency,invoice_id) VALUES('order',1,'${kind}','1m','stars',99,'XTR','invoice');
 INSERT INTO straus_payment_events(id,order_id,client_id,provider,currency,amount,invoice_id) VALUES('receipt','order',1,'stars','XTR',99,'invoice');
 INSERT INTO straus_trial_grants(client_id,telegram_id,vpn_key) VALUES(1,'42','vmess://trial')`)
 assert.equal(db.prepare('SELECT status FROM straus_subscriptions WHERE client_id=1').get()?.status,'trial')
 db.close()
 }
})
