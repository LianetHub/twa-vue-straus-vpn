import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'

function setup() {
 const db=new DatabaseSync(':memory:')
 for(const name of ['schema','bridge','reminders']) db.exec(readFileSync(`salebot/${name}.sql`,'utf8'))
 // Installation must expose the worker through the same command transport.
 const file='salebot/worker.sql'
 try { db.exec(readFileSync(file,'utf8')) } catch(e) { if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e }
 db.exec("INSERT INTO straus_accounts(client_id,telegram_id) VALUES(1,'42'),(2,'43'); INSERT OR REPLACE INTO straus_config VALUES('worker_client_id','1')")
 return db
}
function cmd(db:DatabaseSync,id:string,action:string,args:object={},client=1) {
 db.prepare('INSERT INTO straus_commands(id,client_id,action,args) VALUES(?,?,?,?)').run(id,client,action,JSON.stringify(args))
 return JSON.parse(String(db.prepare('SELECT response FROM straus_commands WHERE id=?').get(id)!.response))
}

test('worker lease is exclusive, service-account only and inert before activation',()=>{
 const db=setup()
 assert.equal(cmd(db,'bad','worker.claim',{},2).error,'forbidden')
 assert.equal(cmd(db,'off','worker.claim').enabled,false)
 db.exec("INSERT OR REPLACE INTO straus_config VALUES('worker_enabled','1')")
 assert.equal(cmd(db,'a','worker.claim').lease,'a')
 assert.equal(cmd(db,'b','worker.claim').lease,null)
 assert.equal(cmd(db,'release-wrong','worker.release',{lease:'wrong'}).error,'lease_expired')
 assert.equal(cmd(db,'release-foreign','worker.release',{lease:'a'},2).error,'forbidden')
 assert.equal(db.prepare('SELECT lease FROM straus_worker_state').get()!.lease,'a')
 assert.equal(cmd(db,'release','worker.release',{lease:'a'}).released,true)
 assert.equal(cmd(db,'c','worker.claim').lease,'c')
 db.close()
})

test('Stars history persists page progress and settles verified receipts only at a complete scan',()=>{
 const db=setup(), id='a'.repeat(64), now=Math.floor(Date.now()/1000)
 db.exec("INSERT OR REPLACE INTO straus_config VALUES('worker_enabled','1'); INSERT INTO straus_orders(id,client_id,kind,method,amount,currency,invoice_id) VALUES('"+id+"',2,'topup','stars',100,'XTR','straus:"+id+"')")
 const lease=cmd(db,'claim','worker.claim').lease
 const receipt={id:'tx',telegramId:'43',orderId:id,amount:100,paidAt:now,refunded:false}
 cmd(db,'page1','worker.stars',{lease,offset:0,nextOffset:100,complete:false,receipts:[receipt]})
 assert.equal(db.prepare('SELECT balance FROM straus_accounts WHERE client_id=2').get()!.balance,0)
 assert.equal(cmd(db,'state','worker.state',{lease}).starsOffset,100)
 assert.equal(cmd(db,'stale','worker.stars',{lease,offset:0,nextOffset:0,complete:true,receipts:[]}).error,'stale_page')
 cmd(db,'page2','worker.stars',{lease,offset:100,nextOffset:0,complete:true,receipts:[]})
 assert.equal(db.prepare('SELECT balance FROM straus_accounts WHERE client_id=2').get()!.balance,100)
 cmd(db,'again','worker.stars',{lease,offset:0,nextOffset:0,complete:true,receipts:[receipt]})
 assert.equal(db.prepare('SELECT balance FROM straus_accounts WHERE client_id=2').get()!.balance,100)
 db.close()
})

test('refunded, wrong-owner and wrong-amount receipts cannot credit a pending order',()=>{
 for(const variant of ['refunded','payer','amount']) {
  const db=setup(),id='b'.repeat(64),now=Math.floor(Date.now()/1000)
  db.exec("INSERT OR REPLACE INTO straus_config VALUES('worker_enabled','1'); INSERT INTO straus_orders(id,client_id,kind,method,amount,currency,invoice_id) VALUES('"+id+"',2,'topup','stars',100,'XTR','straus:"+id+"')")
  const lease=cmd(db,'claim','worker.claim').lease
  cmd(db,'page','worker.stars',{lease,offset:0,nextOffset:0,complete:true,receipts:[{id:'tx',telegramId:variant==='payer'?'42':'43',orderId:id,amount:variant==='amount'?99:100,paidAt:now,refunded:false},...(variant==='refunded'?[{id:'tx',refunded:true}]:[])]})
  assert.equal(db.prepare('SELECT balance FROM straus_accounts WHERE client_id=2').get()!.balance,0)
  db.close()
 }
})

test('reminder worker claims each revision once and rejects a reminder after renewal',()=>{
 const db=setup()
 db.exec("INSERT OR REPLACE INTO straus_config VALUES('worker_enabled','1'),('reminders_enabled','1'); INSERT INTO straus_subscriptions(client_id,vpn_key,status,provider_verified,ends_at) VALUES(2,'vmess://fixture','active',1,unixepoch()+80000)")
 const lease=cmd(db,'claim','worker.claim').lease
 const state=cmd(db,'state','worker.state',{lease})
 assert.equal(state.reminder.stage,'24h')
 const args={lease,...state.reminder}
 assert.equal(cmd(db,'dispatch','worker.reminder.claim',args).claimed,true)
 assert.equal(cmd(db,'duplicate','worker.reminder.claim',args).claimed,false)
 db.exec('UPDATE straus_subscriptions SET revision=revision+1,ends_at=unixepoch()+30000 WHERE client_id=2')
 const next=cmd(db,'next','worker.state',{lease}).reminder
 db.exec('UPDATE straus_subscriptions SET revision=revision+1,ends_at=unixepoch()+200000 WHERE client_id=2')
 assert.equal(cmd(db,'stale','worker.reminder.claim',{lease,...next}).claimed,false)
 db.close()
})

test('worker does not accumulate fulfilment attempts while stock is empty',()=>{
 const db=setup()
 db.exec("INSERT OR REPLACE INTO straus_config VALUES('worker_enabled','1'); INSERT INTO straus_orders(id,client_id,kind,tariff_id,method,amount,currency,status,paid_at) VALUES('paid',2,'subscription','1m','stars',99,'XTR','awaiting_key',unixepoch())")
 const lease=cmd(db,'claim','worker.claim').lease
 for(let n=0;n<10;n++)cmd(db,'tick'+n,'worker.state',{lease})
 assert.equal(db.prepare('SELECT count(*) AS n FROM straus_fulfil_jobs').get()!.n,0)
 db.exec("INSERT INTO straus_stock(id,tariff_id,vpn_key,state) VALUES('s','1m','vmess://available','free')")
 cmd(db,'available','worker.state',{lease})
 assert.equal(db.prepare("SELECT status FROM straus_orders WHERE id='paid'").get()!.status,'fulfilled')
 assert.equal(db.prepare('SELECT count(*) AS n FROM straus_fulfil_jobs').get()!.n,0)
 db.close()
})

test('definitively rejected reminders become eligible after their retry delay',()=>{
 const db=setup()
 db.exec("INSERT OR REPLACE INTO straus_config VALUES('worker_enabled','1'),('reminders_enabled','1'); INSERT INTO straus_subscriptions(client_id,vpn_key,status,provider_verified,ends_at) VALUES(2,'vmess://test','active',1,unixepoch()+80000)")
 const lease=cmd(db,'claim','worker.claim').lease
 const reminder=cmd(db,'state','worker.state',{lease}).reminder
 assert.equal(cmd(db,'send','worker.reminder.claim',{lease,...reminder}).claimed,true)
 const result=cmd(db,'retry','worker.reminder.retry',{lease,...reminder,retryAfter:120})
 assert.equal(result.error,null)
 assert.equal(cmd(db,'waiting','worker.state',{lease}).reminder,null)
 db.exec('UPDATE straus_reminder_dispatches SET attempted_at=unixepoch()-180; UPDATE straus_reminder_retries SET retry_at=unixepoch()-1')
 assert.equal(cmd(db,'retry-send','worker.reminder.claim',{lease,...reminder}).claimed,true)
 assert.equal(cmd(db,'inflight','worker.state',{lease}).reminder,null)
 db.close()
})
