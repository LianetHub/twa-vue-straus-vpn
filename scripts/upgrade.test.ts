import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'

test('accounting upgrade preserves existing key, balance and disabled flags and can be repeated',()=>{
 const db=new DatabaseSync(':memory:')
 const schema=readFileSync('salebot/schema.sql','utf8').replace('vpn_key TEXT,status','vpn_key TEXT UNIQUE,status')
 db.exec(schema)
 db.exec("INSERT INTO straus_accounts(client_id,telegram_id,balance) VALUES(1,'42',123),(2,'43',0)")
 db.exec("INSERT INTO straus_subscriptions(client_id,vpn_key) VALUES(1,'vmess://legacy')")
 const upgrade=readFileSync('salebot/upgrade-v1.sql','utf8')
 db.exec(upgrade);db.exec(upgrade)
 assert.equal(db.prepare('SELECT balance FROM straus_accounts WHERE client_id=1').get()!.balance,123)
 assert.equal(db.prepare('SELECT vpn_key FROM straus_subscriptions WHERE client_id=1').get()!.vpn_key,'vmess://legacy')
 db.exec("INSERT INTO straus_subscriptions(client_id,vpn_key) VALUES(2,'vmess://legacy')")
 assert.equal(db.prepare("SELECT value FROM straus_config WHERE name='commerce_enabled'").get()!.value,'0')
 assert.equal(db.prepare('PRAGMA integrity_check').get()!.integrity_check,'ok')
 db.close()
})
