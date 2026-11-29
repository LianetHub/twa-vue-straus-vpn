import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { parseStarTransactions } from '../lib/telegram-payments.js'
import { checkLegacyCryptoInvoice } from '../lib/crypto-payments.js'

test('legacy Stars payloads enter the verified receipt inbox, unrelated payloads do not',()=>{
 const tx={id:'legacy-charge',amount:99,date:1795910401,source:{type:'user',transaction_type:'invoice_payment',user:{id:42},invoice_payload:'vpn_1m'}}
 assert.equal(parseStarTransactions({transactions:[tx]}).receipts.length,1)
 assert.equal((parseStarTransactions({transactions:[tx]}).receipts[0] as {orderId:string}).orderId,'legacy:1m')
 assert.equal(parseStarTransactions({transactions:[{...tx,source:{...tx.source,invoice_payload:'vpn_1m forged'}}]}).receipts.length,0)
})

test('legacy Crypto verification binds stored invoice, asset and allowed price and excludes old payments',async()=>{
 const cutoff=Math.floor(Date.now()/1000)-100
 const job={invoiceId:'123',tariffId:'1m',cutoverAt:cutoff}
 const invoice={invoice_id:123,currency_type:'crypto',asset:'USDT',amount:'1.50',status:'paid',paid_at:new Date((cutoff+10)*1000).toISOString()}
 const call=(value:unknown)=>async()=>({items:[value]})
 assert.deepEqual(await checkLegacyCryptoInvoice(job,call(invoice)),{status:'paid',amount:150,paidAt:cutoff+10})
 assert.equal((await checkLegacyCryptoInvoice(job,call({...invoice,paid_at:new Date((cutoff-1)*1000).toISOString()}))).status,'historical')
 for(const invalid of [{...invoice,invoice_id:124},{...invoice,asset:'TON'},{...invoice,amount:'0.99'},{...invoice,payload:'straus:'+'a'.repeat(64)}])await assert.rejects(checkLegacyCryptoInvoice(job,call(invalid)))
})

test('legacy Crypto confirmation uses the service lease and stored client, grants each invoice once',()=>{
 const db=setup(),now=Math.floor(Date.now()/1000)
 db.exec("UPDATE straus_config SET value='1' WHERE name='worker_enabled'; UPDATE straus_config SET value='1' WHERE name='worker_client_id'; INSERT INTO straus_legacy_crypto(invoice_id,client_id,telegram_id,tariff_id) VALUES('123',1,'42','1m');")
 const command=(id:string,action:string,args:object={},client=1)=>{
  db.prepare('INSERT INTO straus_commands(id,client_id,action,args) VALUES(?,?,?,?)').run(id,client,action,JSON.stringify(args))
  return JSON.parse(String(db.prepare('SELECT response FROM straus_commands WHERE id=?').get(id)!.response))
 }
 const {lease}=command('claim','worker.claim')
 assert.equal(command('forbidden','worker.legacy.next',{lease},2).error,'forbidden')
 assert.equal(command('badlease','worker.legacy.next',{lease:'other'}).error,'lease_expired')
 assert.equal(command('next','worker.legacy.next',{lease}).job.invoiceId,'123')
 assert.equal(command('underpay','worker.legacy.result',{lease,invoiceId:'123',status:'paid',paidAt:now-10,amount:1}).error,'invalid_receipt')
 assert.equal(command('paid','worker.legacy.result',{lease,invoiceId:'123',status:'paid',paidAt:now-10,amount:150}).ok,true)
 const end=db.prepare('SELECT ends_at FROM straus_subscriptions').get()!.ends_at
 command('duplicate','worker.legacy.result',{lease,invoiceId:'123',status:'paid',paidAt:now-10,amount:150})
 assert.equal(db.prepare('SELECT count(*) n FROM straus_payment_events').get()!.n,1)
 assert.equal(db.prepare('SELECT ends_at FROM straus_subscriptions').get()!.ends_at,end)
 db.close()
})

function setup(){
 const db=new DatabaseSync(':memory:')
 for(const file of ['schema.sql','reminders.sql','worker.sql','legacy-cutover.sql'])db.exec(readFileSync('salebot/'+file,'utf8'))
 db.exec("INSERT INTO straus_accounts(client_id,telegram_id) VALUES(1,'42'); INSERT INTO straus_subscriptions(client_id,vpn_key) VALUES(1,'vmess://existing'); INSERT INTO straus_legacy_ready(client_id,telegram_id) VALUES(1,'42'); UPDATE straus_config SET value=CAST(unixepoch()-100 AS TEXT) WHERE name='legacy_cutover_at';")
 return db
}
test('worker cannot outrun atomic import of the existing key and old referral reward',()=>{
 const db=setup(),now=Math.floor(Date.now()/1000)
 db.exec("DELETE FROM straus_legacy_ready; UPDATE straus_subscriptions SET vpn_key=NULL,revision=revision+1; INSERT INTO straus_accounts(client_id,telegram_id) VALUES(2,'43'); INSERT INTO straus_stock(id,tariff_id,vpn_key,state) VALUES('old','1m','vmess://native','free'),('new','1m','vmess://other','free');")
 db.prepare('INSERT INTO straus_star_receipts(id,telegram_id,order_id,amount,paid_at,refunded,cycle) VALUES(?,?,?,?,?,0,1)').run('receipt','42','legacy:1m',99,now-10)
 db.exec('UPDATE straus_worker_state SET stars_cycle=stars_cycle+1')
 assert.equal(db.prepare('SELECT count(*) n FROM straus_orders').get()!.n,0)
 db.prepare(readFileSync('salebot/legacy-registration.sql','utf8')).run({client:1,telegram:'42',key:'vmess://native',referrer:2,rewarded:1,invoice:'',tariff:''})
 db.exec('UPDATE straus_worker_state SET stars_cycle=stars_cycle+1')
 assert.equal(db.prepare('SELECT vpn_key FROM straus_subscriptions WHERE client_id=1').get()!.vpn_key,'vmess://native')
 assert.equal(db.prepare("SELECT state FROM straus_stock WHERE id='old'").get()!.state,'issued')
 assert.equal(db.prepare("SELECT state FROM straus_stock WHERE id='new'").get()!.state,'free')
 assert.equal(db.prepare('SELECT balance FROM straus_accounts WHERE client_id=2').get()!.balance,0)
 assert.equal(db.prepare('SELECT count(*) n FROM straus_legacy_imports').get()!.n,0,'Native keys must not remain in import history')
 db.close()
})
test('late legacy Stars receipts grant once only after a full scan and never regrant historical/refunded/wrong-price payments',()=>{
 const db=setup()
 const insert=db.prepare('INSERT INTO straus_star_receipts(id,telegram_id,order_id,amount,paid_at,refunded,cycle) VALUES(?,?,?,?,?,?,1)')
 const now=Math.floor(Date.now()/1000)
 insert.run('old','42','legacy:1m',99,now-200,0)
 insert.run('refund','42','legacy:1m',99,now-10,1)
 insert.run('wrong-price','42','legacy:1m',1,now-10,0)
 insert.run('unknown','999','legacy:1m',99,now-10,0)
 insert.run('valid','42','legacy:1m',99,now-10,0)
 assert.equal(db.prepare('SELECT count(*) n FROM straus_orders').get()!.n,0)
 db.exec('UPDATE straus_worker_state SET stars_cycle=stars_cycle+1')
 assert.equal(db.prepare('SELECT count(*) n FROM straus_orders').get()!.n,1)
 assert.equal(db.prepare('SELECT status FROM straus_orders').get()!.status,'fulfilled')
 const end=db.prepare('SELECT ends_at FROM straus_subscriptions').get()!.ends_at
 db.exec('UPDATE straus_worker_state SET stars_cycle=stars_cycle+1')
 assert.equal(db.prepare('SELECT ends_at FROM straus_subscriptions').get()!.ends_at,end)
 insert.run('second-payment','42','legacy:1m',150,now-5,0)
 db.exec('UPDATE straus_worker_state SET stars_cycle=stars_cycle+1')
 assert.equal(db.prepare('SELECT count(*) n FROM straus_period_grants').get()!.n,2)
 assert.ok(Number(db.prepare('SELECT ends_at FROM straus_subscriptions').get()!.ends_at)>Number(end))
 db.close()
})
