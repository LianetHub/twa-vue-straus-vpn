-- Install before switching legacy fulfilment blocks. A zero cutoff disables imports.
INSERT OR IGNORE INTO straus_config(name,value) VALUES('legacy_cutover_at','0'),('timer_enabled','0');
CREATE TABLE IF NOT EXISTS straus_legacy_prices(
 tariff_id TEXT NOT NULL,stars INTEGER NOT NULL,usdt_cents INTEGER NOT NULL,
 PRIMARY KEY(tariff_id,stars,usdt_cents)
);
-- Both invoice generations already sent by the old bot must be honoured.
INSERT OR IGNORE INTO straus_legacy_prices VALUES
 ('1m',99,150),('3m',249,400),('6m',449,700),('12m',790,1200),
 ('1m',150,250),('3m',390,650),('6m',690,1150),('12m',1190,2000);
CREATE TABLE IF NOT EXISTS straus_legacy_crypto(
 invoice_id TEXT PRIMARY KEY,client_id INTEGER NOT NULL,telegram_id TEXT NOT NULL,tariff_id TEXT NOT NULL,
 checked_at INTEGER NOT NULL DEFAULT 0,state TEXT NOT NULL DEFAULT 'pending'
 CHECK(state IN('pending','processed','historical','expired'))
);
CREATE TABLE IF NOT EXISTS straus_legacy_ready(client_id INTEGER PRIMARY KEY,telegram_id TEXT NOT NULL,ready_at INTEGER NOT NULL DEFAULT(unixepoch()));
CREATE TABLE IF NOT EXISTS straus_legacy_imports(client_id INTEGER PRIMARY KEY,telegram_id TEXT NOT NULL,vpn_key TEXT,referrer_id INTEGER,rewarded INTEGER,invoice_id TEXT,tariff_id TEXT);
CREATE TRIGGER IF NOT EXISTS straus_legacy_import AFTER INSERT ON straus_legacy_imports BEGIN
 INSERT INTO straus_accounts(client_id,telegram_id) VALUES(NEW.client_id,NEW.telegram_id)
 ON CONFLICT(client_id) DO UPDATE SET telegram_id=excluded.telegram_id WHERE straus_accounts.telegram_id='legacy:'||NEW.client_id;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM straus_accounts WHERE client_id=NEW.client_id AND telegram_id=NEW.telegram_id) THEN RAISE(ABORT,'identity_mismatch') END;
 INSERT INTO straus_subscriptions(client_id,vpn_key)
 SELECT NEW.client_id,NEW.vpn_key WHERE NEW.vpn_key LIKE 'vmess://%' AND length(NEW.vpn_key) BETWEEN 9 AND 65536
 ON CONFLICT(client_id) DO UPDATE SET vpn_key=excluded.vpn_key,revision=revision+1 WHERE straus_subscriptions.vpn_key IS NULL;
 UPDATE straus_stock SET state='issued',client_id=NEW.client_id WHERE state='free'
 AND (vpn_key=NEW.vpn_key OR vpn_key=(SELECT vpn_key FROM straus_subscriptions WHERE client_id=NEW.client_id));
 INSERT OR IGNORE INTO straus_accounts(client_id,telegram_id)
 SELECT NEW.referrer_id,'legacy:'||NEW.referrer_id WHERE NEW.referrer_id>0 AND NEW.referrer_id<>NEW.client_id;
 UPDATE straus_accounts SET referral_rewarded=max(referral_rewarded,CASE WHEN NEW.rewarded=1 THEN 1 ELSE 0 END),
 referrer_id=COALESCE(referrer_id,CASE WHEN NEW.referrer_id>0 AND NEW.referrer_id<>NEW.client_id THEN NEW.referrer_id ELSE NULL END)
 WHERE client_id=NEW.client_id;
 INSERT OR IGNORE INTO straus_legacy_crypto(invoice_id,client_id,telegram_id,tariff_id)
 SELECT NEW.invoice_id,NEW.client_id,NEW.telegram_id,NEW.tariff_id
 WHERE length(NEW.invoice_id) BETWEEN 1 AND 20 AND NEW.invoice_id NOT GLOB '*[^0-9]*' AND CAST(NEW.invoice_id AS INTEGER)>0
 AND NEW.tariff_id IN('1m','3m','6m','12m');
 INSERT OR REPLACE INTO straus_legacy_ready(client_id,telegram_id) VALUES(NEW.client_id,NEW.telegram_id);
 DELETE FROM straus_legacy_imports WHERE client_id=NEW.client_id;
END;
CREATE TRIGGER IF NOT EXISTS straus_legacy_stars AFTER UPDATE OF stars_cycle ON straus_worker_state
WHEN NEW.stars_cycle>OLD.stars_cycle AND CAST((SELECT value FROM straus_config WHERE name='legacy_cutover_at') AS INTEGER)>0 BEGIN
 INSERT INTO straus_orders(id,client_id,kind,tariff_id,method,amount,currency,invoice_id,created_at)
 SELECT lower(hex(randomblob(32))),a.client_id,'subscription',substr(r.order_id,8),'stars',r.amount,'XTR','legacy:'||r.id,
 CAST((SELECT value FROM straus_config WHERE name='legacy_cutover_at') AS INTEGER)
 FROM straus_star_receipts r JOIN straus_accounts a ON a.telegram_id=r.telegram_id
 JOIN straus_legacy_ready ready ON ready.client_id=a.client_id AND ready.telegram_id=a.telegram_id
 WHERE r.refunded=0 AND r.paid_at BETWEEN CAST((SELECT value FROM straus_config WHERE name='legacy_cutover_at') AS INTEGER) AND unixepoch()+60
 AND r.order_id IN('legacy:1m','legacy:3m','legacy:6m','legacy:12m')
 AND EXISTS(SELECT 1 FROM straus_legacy_prices p WHERE p.tariff_id=substr(r.order_id,8) AND p.stars=r.amount)
 AND NOT EXISTS(SELECT 1 FROM straus_orders o WHERE o.method='stars' AND o.invoice_id='legacy:'||r.id)
 AND NOT EXISTS(SELECT 1 FROM straus_payment_events e WHERE e.id='stars:'||r.id);
 INSERT INTO straus_payment_events(id,order_id,client_id,provider,currency,amount,invoice_id,created_at)
 SELECT 'stars:'||r.id,o.id,o.client_id,'stars','XTR',r.amount,o.invoice_id,r.paid_at
 FROM straus_star_receipts r JOIN straus_orders o ON o.method='stars' AND o.invoice_id='legacy:'||r.id
 JOIN straus_accounts a ON a.client_id=o.client_id AND a.telegram_id=r.telegram_id
 WHERE r.refunded=0 AND o.status='pending' AND r.amount=o.amount
 AND r.paid_at BETWEEN o.created_at AND unixepoch()+60
 AND NOT EXISTS(SELECT 1 FROM straus_payment_events e WHERE e.id='stars:'||r.id OR e.order_id=o.id);
END;
CREATE TRIGGER IF NOT EXISTS straus_legacy_worker AFTER INSERT ON straus_commands
WHEN NEW.action LIKE 'worker.legacy.%' BEGIN
 UPDATE straus_commands SET response=json_object('error',CASE
 WHEN CAST(NEW.client_id AS TEXT)<>COALESCE((SELECT value FROM straus_config WHERE name='worker_client_id'),'') THEN 'forbidden'
 WHEN NOT EXISTS(SELECT 1 FROM straus_worker_state WHERE lease=json_extract(NEW.args,'$.lease') AND lease_until>unixepoch()) THEN 'lease_expired'
 WHEN NEW.action NOT IN('worker.legacy.next','worker.legacy.touch','worker.legacy.result') THEN 'invalid_action'
 ELSE NULL END) WHERE id=NEW.id;
 UPDATE straus_commands SET response=json_object('job',json(COALESCE((SELECT json_object(
 'invoiceId',invoice_id,'tariffId',tariff_id,'cutoverAt',CAST((SELECT value FROM straus_config WHERE name='legacy_cutover_at') AS INTEGER))
 FROM straus_legacy_crypto WHERE state='pending' AND checked_at<unixepoch()-60
 AND CAST((SELECT value FROM straus_config WHERE name='legacy_cutover_at') AS INTEGER)>0
 ORDER BY checked_at,invoice_id LIMIT 1),'null')))
 WHERE id=NEW.id AND NEW.action='worker.legacy.next' AND json_extract(response,'$.error') IS NULL;
 UPDATE straus_legacy_crypto SET checked_at=unixepoch() WHERE invoice_id=json_extract(NEW.args,'$.invoiceId') AND state='pending'
 AND NEW.action='worker.legacy.touch' AND (SELECT json_extract(response,'$.error') FROM straus_commands WHERE id=NEW.id) IS NULL;
 UPDATE straus_commands SET response=json_object('error','invalid_receipt')
 WHERE id=NEW.id AND NEW.action='worker.legacy.result' AND json_extract(response,'$.error') IS NULL AND (
 json_extract(NEW.args,'$.status') IS NULL OR json_extract(NEW.args,'$.status') NOT IN('active','expired','historical','paid')
 OR NOT EXISTS(SELECT 1 FROM straus_legacy_crypto WHERE invoice_id=json_extract(NEW.args,'$.invoiceId'))
 OR (json_extract(NEW.args,'$.status')='paid' AND (
 json_type(NEW.args,'$.paidAt') IS NOT 'integer' OR json_extract(NEW.args,'$.paidAt') NOT BETWEEN CAST((SELECT value FROM straus_config WHERE name='legacy_cutover_at') AS INTEGER) AND unixepoch()+60
 OR CAST((SELECT value FROM straus_config WHERE name='legacy_cutover_at') AS INTEGER)<=0
 OR json_type(NEW.args,'$.amount') IS NOT 'integer'
 OR NOT EXISTS(SELECT 1 FROM straus_legacy_prices p JOIN straus_legacy_crypto q ON q.tariff_id=p.tariff_id
 WHERE q.invoice_id=json_extract(NEW.args,'$.invoiceId') AND p.usdt_cents=json_extract(NEW.args,'$.amount')))));
 INSERT INTO straus_orders(id,client_id,kind,tariff_id,method,amount,currency,invoice_id,created_at)
 SELECT lower(hex(randomblob(32))),q.client_id,'subscription',q.tariff_id,'usdt',json_extract(NEW.args,'$.amount'),'USDT',q.invoice_id,
 CAST((SELECT value FROM straus_config WHERE name='legacy_cutover_at') AS INTEGER)
 FROM straus_legacy_crypto q JOIN straus_accounts a ON a.client_id=q.client_id AND a.telegram_id=q.telegram_id
 JOIN straus_legacy_ready ready ON ready.client_id=a.client_id AND ready.telegram_id=a.telegram_id
 WHERE NEW.action='worker.legacy.result' AND json_extract(NEW.args,'$.status')='paid' AND q.invoice_id=json_extract(NEW.args,'$.invoiceId') AND q.state='pending'
 AND (SELECT json_extract(response,'$.error') FROM straus_commands WHERE id=NEW.id) IS NULL
 AND NOT EXISTS(SELECT 1 FROM straus_orders o WHERE o.method='usdt' AND o.invoice_id=q.invoice_id);
 INSERT INTO straus_payment_events(id,order_id,client_id,provider,currency,amount,invoice_id,created_at)
 SELECT 'usdt:'||q.invoice_id,o.id,o.client_id,'usdt','USDT',o.amount,q.invoice_id,json_extract(NEW.args,'$.paidAt')
 FROM straus_legacy_crypto q JOIN straus_orders o ON o.method='usdt' AND o.invoice_id=q.invoice_id AND o.client_id=q.client_id
 WHERE NEW.action='worker.legacy.result' AND json_extract(NEW.args,'$.status')='paid' AND q.invoice_id=json_extract(NEW.args,'$.invoiceId') AND q.state='pending'
 AND (SELECT json_extract(response,'$.error') FROM straus_commands WHERE id=NEW.id) IS NULL
 AND o.amount=json_extract(NEW.args,'$.amount') AND o.status='pending'
 AND NOT EXISTS(SELECT 1 FROM straus_payment_events e WHERE e.id='usdt:'||q.invoice_id OR e.order_id=o.id);
 UPDATE straus_legacy_crypto SET state=CASE json_extract(NEW.args,'$.status') WHEN 'paid' THEN 'processed' ELSE json_extract(NEW.args,'$.status') END
 WHERE invoice_id=json_extract(NEW.args,'$.invoiceId') AND state='pending' AND NEW.action='worker.legacy.result'
 AND json_extract(NEW.args,'$.status') IN('paid','historical','expired')
 AND (SELECT json_extract(response,'$.error') FROM straus_commands WHERE id=NEW.id) IS NULL
 AND (json_extract(NEW.args,'$.status')<>'paid' OR EXISTS(SELECT 1 FROM straus_payment_events e WHERE e.id='usdt:'||straus_legacy_crypto.invoice_id AND e.client_id=straus_legacy_crypto.client_id));
 UPDATE straus_commands SET response=json_object('ok',json('true'))
 WHERE id=NEW.id AND NEW.action IN('worker.legacy.result','worker.legacy.touch') AND json_extract(response,'$.error') IS NULL;
END;
