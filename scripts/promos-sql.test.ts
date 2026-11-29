import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {test} from 'node:test'
function setup(){const db=new DatabaseSync(':memory:');db.exec(readFileSync('salebot/schema.sql','utf8'));db.exec(readFileSync('salebot/promos.sql','utf8'));return db}
function redeem(db:DatabaseSync,id:string,client=1,extra:Record<string,unknown>={}){
 const p={id,client,telegram:String(client+40),campaign:7,code:'welcome',bonus:30,max:2,used:0,already:0,...extra}
 db.prepare('INSERT OR IGNORE INTO straus_promo_requests(id,client_id,telegram_id,campaign_id,code,bonus,max_uses,legacy_uses,legacy_already) VALUES(:id,:client,:telegram,:campaign,:code,:bonus,:max,:used,:already)').run(p as never)
 return db.prepare('SELECT result FROM straus_promo_requests WHERE id=?').get(id)!.result
}
test('promos credit the shared balance once and enforce the final campaign slot atomically',()=>{
 const db=setup();assert.equal(redeem(db,'a'),1);assert.equal(redeem(db,'a'),1);assert.equal(redeem(db,'b'),2)
 assert.equal(db.prepare('SELECT balance FROM straus_accounts WHERE client_id=1').get()!.balance,30)
 assert.equal(redeem(db,'c',2),1);assert.equal(redeem(db,'d',3),0)
 assert.equal(db.prepare('SELECT used FROM straus_promos').get()!.used,2)
 assert.equal(db.prepare('SELECT count(*) n FROM straus_ledger').get()!.n,2);db.close()
})
test('historical promo usage and native per-client redemption prevent re-crediting old bonuses',()=>{
 const db=setup();assert.equal(redeem(db,'old',1,{used:1,already:1}),2)
 assert.equal(db.prepare('SELECT balance FROM straus_accounts WHERE client_id=1').get()!.balance,0)
 assert.equal(redeem(db,'new',2,{used:1}),1);assert.equal(redeem(db,'exhausted',3,{used:1}),0)
 assert.equal(db.prepare('SELECT used FROM straus_promos').get()!.used,2);db.close()
})
test('promo requests reject invalid amounts, mismatched identities and changed campaign codes',()=>{
 const db=setup();assert.equal(redeem(db,'bad',1,{bonus:-30}),0)
 assert.equal(redeem(db,'ok'),1)
 assert.equal(redeem(db,'identity',1,{telegram:'999'}),0)
 assert.equal(redeem(db,'code',2,{code:'another'}),0)
 assert.equal(db.prepare('SELECT count(*) n FROM straus_ledger').get()!.n,1);db.close()
})
