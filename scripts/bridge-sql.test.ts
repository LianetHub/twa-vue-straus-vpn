import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { acceptRequestSql, responseSql } from '../lib/bridge-queries.js'

test('calculator bridge authenticates nonce, identity, expiry and command arguments',()=>{
 const db=new DatabaseSync(':memory:')
 for(const file of ['schema.sql','bridge.sql'])db.exec(readFileSync('salebot/'+file,'utf8'))
 const request={version:1,nonce:'a'.repeat(32),id:'b'.repeat(64),clientId:1,telegramId:'42',action:'profile',args:{},expiresAt:Math.floor(Date.now()/1000)+50}
 const run=(overrides={})=>db.prepare(acceptRequestSql).run({request:'v1:'+JSON.stringify({...request,...overrides}),question:'twa_v1_'+request.nonce,client:1,telegram:'42',key:'',refPaid:'',referrer:''})
 for(const invalid of [{clientId:2},{telegramId:'43'},{expiresAt:0},{nonce:'c'.repeat(32)},{action:'admin.credit'},{args:'malicious'},{id:"';DROP TABLE straus_accounts;--"}])run(invalid)
 assert.equal(db.prepare('SELECT count(*) AS n FROM straus_accounts').get()!.n,0)
 run();run()
 assert.equal(db.prepare('SELECT count(*) AS n FROM straus_commands').get()!.n,1)
 const response=db.prepare(responseSql)
 assert.equal(response.get({question:'twa_v1_'+request.nonce,client:2,telegram:'42'}),undefined)
 const own=response.get({question:'twa_v1_'+request.nonce,client:1,telegram:'42'})!
 assert.equal(JSON.parse(String(Object.values(own)[0]).slice(3)).result.profile.balanceStars,null)
 db.close()
})

test('native referral binding accepts an existing inviter once and rejects self or nonexistent IDs',()=>{
 const db=new DatabaseSync(':memory:')
 for(const file of ['schema.sql','bridge.sql'])db.exec(readFileSync('salebot/'+file,'utf8'))
 db.exec("INSERT INTO straus_accounts(client_id,telegram_id) VALUES(1,'42'),(2,'43'),(3,'44')")
 const put=db.prepare("INSERT INTO straus_requests(nonce,client_id,telegram_id,command_id,action,args) VALUES(?,1,'42',?,'profile',?)")
 for(const ref of [1,999,'2bad'])put.run(String(ref),String(ref),JSON.stringify({_legacyReferrer:ref}))
 assert.equal(db.prepare('SELECT referrer_id FROM straus_accounts WHERE client_id=1').get()!.referrer_id,null)
 put.run('valid','valid',JSON.stringify({_legacyReferrer:2}))
 assert.equal(db.prepare('SELECT referrer_id FROM straus_accounts WHERE client_id=1').get()!.referrer_id,2)
 put.run('replacement','replacement',JSON.stringify({_legacyReferrer:3}))
 assert.equal(db.prepare('SELECT referrer_id FROM straus_accounts WHERE client_id=1').get()!.referrer_id,2)
 db.close()
})

test('bridge imports the native client key before renewal without inventing or overwriting dates',()=>{
 const db=new DatabaseSync(':memory:')
 for(const file of ['schema.sql','bridge.sql'])db.exec(readFileSync('salebot/'+file,'utf8'))
 db.exec("INSERT INTO straus_accounts(client_id,telegram_id) VALUES(1,'42'); INSERT INTO straus_stock(id,tariff_id,vpn_key,state) VALUES('old','1m','vmess://legacy','free')")
 const put=db.prepare('INSERT INTO straus_requests(nonce,client_id,telegram_id,command_id,action,args) VALUES(?,1,\'42\',?,\'profile\',?)')
 put.run('n','c',JSON.stringify({_legacyKey:'vmess://legacy',_legacyRewarded:1}))
 assert.equal(String(db.prepare("SELECT args FROM straus_requests WHERE nonce='n'").get()!.args).includes('vmess://'),false)
 assert.equal(String(db.prepare("SELECT response FROM straus_commands WHERE id='c'").get()!.response).includes('vmess://'),false)
 const wire=db.prepare(responseSql).get({question:'twa_v1_n',client:1,telegram:'42'})!
 assert.equal(JSON.parse(String(Object.values(wire)[0]).slice(3)).result.profile.subscription.vpnKey,'vmess://legacy')
 assert.equal(db.prepare('SELECT vpn_key FROM straus_subscriptions WHERE client_id=1').get()?.vpn_key,'vmess://legacy')
 assert.equal(db.prepare('SELECT ends_at FROM straus_subscriptions WHERE client_id=1').get()?.ends_at,null)
 assert.equal(db.prepare("SELECT state FROM straus_stock WHERE id='old'").get()?.state,'issued')
 assert.equal(db.prepare('SELECT referral_rewarded FROM straus_accounts WHERE client_id=1').get()?.referral_rewarded,1)
 db.exec("UPDATE straus_subscriptions SET status='active',provider_verified=1,ends_at=unixepoch()+100000,revision=revision+1 WHERE client_id=1")
 put.run('next','next',JSON.stringify({_legacyKey:'vmess://different',_legacyRewarded:0}))
 assert.equal(db.prepare('SELECT vpn_key FROM straus_subscriptions WHERE client_id=1').get()?.vpn_key,'vmess://legacy')
 assert.equal(db.prepare('SELECT status FROM straus_subscriptions WHERE client_id=1').get()?.status,'active')
 db.close()
})
