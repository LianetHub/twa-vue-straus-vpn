import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

test('reminders require provider dates, skip stale stages, invalidate after renewal and deduplicate dispatch',()=>{
 const db=new DatabaseSync(':memory:')
 for(const file of ['schema.sql','reminders.sql'])db.exec(readFileSync('salebot/'+file,'utf8'))
 db.exec("INSERT INTO straus_accounts(client_id,telegram_id) VALUES(1,'42'); INSERT INTO straus_subscriptions(client_id,vpn_key) VALUES(1,'vmess://fixture')")
 assert.equal(db.prepare('SELECT count(*) AS n FROM straus_reminders').get()!.n,0)
 const update=db.prepare("UPDATE straus_subscriptions SET status='active',provider_verified=1,ends_at=unixepoch()+?,revision=revision+1 WHERE client_id=1")
 update.run(80000)
 assert.equal(db.prepare('SELECT count(*) AS n FROM straus_reminders').get()!.n,3)
 assert.equal(db.prepare('SELECT count(*) AS n FROM straus_reminder_due').get()!.n,0)
 db.exec("UPDATE straus_config SET value='1' WHERE name='reminders_enabled'")
 assert.equal(db.prepare('SELECT stage FROM straus_reminder_due').get()!.stage,'24h')
 db.exec('INSERT INTO straus_reminder_dispatches(client_id,revision,stage) SELECT client_id,revision,stage FROM straus_reminder_due')
 assert.equal(db.prepare('SELECT count(*) AS n FROM straus_reminder_due').get()!.n,0)
 update.run(30000)
 assert.equal(db.prepare('SELECT stage FROM straus_reminder_due').get()!.stage,'10h')
 assert.throws(()=>db.exec('UPDATE straus_subscriptions SET ends_at=ends_at+10 WHERE client_id=1'),/revision/)
 update.run(200000)
 assert.equal(db.prepare('SELECT count(*) AS n FROM straus_reminder_due').get()!.n,0)
 update.run(-10)
 assert.equal(db.prepare('SELECT stage FROM straus_reminder_due').get()!.stage,'expired')
 db.close()
})
