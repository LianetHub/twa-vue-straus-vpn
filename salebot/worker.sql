-- Service-only background reconciliation. No public HTTP route accepts these actions.
INSERT OR IGNORE INTO straus_config VALUES('worker_enabled','0'),('worker_client_id','');
CREATE TABLE IF NOT EXISTS straus_worker_state(
 id INTEGER PRIMARY KEY CHECK(id=1),lease TEXT,lease_until INTEGER NOT NULL DEFAULT 0,
 stars_offset INTEGER NOT NULL DEFAULT 0,stars_cycle INTEGER NOT NULL DEFAULT 1,
 last_completed_at INTEGER,last_run_at INTEGER
);
INSERT OR IGNORE INTO straus_worker_state(id) VALUES(1);
CREATE TABLE IF NOT EXISTS straus_star_receipts(
 id TEXT PRIMARY KEY,telegram_id TEXT,order_id TEXT,amount INTEGER,paid_at INTEGER,
 refunded INTEGER NOT NULL DEFAULT 0,cycle INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS straus_worker_checks(order_id TEXT PRIMARY KEY,checked_at INTEGER NOT NULL);
CREATE TRIGGER IF NOT EXISTS straus_worker_execute AFTER INSERT ON straus_commands
WHEN NEW.action LIKE 'worker.%' AND NEW.action NOT LIKE 'worker.legacy.%' BEGIN
 UPDATE straus_commands SET response=json_object('error',CASE
 WHEN CAST(NEW.client_id AS TEXT)<>COALESCE((SELECT value FROM straus_config WHERE name='worker_client_id'),'') THEN 'forbidden'
 WHEN NEW.action NOT IN('worker.claim','worker.state','worker.stars','worker.touch','worker.release','worker.reminder.claim','worker.reminder.done','worker.reminder.retry') THEN 'invalid_action'
 WHEN NEW.action<>'worker.claim' AND NOT EXISTS(SELECT 1 FROM straus_worker_state WHERE lease=json_extract(NEW.args,'$.lease') AND lease_until>unixepoch()) THEN 'lease_expired'
 ELSE NULL END) WHERE id=NEW.id;

 UPDATE straus_worker_state SET lease=NEW.id,lease_until=unixepoch()+180,last_run_at=unixepoch()
 WHERE NEW.action='worker.claim' AND lease_until<=unixepoch()
 AND (SELECT value FROM straus_config WHERE name='worker_enabled')='1'
 AND (SELECT json_extract(response,'$.error') FROM straus_commands WHERE id=NEW.id) IS NULL;
 UPDATE straus_commands SET response=json_object('enabled',json(CASE WHEN (SELECT value FROM straus_config WHERE name='worker_enabled')='1' THEN 'true' ELSE 'false' END),
 'lease',(SELECT lease FROM straus_worker_state WHERE lease=NEW.id))
 WHERE id=NEW.id AND NEW.action='worker.claim' AND json_extract(response,'$.error') IS NULL;

 UPDATE straus_commands SET response=json_object('starsOffset',(SELECT stars_offset FROM straus_worker_state),
 'crypto',json(COALESCE((SELECT json_object('clientId',o.client_id,'telegramId',a.telegram_id,'order',json(p.body))
 FROM straus_orders o JOIN straus_accounts a ON a.client_id=o.client_id JOIN straus_order_public p ON p.id=o.id
 LEFT JOIN straus_worker_checks w ON w.order_id=o.id
 WHERE o.method='usdt' AND o.status='pending' AND o.invoice_id IS NOT NULL
 AND COALESCE(w.checked_at,0)<unixepoch()-60
 ORDER BY COALESCE(w.checked_at,0),o.created_at,o.id LIMIT 1),'null')),
 'reminder',json(COALESCE((SELECT json_object('clientId',client_id,'revision',revision,'stage',stage,'telegramId',telegram_id,'endsAt',ends_at)
 FROM straus_reminder_due ORDER BY due_at,client_id LIMIT 1),'null')))
 WHERE id=NEW.id AND NEW.action='worker.state' AND json_extract(response,'$.error') IS NULL;

 UPDATE straus_commands SET response=json_object('error','stale_page') WHERE id=NEW.id AND NEW.action='worker.stars'
 AND json_extract(response,'$.error') IS NULL AND (
 json_type(NEW.args,'$.offset') IS NOT 'integer' OR json_extract(NEW.args,'$.offset')<>(SELECT stars_offset FROM straus_worker_state)
 OR json_type(NEW.args,'$.receipts') IS NOT 'array' OR json_array_length(NEW.args,'$.receipts')>100
 OR json_type(NEW.args,'$.complete') NOT IN('true','false')
 OR json_type(NEW.args,'$.nextOffset') IS NOT 'integer'
 OR json_extract(NEW.args,'$.nextOffset')<>CASE WHEN json_extract(NEW.args,'$.complete')=1 THEN 0 ELSE json_extract(NEW.args,'$.offset')+100 END);
 INSERT INTO straus_star_receipts(id,telegram_id,order_id,amount,paid_at,refunded,cycle)
 SELECT json_extract(j.value,'$.id'),json_extract(j.value,'$.telegramId'),json_extract(j.value,'$.orderId'),
 json_extract(j.value,'$.amount'),json_extract(j.value,'$.paidAt'),json_extract(j.value,'$.refunded'),s.stars_cycle
 FROM json_each(NEW.args,'$.receipts') j CROSS JOIN straus_worker_state s
 WHERE NEW.action='worker.stars' AND (SELECT json_extract(response,'$.error') FROM straus_commands WHERE id=NEW.id) IS NULL
 AND length(json_extract(j.value,'$.id')) BETWEEN 1 AND 256
 ON CONFLICT(id) DO UPDATE SET refunded=max(straus_star_receipts.refunded,excluded.refunded);
 -- A complete provider scan is required before using receipts; later refunds stay visible for operator review.
 INSERT INTO straus_payment_events(id,order_id,client_id,provider,currency,amount,invoice_id,created_at)
 SELECT 'stars:'||r.id,o.id,o.client_id,'stars','XTR',o.amount,o.invoice_id,r.paid_at
 FROM straus_star_receipts r JOIN straus_orders o ON o.id=r.order_id JOIN straus_accounts a ON a.client_id=o.client_id
 WHERE NEW.action='worker.stars' AND json_extract(NEW.args,'$.complete')=1
 AND (SELECT json_extract(response,'$.error') FROM straus_commands WHERE id=NEW.id) IS NULL
 AND r.refunded=0 AND r.telegram_id=a.telegram_id AND r.amount=o.amount
 AND typeof(r.paid_at)='integer' AND r.paid_at BETWEEN o.created_at AND unixepoch()+60
 AND o.method='stars' AND o.currency='XTR' AND o.status='pending' AND o.invoice_id='straus:'||o.id
 AND NOT EXISTS(SELECT 1 FROM straus_payment_events e WHERE e.order_id=o.id OR e.id='stars:'||r.id)
 AND r.id=(SELECT min(r2.id) FROM straus_star_receipts r2 WHERE r2.order_id=o.id AND r2.refunded=0 AND r2.telegram_id=a.telegram_id AND r2.amount=o.amount AND r2.paid_at BETWEEN o.created_at AND unixepoch()+60);
 UPDATE straus_worker_state SET stars_offset=json_extract(NEW.args,'$.nextOffset'),
 stars_cycle=stars_cycle+json_extract(NEW.args,'$.complete'),
 last_completed_at=CASE WHEN json_extract(NEW.args,'$.complete')=1 THEN unixepoch() ELSE last_completed_at END
 WHERE NEW.action='worker.stars' AND (SELECT json_extract(response,'$.error') FROM straus_commands WHERE id=NEW.id) IS NULL;
 UPDATE straus_commands SET response=json_object('stored',json('true'))
 WHERE id=NEW.id AND NEW.action='worker.stars' AND json_extract(response,'$.error') IS NULL;

 INSERT INTO straus_worker_checks(order_id,checked_at)
 SELECT json_extract(NEW.args,'$.orderId'),unixepoch() WHERE NEW.action='worker.touch'
 AND (SELECT json_extract(response,'$.error') FROM straus_commands WHERE id=NEW.id) IS NULL
 ON CONFLICT(order_id) DO UPDATE SET checked_at=excluded.checked_at;
 INSERT INTO straus_fulfil_jobs(order_id) SELECT o.id FROM straus_orders o
 WHERE o.status IN('paid','awaiting_key') AND o.kind IN('subscription','redemption') AND NEW.action='worker.state'
 AND (EXISTS(SELECT 1 FROM straus_subscriptions s WHERE s.client_id=o.client_id AND s.vpn_key IS NOT NULL)
 OR EXISTS(SELECT 1 FROM straus_stock s WHERE s.tariff_id=o.tariff_id AND s.state='free'))
 AND (SELECT json_extract(response,'$.error') FROM straus_commands WHERE id=NEW.id) IS NULL
 ORDER BY o.paid_at,o.id LIMIT 20;

 INSERT INTO straus_reminder_dispatches(client_id,revision,stage)
 SELECT client_id,revision,stage FROM straus_reminder_due
 WHERE NEW.action='worker.reminder.claim' AND client_id=json_extract(NEW.args,'$.clientId')
 AND revision=json_extract(NEW.args,'$.revision') AND stage=json_extract(NEW.args,'$.stage')
 AND (SELECT json_extract(response,'$.error') FROM straus_commands WHERE id=NEW.id) IS NULL
 ON CONFLICT(client_id,revision,stage) DO UPDATE SET attempted_at=unixepoch();
 UPDATE straus_commands SET response=json_object('claimed',json(CASE WHEN changes()=1 THEN 'true' ELSE 'false' END))
 WHERE id=NEW.id AND NEW.action='worker.reminder.claim' AND json_extract(response,'$.error') IS NULL;
 UPDATE straus_reminder_dispatches SET telegram_message_id=CAST(json_extract(NEW.args,'$.messageId') AS TEXT)
 WHERE NEW.action='worker.reminder.done' AND client_id=json_extract(NEW.args,'$.clientId')
 AND revision=json_extract(NEW.args,'$.revision') AND stage=json_extract(NEW.args,'$.stage')
 AND json_type(NEW.args,'$.messageId')='integer' AND json_extract(NEW.args,'$.messageId')>0
 AND (SELECT json_extract(response,'$.error') FROM straus_commands WHERE id=NEW.id) IS NULL;
 UPDATE straus_reminders SET sent_at=unixepoch() WHERE NEW.action='worker.reminder.done'
 AND (SELECT json_extract(response,'$.error') FROM straus_commands WHERE id=NEW.id) IS NULL
 AND EXISTS(SELECT 1 FROM straus_reminder_dispatches d WHERE d.client_id=straus_reminders.client_id AND d.revision=straus_reminders.revision AND d.stage=straus_reminders.stage AND d.telegram_message_id IS NOT NULL);

 INSERT INTO straus_reminder_retries(client_id,revision,stage,retry_at)
 SELECT d.client_id,d.revision,d.stage,unixepoch()+json_extract(NEW.args,'$.retryAfter') FROM straus_reminder_dispatches d
 WHERE NEW.action='worker.reminder.retry' AND d.client_id=json_extract(NEW.args,'$.clientId')
 AND d.revision=json_extract(NEW.args,'$.revision') AND d.stage=json_extract(NEW.args,'$.stage') AND d.telegram_message_id IS NULL
 AND json_type(NEW.args,'$.retryAfter')='integer' AND json_extract(NEW.args,'$.retryAfter') BETWEEN 30 AND 86400
 AND (SELECT json_extract(response,'$.error') FROM straus_commands WHERE id=NEW.id) IS NULL
 ON CONFLICT(client_id,revision,stage) DO UPDATE SET retry_at=excluded.retry_at,attempts=attempts+1;

 UPDATE straus_worker_state SET lease=NULL,lease_until=0
 WHERE NEW.action='worker.release' AND lease=json_extract(NEW.args,'$.lease')
 AND (SELECT json_extract(response,'$.error') FROM straus_commands WHERE id=NEW.id) IS NULL;
 UPDATE straus_commands SET response=json_object('released',json(CASE WHEN changes()=1 THEN 'true' ELSE 'false' END))
 WHERE id=NEW.id AND NEW.action='worker.release' AND json_extract(response,'$.error') IS NULL;
END;
