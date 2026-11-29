-- Back up the existing SQL database first. Atomic upgrade; preserves existing rows.
-- Run with the calculator stopped; leave commerce disabled until cutover checks pass.
BEGIN IMMEDIATE;
DROP INDEX IF EXISTS straus_one_unfulfilled_subscription;
DROP TRIGGER IF EXISTS straus_ledger_validate;
DROP TRIGGER IF EXISTS straus_ledger_apply;
DROP TRIGGER IF EXISTS straus_ledger_immutable_update;
DROP TRIGGER IF EXISTS straus_ledger_immutable_delete;
DROP VIEW IF EXISTS straus_period_calculation;
DROP TRIGGER IF EXISTS straus_fulfil;
DROP TRIGGER IF EXISTS straus_payment_validate;
DROP TRIGGER IF EXISTS straus_payment_apply;
DROP VIEW IF EXISTS straus_order_public;
DROP TRIGGER IF EXISTS straus_command_execute;
DROP TRIGGER IF EXISTS straus_request_execute;
DROP TRIGGER IF EXISTS straus_schedule_insert;
DROP TRIGGER IF EXISTS straus_expiry_revision;
DROP TRIGGER IF EXISTS straus_schedule_update;
DROP VIEW IF EXISTS straus_reminder_due;
DROP TRIGGER IF EXISTS straus_worker_execute;
DROP TRIGGER IF EXISTS straus_trial_activate;
DROP TRIGGER IF EXISTS straus_legacy_import;
DROP TRIGGER IF EXISTS straus_legacy_stars;
DROP TRIGGER IF EXISTS straus_legacy_worker;
DROP TRIGGER IF EXISTS straus_promo_credit;
DROP TRIGGER IF EXISTS straus_promo_redeem;
CREATE TABLE straus_subscriptions_next(
 client_id INTEGER PRIMARY KEY,vpn_key TEXT,status TEXT NOT NULL DEFAULT 'unknown'
 CHECK(status IN('unknown','trial','active','expired','inactive')),
 ends_at INTEGER,provider_verified INTEGER NOT NULL DEFAULT 0,revision INTEGER NOT NULL DEFAULT 1,
 CHECK(status IN('unknown','inactive') OR (provider_verified=1 AND ends_at IS NOT NULL))
);
INSERT INTO straus_subscriptions_next SELECT * FROM straus_subscriptions;
DROP TABLE straus_subscriptions;
ALTER TABLE straus_subscriptions_next RENAME TO straus_subscriptions;

-- STRAUS VPN schema v1. Execute in Salebot SQL console after backup.
-- Installation is additive. Financial capabilities default OFF until cutover.
CREATE TABLE IF NOT EXISTS straus_config(name TEXT PRIMARY KEY,value TEXT NOT NULL);
INSERT OR IGNORE INTO straus_config VALUES('schema_version','1'),('commerce_enabled','0'),('migration_ready','0'),('usdt_enabled','0'),('reminders_enabled','0');
CREATE TABLE IF NOT EXISTS straus_accounts(
 client_id INTEGER PRIMARY KEY,telegram_id TEXT NOT NULL UNIQUE,
 balance INTEGER NOT NULL DEFAULT 0 CHECK(balance>=0),referrer_id INTEGER,
 referral_rewarded INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE TABLE IF NOT EXISTS straus_tariffs(id TEXT PRIMARY KEY,months INTEGER NOT NULL,stars INTEGER NOT NULL,usdt_cents INTEGER NOT NULL,bonus INTEGER NOT NULL);
INSERT OR IGNORE INTO straus_tariffs VALUES('1m',1,99,150,30),('3m',3,249,400,75),('6m',6,449,700,135),('12m',12,790,1200,237);
CREATE TABLE IF NOT EXISTS straus_stock(
 id TEXT PRIMARY KEY,tariff_id TEXT NOT NULL,vpn_key TEXT NOT NULL UNIQUE,
 state TEXT NOT NULL CHECK(state IN('free','issued','quarantined')),order_id TEXT UNIQUE,client_id INTEGER,
 source_row TEXT
);
CREATE TABLE IF NOT EXISTS straus_subscriptions(
 client_id INTEGER PRIMARY KEY,vpn_key TEXT,status TEXT NOT NULL DEFAULT 'unknown'
 CHECK(status IN('unknown','trial','active','expired','inactive')),
 ends_at INTEGER,provider_verified INTEGER NOT NULL DEFAULT 0,revision INTEGER NOT NULL DEFAULT 1,
 CHECK(status IN('unknown','inactive') OR (provider_verified=1 AND ends_at IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS straus_orders(
 id TEXT PRIMARY KEY,client_id INTEGER NOT NULL,kind TEXT NOT NULL CHECK(kind IN('subscription','gift','topup','redemption')),
 tariff_id TEXT,method TEXT NOT NULL CHECK(method IN('stars','usdt','balance','gift')),
 amount INTEGER NOT NULL CHECK(amount>=0),currency TEXT NOT NULL CHECK(currency IN('XTR','USDT')),
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN('pending','paid','awaiting_key','fulfilled','cancelled','expired')),
 invoice_id TEXT,invoice_url TEXT,invoice_attempted INTEGER NOT NULL DEFAULT 0,
 created_at INTEGER NOT NULL DEFAULT(unixepoch()),paid_at INTEGER,
 UNIQUE(method,invoice_id)
);
-- Multiple unpaid invoices may exist. Each verified payment grants its own period once.
CREATE TABLE IF NOT EXISTS straus_ledger(
 id TEXT PRIMARY KEY,client_id INTEGER NOT NULL,delta INTEGER NOT NULL CHECK(delta<>0),reason TEXT NOT NULL,
 order_id TEXT,created_at INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE TRIGGER IF NOT EXISTS straus_ledger_validate BEFORE INSERT ON straus_ledger BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM straus_accounts WHERE client_id=NEW.client_id AND balance+NEW.delta>=0)
 THEN RAISE(ABORT,'insufficient_balance') END;
END;
CREATE TRIGGER IF NOT EXISTS straus_ledger_apply AFTER INSERT ON straus_ledger BEGIN
 UPDATE straus_accounts SET balance=balance+NEW.delta WHERE client_id=NEW.client_id;
END;
CREATE TRIGGER IF NOT EXISTS straus_ledger_immutable_update BEFORE UPDATE ON straus_ledger BEGIN SELECT RAISE(ABORT,'immutable_ledger'); END;
CREATE TRIGGER IF NOT EXISTS straus_ledger_immutable_delete BEFORE DELETE ON straus_ledger BEGIN SELECT RAISE(ABORT,'immutable_ledger'); END;
CREATE TABLE IF NOT EXISTS straus_gifts(
 token TEXT PRIMARY KEY DEFAULT(lower(hex(randomblob(24)))),order_id TEXT NOT NULL UNIQUE,
 recipient_id INTEGER,claimed_at INTEGER
);
CREATE TABLE IF NOT EXISTS straus_payment_events(
 id TEXT PRIMARY KEY,order_id TEXT NOT NULL UNIQUE,client_id INTEGER NOT NULL,
 provider TEXT NOT NULL,currency TEXT NOT NULL,amount INTEGER NOT NULL,invoice_id TEXT NOT NULL,
 created_at INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE TABLE IF NOT EXISTS straus_fulfil_jobs(id INTEGER PRIMARY KEY,order_id TEXT NOT NULL,created_at INTEGER NOT NULL DEFAULT(unixepoch()));
-- Historical column provider_verified now means a confirmed accounting date in
-- Salebot. It does NOT certify connectivity or automatic VPN-server shutdown.
CREATE TABLE IF NOT EXISTS straus_period_grants(
 order_id TEXT PRIMARY KEY,client_id INTEGER NOT NULL,starts_at INTEGER NOT NULL,
 ends_at INTEGER NOT NULL,applied INTEGER NOT NULL DEFAULT 0
);
CREATE VIEW IF NOT EXISTS straus_period_calculation AS
SELECT order_id,client_id,starts_at,
 unixepoch(datetime(starts_at,'unixepoch','start of month','+'||months||' months',
 '+'||(min(CAST(strftime('%d',starts_at,'unixepoch') AS INTEGER),
 CAST(strftime('%d',starts_at,'unixepoch','start of month','+'||(months+1)||' months','-1 day') AS INTEGER))-1)||' days',
 '+'||(starts_at%86400)||' seconds')) AS ends_at
FROM (SELECT o.id AS order_id,o.client_id,t.months,
 max(COALESCE(o.paid_at,o.created_at),CASE WHEN s.provider_verified=1 THEN COALESCE(s.ends_at,0) ELSE 0 END) AS starts_at
 FROM straus_orders o JOIN straus_tariffs t ON t.id=o.tariff_id
 LEFT JOIN straus_subscriptions s ON s.client_id=o.client_id
 WHERE o.kind IN('subscription','redemption') AND o.status IN('paid','awaiting_key'));
CREATE TRIGGER IF NOT EXISTS straus_fulfil AFTER INSERT ON straus_fulfil_jobs BEGIN
 INSERT OR IGNORE INTO straus_gifts(order_id)
 SELECT id FROM straus_orders WHERE id=NEW.order_id AND kind='gift' AND status IN('paid','fulfilled');
 UPDATE straus_orders SET status='fulfilled' WHERE id=NEW.order_id AND kind IN('gift','topup') AND status='paid';
 UPDATE straus_stock SET state='issued',order_id=NEW.order_id,
 client_id=(SELECT client_id FROM straus_orders WHERE id=NEW.order_id)
 WHERE id=(SELECT s.id FROM straus_stock s JOIN straus_orders o ON s.tariff_id=o.tariff_id
 WHERE o.id=NEW.order_id AND o.kind IN('subscription','redemption') AND o.status IN('paid','awaiting_key')
 AND s.state='free' AND NOT EXISTS(SELECT 1 FROM straus_stock WHERE order_id=o.id)
 AND NOT EXISTS(SELECT 1 FROM straus_subscriptions WHERE client_id=o.client_id AND vpn_key IS NOT NULL)
 ORDER BY s.id LIMIT 1);
 INSERT INTO straus_subscriptions(client_id,vpn_key)
 SELECT client_id,vpn_key FROM straus_stock WHERE order_id=NEW.order_id
 ON CONFLICT(client_id) DO UPDATE SET vpn_key=excluded.vpn_key,revision=revision+1
 WHERE straus_subscriptions.vpn_key IS NULL;
 INSERT OR IGNORE INTO straus_period_grants(order_id,client_id,starts_at,ends_at)
 SELECT p.order_id,p.client_id,p.starts_at,p.ends_at FROM straus_period_calculation p
 JOIN straus_subscriptions s ON s.client_id=p.client_id
 WHERE p.order_id=NEW.order_id AND s.vpn_key IS NOT NULL;
 UPDATE straus_subscriptions SET status='active',provider_verified=1,
 ends_at=(SELECT ends_at FROM straus_period_grants WHERE order_id=NEW.order_id),revision=revision+1
 WHERE client_id=(SELECT client_id FROM straus_period_grants WHERE order_id=NEW.order_id AND applied=0);
 UPDATE straus_period_grants SET applied=1 WHERE order_id=NEW.order_id;
 UPDATE straus_orders SET status=CASE WHEN EXISTS(SELECT 1 FROM straus_period_grants WHERE order_id=NEW.order_id AND applied=1) THEN 'fulfilled' ELSE 'awaiting_key' END
 WHERE id=NEW.order_id AND kind IN('subscription','redemption') AND status IN('paid','awaiting_key');
 -- This table is a transactional work queue; orders/grants retain the audit.
 DELETE FROM straus_fulfil_jobs WHERE id=NEW.id;
END;
CREATE TRIGGER IF NOT EXISTS straus_payment_validate BEFORE INSERT ON straus_payment_events BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM straus_orders WHERE id=NEW.order_id AND client_id=NEW.client_id
 AND method=NEW.provider AND currency=NEW.currency AND amount=NEW.amount AND invoice_id=NEW.invoice_id AND status='pending')
 THEN RAISE(ABORT,'payment_mismatch') END;
END;
CREATE TRIGGER IF NOT EXISTS straus_payment_apply AFTER INSERT ON straus_payment_events BEGIN
 UPDATE straus_orders SET status='paid',paid_at=NEW.created_at WHERE id=NEW.order_id;
 INSERT INTO straus_ledger(id,client_id,delta,reason,order_id)
 SELECT 'topup:'||id,client_id,amount,'topup',id FROM straus_orders WHERE id=NEW.order_id AND kind='topup';
 INSERT OR IGNORE INTO straus_ledger(id,client_id,delta,reason,order_id)
 SELECT 'referral:'||a.client_id,a.referrer_id,t.bonus,'referral',o.id
 FROM straus_orders o JOIN straus_accounts a ON a.client_id=o.client_id JOIN straus_tariffs t ON t.id=o.tariff_id
 WHERE o.id=NEW.order_id AND o.kind='subscription' AND a.referral_rewarded=0 AND a.referrer_id<>a.client_id
 AND EXISTS(SELECT 1 FROM straus_accounts WHERE client_id=a.referrer_id);
 UPDATE straus_accounts SET referral_rewarded=1 WHERE client_id=NEW.client_id
 AND EXISTS(SELECT 1 FROM straus_ledger WHERE id='referral:'||NEW.client_id);
 INSERT INTO straus_fulfil_jobs(order_id) VALUES(NEW.order_id);
END;
CREATE VIEW IF NOT EXISTS straus_order_public AS SELECT o.id,o.client_id,
 json_object('id',o.id,'kind',o.kind,'tariffId',o.tariff_id,'method',o.method,'status',o.status,
 'amount',CASE WHEN o.currency='USDT' THEN o.amount/100.0 ELSE o.amount END,'currency',o.currency,
 'invoiceId',o.invoice_id,'invoiceUrl',o.invoice_url,'createdAt',strftime('%Y-%m-%dT%H:%M:%SZ',o.created_at,'unixepoch'),
 'giftUrl',CASE WHEN g.token IS NOT NULL THEN 'https://t.me/Ctrausbot?startapp=gift_'||g.token ELSE NULL END) AS body
 FROM straus_orders o LEFT JOIN straus_gifts g ON g.order_id=o.id;
CREATE TABLE IF NOT EXISTS straus_commands(
 id TEXT PRIMARY KEY,client_id INTEGER NOT NULL,action TEXT NOT NULL,args TEXT NOT NULL CHECK(json_valid(args)),
 response TEXT NOT NULL DEFAULT '{}',created_at INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE TABLE IF NOT EXISTS straus_invoice_jobs(
 order_id TEXT PRIMARY KEY,claim_id TEXT NOT NULL,claimed_at INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE TRIGGER IF NOT EXISTS straus_command_execute AFTER INSERT ON straus_commands
WHEN NEW.action NOT LIKE 'worker.%' BEGIN
 UPDATE straus_commands SET response=json_object('error',CASE
 WHEN NOT EXISTS(SELECT 1 FROM straus_accounts WHERE client_id=NEW.client_id) THEN 'not_found'
 WHEN NEW.action NOT IN('profile','order.create','order.get','gift.claim','invoice.claim','invoice.attach','payment.confirm','order.expire') THEN 'invalid_action'
 WHEN NEW.action IN('order.create','gift.claim') AND (COALESCE((SELECT value FROM straus_config WHERE name='commerce_enabled'),'0')<>'1' OR COALESCE((SELECT value FROM straus_config WHERE name='migration_ready'),'0')<>'1') THEN 'unavailable'
 ELSE NULL END) WHERE id=NEW.id;

 -- Validate creation entirely against server-owned catalogue; never accept a price.
 UPDATE straus_commands SET response=json_object('error',CASE
 WHEN json_extract(NEW.args,'$.kind') IS NULL OR json_extract(NEW.args,'$.kind') NOT IN('topup','subscription','gift') THEN 'invalid_order'
 WHEN json_extract(NEW.args,'$.method') IS NULL OR json_extract(NEW.args,'$.method') NOT IN('stars','usdt','balance') THEN 'invalid_order'
 WHEN json_extract(NEW.args,'$.kind')='topup' AND
 (json_extract(NEW.args,'$.method')<>'stars' OR json_type(NEW.args,'$.amountStars') IS NOT 'integer' OR json_extract(NEW.args,'$.amountStars') NOT IN(100,250,500,1000)) THEN 'invalid_order'
 WHEN json_extract(NEW.args,'$.kind')<>'topup' AND NOT EXISTS(SELECT 1 FROM straus_tariffs WHERE id=json_extract(NEW.args,'$.tariffId')) THEN 'invalid_order'
 WHEN json_extract(NEW.args,'$.method')='usdt' AND COALESCE((SELECT value FROM straus_config WHERE name='usdt_enabled'),'0')<>'1' THEN 'unavailable'
 WHEN json_extract(NEW.args,'$.kind')='subscription' AND EXISTS(SELECT 1 FROM straus_orders WHERE client_id=NEW.client_id AND kind IN('subscription','redemption') AND status IN('paid','awaiting_key')) THEN 'order_in_progress'
 WHEN json_extract(NEW.args,'$.method')='balance' AND
 (SELECT balance FROM straus_accounts WHERE client_id=NEW.client_id)<(SELECT stars FROM straus_tariffs WHERE id=json_extract(NEW.args,'$.tariffId')) THEN 'insufficient_balance'
 ELSE NULL END) WHERE id=NEW.id AND NEW.action='order.create' AND json_extract(response,'$.error') IS NULL;

 INSERT INTO straus_orders(id,client_id,kind,tariff_id,method,amount,currency,status,paid_at)
 SELECT NEW.id,NEW.client_id,json_extract(NEW.args,'$.kind'),json_extract(NEW.args,'$.tariffId'),json_extract(NEW.args,'$.method'),
 CASE WHEN json_extract(NEW.args,'$.kind')='topup' THEN json_extract(NEW.args,'$.amountStars')
 WHEN json_extract(NEW.args,'$.method')='usdt' THEN (SELECT usdt_cents FROM straus_tariffs WHERE id=json_extract(NEW.args,'$.tariffId'))
 ELSE (SELECT stars FROM straus_tariffs WHERE id=json_extract(NEW.args,'$.tariffId')) END,
 CASE WHEN json_extract(NEW.args,'$.method')='usdt' THEN 'USDT' ELSE 'XTR' END,
 CASE WHEN json_extract(NEW.args,'$.method')='balance' THEN 'paid' ELSE 'pending' END,
 CASE WHEN json_extract(NEW.args,'$.method')='balance' THEN unixepoch() ELSE NULL END
 WHERE NEW.action='order.create' AND (SELECT json_extract(response,'$.error') FROM straus_commands WHERE id=NEW.id) IS NULL;
 INSERT INTO straus_ledger(id,client_id,delta,reason,order_id)
 SELECT 'purchase:'||id,client_id,-amount,'purchase',id FROM straus_orders WHERE id=NEW.id AND method='balance';
 INSERT INTO straus_fulfil_jobs(order_id) SELECT id FROM straus_orders WHERE id=NEW.id AND status='paid';

 -- Gift activation pins a single recipient even when inventory is temporarily empty.
 UPDATE straus_commands SET response=json_object('error',CASE
 WHEN NOT EXISTS(SELECT 1 FROM straus_gifts WHERE token=json_extract(NEW.args,'$.token')) THEN 'not_found'
 WHEN EXISTS(SELECT 1 FROM straus_gifts WHERE token=json_extract(NEW.args,'$.token') AND recipient_id IS NOT NULL AND recipient_id<>NEW.client_id) THEN 'gift_claimed'
 WHEN EXISTS(SELECT 1 FROM straus_gifts WHERE token=json_extract(NEW.args,'$.token') AND recipient_id=NEW.client_id) THEN NULL
 WHEN EXISTS(SELECT 1 FROM straus_orders WHERE client_id=NEW.client_id AND kind IN('subscription','redemption') AND status IN('paid','awaiting_key')) THEN 'order_in_progress'
 ELSE NULL END) WHERE id=NEW.id AND NEW.action='gift.claim' AND json_extract(response,'$.error') IS NULL;
 UPDATE straus_gifts SET recipient_id=NEW.client_id,claimed_at=unixepoch()
 WHERE token=json_extract(NEW.args,'$.token') AND recipient_id IS NULL AND NEW.action='gift.claim'
 AND (SELECT json_extract(response,'$.error') FROM straus_commands WHERE id=NEW.id) IS NULL;
 INSERT OR IGNORE INTO straus_orders(id,client_id,kind,tariff_id,method,amount,currency,status,paid_at)
 SELECT 'gift:'||g.order_id,NEW.client_id,'redemption',o.tariff_id,'gift',0,'XTR','paid',unixepoch()
 FROM straus_gifts g JOIN straus_orders o ON o.id=g.order_id
 WHERE g.token=json_extract(NEW.args,'$.token') AND g.recipient_id=NEW.client_id AND NEW.action='gift.claim'
 AND (SELECT json_extract(response,'$.error') FROM straus_commands WHERE id=NEW.id) IS NULL;
 INSERT INTO straus_fulfil_jobs(order_id)
 SELECT o.id FROM straus_orders o WHERE o.client_id=NEW.client_id AND o.status IN('paid','awaiting_key')
 AND ((NEW.action='order.get' AND o.id=json_extract(NEW.args,'$.orderId')) OR
 (NEW.action='gift.claim' AND o.id=(SELECT 'gift:'||order_id FROM straus_gifts WHERE token=json_extract(NEW.args,'$.token') AND recipient_id=NEW.client_id)));

 UPDATE straus_commands SET response=COALESCE((SELECT json_object('order',json(body)) FROM straus_order_public
 WHERE client_id=NEW.client_id AND id=CASE NEW.action WHEN 'order.create' THEN NEW.id WHEN 'order.get' THEN json_extract(NEW.args,'$.orderId')
 ELSE (SELECT 'gift:'||order_id FROM straus_gifts WHERE token=json_extract(NEW.args,'$.token') AND recipient_id=NEW.client_id) END),json_object('error','not_found'))
 WHERE id=NEW.id AND NEW.action IN('order.create','order.get','gift.claim') AND json_extract(response,'$.error') IS NULL;

 UPDATE straus_commands SET response=(SELECT json_object('profile',json_object(
 'balanceStars',CASE WHEN (SELECT value FROM straus_config WHERE name='migration_ready')='1' THEN a.balance ELSE NULL END,
 'subscription',json_object('status',CASE WHEN s.provider_verified=1 AND s.ends_at<=unixepoch() THEN 'expired' ELSE COALESCE(s.status,'unknown') END,'endsAt',CASE WHEN s.provider_verified=1 THEN strftime('%Y-%m-%dT%H:%M:%SZ',s.ends_at,'unixepoch') ELSE NULL END,'vpnKey',NULL),
 'referrals',json_object('invited',(SELECT count(*) FROM straus_accounts WHERE referrer_id=a.client_id),'paid',(SELECT count(*) FROM straus_accounts WHERE referrer_id=a.client_id AND referral_rewarded=1),'accruedStars',COALESCE((SELECT sum(delta) FROM straus_ledger WHERE client_id=a.client_id AND reason='referral'),0)),
 'capabilities',json_object('commerce',(SELECT value='1' FROM straus_config WHERE name='commerce_enabled') AND (SELECT value='1' FROM straus_config WHERE name='migration_ready'),'usdt',(SELECT value='1' FROM straus_config WHERE name='usdt_enabled'),'renewal',1),
 'orders',json(COALESCE((SELECT json_group_array(json(body)) FROM (SELECT p.body FROM straus_order_public p JOIN straus_orders o ON o.id=p.id WHERE p.client_id=a.client_id ORDER BY o.created_at DESC,o.rowid DESC LIMIT 20)),'[]'))))
 FROM straus_accounts a LEFT JOIN straus_subscriptions s ON s.client_id=a.client_id WHERE a.client_id=NEW.client_id)
 WHERE id=NEW.id AND NEW.action='profile' AND json_extract(response,'$.error') IS NULL;

 -- Service-only commands. The HTTP allowlist never accepts these from browsers.
 INSERT INTO straus_invoice_jobs(order_id,claim_id)
 SELECT o.id,NEW.id FROM straus_orders o WHERE NEW.action='invoice.claim'
 AND o.id=json_extract(NEW.args,'$.orderId') AND o.client_id=NEW.client_id
 AND o.status='pending' AND o.method IN('stars','usdt') AND o.invoice_url IS NULL
 AND (o.method<>'stars' OR o.invoice_attempted=0)
 AND (SELECT value FROM straus_config WHERE name='commerce_enabled')='1'
 AND (SELECT value FROM straus_config WHERE name='migration_ready')='1'
 ON CONFLICT(order_id) DO UPDATE SET claim_id=excluded.claim_id,claimed_at=unixepoch()
 WHERE straus_invoice_jobs.claimed_at<unixepoch()-60;
 -- sendInvoice is not idempotent. Persist its payload before the network call
 -- and never resend the same order after an ambiguous delivery/timeout.
 UPDATE straus_orders SET invoice_attempted=1,invoice_id='straus:'||id,invoice_url='https://t.me/Ctrausbot'
 WHERE NEW.action='invoice.claim' AND method='stars' AND id=json_extract(NEW.args,'$.orderId') AND client_id=NEW.client_id
 AND EXISTS(SELECT 1 FROM straus_invoice_jobs j WHERE j.order_id=straus_orders.id AND j.claim_id=NEW.id);
 UPDATE straus_commands SET response=json_object('claimId',
 (SELECT claim_id FROM straus_invoice_jobs WHERE order_id=json_extract(NEW.args,'$.orderId') AND claim_id=NEW.id))
 WHERE id=NEW.id AND NEW.action='invoice.claim';

 UPDATE straus_orders SET invoice_id=json_extract(NEW.args,'$.invoiceId'),invoice_url=json_extract(NEW.args,'$.invoiceUrl')
 WHERE NEW.action='invoice.attach' AND id=json_extract(NEW.args,'$.orderId') AND client_id=NEW.client_id
 AND status='pending' AND (invoice_url IS NULL OR (method='stars' AND invoice_url='https://t.me/Ctrausbot'))
 AND length(json_extract(NEW.args,'$.invoiceId')) BETWEEN 1 AND 256
 AND json_extract(NEW.args,'$.invoiceUrl') LIKE 'https://%'
 AND EXISTS(SELECT 1 FROM straus_invoice_jobs j WHERE j.order_id=straus_orders.id AND j.claim_id=json_extract(NEW.args,'$.claimId'));
 UPDATE straus_commands SET response=COALESCE((SELECT json_object('order',json(p.body)) FROM straus_order_public p
 JOIN straus_orders o ON o.id=p.id WHERE p.id=json_extract(NEW.args,'$.orderId') AND p.client_id=NEW.client_id
 AND o.invoice_id=json_extract(NEW.args,'$.invoiceId') AND o.invoice_url=json_extract(NEW.args,'$.invoiceUrl')),
 json_object('error','invalid_order')) WHERE id=NEW.id AND NEW.action='invoice.attach';

 INSERT INTO straus_payment_events(id,order_id,client_id,provider,currency,amount,invoice_id,created_at)
 SELECT json_extract(NEW.args,'$.provider')||':'||json_extract(NEW.args,'$.paymentId'),o.id,o.client_id,o.method,o.currency,o.amount,o.invoice_id,json_extract(NEW.args,'$.paidAt')
 FROM straus_orders o WHERE NEW.action='payment.confirm' AND o.id=json_extract(NEW.args,'$.orderId')
 AND o.client_id=NEW.client_id AND o.status='pending' AND o.method IN('stars','usdt')
 AND o.method=json_extract(NEW.args,'$.provider') AND o.currency=json_extract(NEW.args,'$.currency')
 AND o.amount=json_extract(NEW.args,'$.amount') AND o.invoice_id=json_extract(NEW.args,'$.invoiceId')
 AND length(json_extract(NEW.args,'$.paymentId')) BETWEEN 1 AND 256
 AND json_type(NEW.args,'$.paidAt')='integer' AND json_extract(NEW.args,'$.paidAt') BETWEEN o.created_at AND unixepoch()+60
 AND NOT EXISTS(SELECT 1 FROM straus_payment_events WHERE order_id=o.id OR id=json_extract(NEW.args,'$.provider')||':'||json_extract(NEW.args,'$.paymentId'));
 UPDATE straus_commands SET response=COALESCE((SELECT json_object('order',json(p.body)) FROM straus_order_public p
 JOIN straus_payment_events e ON e.order_id=p.id WHERE p.id=json_extract(NEW.args,'$.orderId') AND p.client_id=NEW.client_id
 AND e.id=json_extract(NEW.args,'$.provider')||':'||json_extract(NEW.args,'$.paymentId')
 AND e.currency=json_extract(NEW.args,'$.currency') AND e.amount=json_extract(NEW.args,'$.amount')
 AND e.invoice_id=json_extract(NEW.args,'$.invoiceId')),json_object('error','invalid_order'))
 WHERE id=NEW.id AND NEW.action='payment.confirm';

 -- Only the trusted provider worker may report an expired invoice.
 UPDATE straus_orders SET status='expired'
 WHERE NEW.action='order.expire' AND id=json_extract(NEW.args,'$.orderId') AND client_id=NEW.client_id
 AND method='usdt' AND status='pending' AND invoice_id=json_extract(NEW.args,'$.invoiceId');
 UPDATE straus_commands SET response=COALESCE((SELECT json_object('order',json(p.body))
 FROM straus_orders o JOIN straus_order_public p ON p.id=o.id
 WHERE o.id=json_extract(NEW.args,'$.orderId') AND o.client_id=NEW.client_id AND o.method='usdt'
 AND o.status='expired' AND o.invoice_id=json_extract(NEW.args,'$.invoiceId')),json_object('error','invalid_order'))
 WHERE id=NEW.id AND NEW.action='order.expire';
END;
CREATE TABLE IF NOT EXISTS straus_reminders(
 client_id INTEGER NOT NULL,revision INTEGER NOT NULL,stage TEXT NOT NULL CHECK(stage IN('24h','10h','expired')),
 due_at INTEGER NOT NULL,sent_at INTEGER,PRIMARY KEY(client_id,revision,stage)
);
CREATE TABLE IF NOT EXISTS straus_migrations(name TEXT PRIMARY KEY,completed_at INTEGER NOT NULL DEFAULT(unixepoch()),details TEXT);

-- Additive bridge installation. Only the calculator writes this table.
CREATE TABLE IF NOT EXISTS straus_requests (
 nonce TEXT PRIMARY KEY, client_id INTEGER NOT NULL, telegram_id TEXT NOT NULL,
 command_id TEXT NOT NULL, action TEXT NOT NULL, args TEXT NOT NULL,
 created_at INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE TRIGGER IF NOT EXISTS straus_request_execute AFTER INSERT ON straus_requests BEGIN
 INSERT INTO straus_accounts(client_id,telegram_id) VALUES(NEW.client_id,NEW.telegram_id)
 ON CONFLICT(client_id) DO UPDATE SET telegram_id=excluded.telegram_id
 WHERE straus_accounts.telegram_id='legacy:'||NEW.client_id;
 -- Native calculator values, never fields accepted from the HTTP client.
 INSERT INTO straus_subscriptions(client_id,vpn_key)
 SELECT NEW.client_id,json_extract(NEW.args,'$._legacyKey')
 WHERE json_extract(NEW.args,'$._legacyKey') LIKE 'vmess://%'
 AND EXISTS(SELECT 1 FROM straus_accounts WHERE client_id=NEW.client_id AND telegram_id=NEW.telegram_id)
 ON CONFLICT(client_id) DO UPDATE SET vpn_key=excluded.vpn_key,revision=revision+1
 WHERE straus_subscriptions.vpn_key IS NULL;
 UPDATE straus_stock SET state='issued',client_id=NEW.client_id
 WHERE state='free' AND vpn_key=(SELECT vpn_key FROM straus_subscriptions WHERE client_id=NEW.client_id)
 AND EXISTS(SELECT 1 FROM straus_accounts WHERE client_id=NEW.client_id AND telegram_id=NEW.telegram_id);
 UPDATE straus_accounts SET referral_rewarded=1
 WHERE client_id=NEW.client_id AND telegram_id=NEW.telegram_id AND json_extract(NEW.args,'$._legacyRewarded')=1;
 UPDATE straus_accounts SET referrer_id=json_extract(NEW.args,'$._legacyReferrer')
 WHERE client_id=NEW.client_id AND telegram_id=NEW.telegram_id AND referrer_id IS NULL AND referral_rewarded=0
 AND json_type(NEW.args,'$._legacyReferrer')='integer'
 AND json_extract(NEW.args,'$._legacyReferrer')<>NEW.client_id
 AND EXISTS(SELECT 1 FROM straus_accounts inviter WHERE inviter.client_id=json_extract(NEW.args,'$._legacyReferrer'))
 AND NOT EXISTS(SELECT 1 FROM straus_orders WHERE client_id=NEW.client_id AND paid_at IS NOT NULL);
 INSERT OR IGNORE INTO straus_commands(id,client_id,action,args)
 SELECT NEW.command_id,NEW.client_id,NEW.action,json_remove(NEW.args,'$._legacyKey','$._legacyRewarded','$._legacyReferrer')
 WHERE EXISTS(SELECT 1 FROM straus_accounts WHERE client_id=NEW.client_id AND telegram_id=NEW.telegram_id);
 -- Native credentials are consumed above, not retained in request history.
 UPDATE straus_requests SET args=json_remove(args,'$._legacyKey','$._legacyRewarded','$._legacyReferrer') WHERE nonce=NEW.nonce;
END;

-- Salebot accounting dates. Enable sender only after timer and delivery checks.
CREATE TABLE IF NOT EXISTS straus_reminder_dispatches(
 client_id INTEGER NOT NULL, revision INTEGER NOT NULL, stage TEXT NOT NULL,
 attempted_at INTEGER NOT NULL DEFAULT(unixepoch()), telegram_message_id TEXT,
 PRIMARY KEY(client_id,revision,stage)
);
CREATE TABLE IF NOT EXISTS straus_reminder_retries(
 client_id INTEGER NOT NULL,revision INTEGER NOT NULL,stage TEXT NOT NULL,
 retry_at INTEGER NOT NULL,attempts INTEGER NOT NULL DEFAULT 1,
 PRIMARY KEY(client_id,revision,stage)
);
CREATE TRIGGER IF NOT EXISTS straus_schedule_insert AFTER INSERT ON straus_subscriptions
WHEN NEW.provider_verified=1 AND NEW.ends_at IS NOT NULL BEGIN
 INSERT OR IGNORE INTO straus_reminders(client_id,revision,stage,due_at)
 VALUES(NEW.client_id,NEW.revision,'24h',NEW.ends_at-86400),
 (NEW.client_id,NEW.revision,'10h',NEW.ends_at-36000),
 (NEW.client_id,NEW.revision,'expired',NEW.ends_at);
END;
CREATE TRIGGER IF NOT EXISTS straus_expiry_revision BEFORE UPDATE ON straus_subscriptions
WHEN (NEW.ends_at IS NOT OLD.ends_at OR NEW.provider_verified<>OLD.provider_verified OR NEW.vpn_key IS NOT OLD.vpn_key)
AND NEW.revision<=OLD.revision BEGIN
 SELECT RAISE(ABORT,'subscription_revision_required');
END;
CREATE TRIGGER IF NOT EXISTS straus_schedule_update AFTER UPDATE ON straus_subscriptions
WHEN NEW.provider_verified=1 AND NEW.ends_at IS NOT NULL AND NEW.revision>OLD.revision BEGIN
 INSERT OR IGNORE INTO straus_reminders(client_id,revision,stage,due_at)
 VALUES(NEW.client_id,NEW.revision,'24h',NEW.ends_at-86400),
 (NEW.client_id,NEW.revision,'10h',NEW.ends_at-36000),
 (NEW.client_id,NEW.revision,'expired',NEW.ends_at);
END;
CREATE VIEW IF NOT EXISTS straus_reminder_due AS
SELECT r.client_id,r.revision,r.stage,r.due_at,a.telegram_id,s.ends_at
FROM straus_reminders r JOIN straus_subscriptions s ON s.client_id=r.client_id AND s.revision=r.revision
JOIN straus_accounts a ON a.client_id=r.client_id
WHERE (SELECT value FROM straus_config WHERE name='reminders_enabled')='1'
AND s.provider_verified=1 AND s.status IN('active','trial','expired')
AND r.sent_at IS NULL AND r.due_at<=unixepoch()
AND a.telegram_id NOT GLOB '*[^0-9]*'
AND ((r.stage='24h' AND s.ends_at-unixepoch()>36000)
 OR (r.stage='10h' AND s.ends_at>unixepoch())
 OR (r.stage='expired' AND s.ends_at<=unixepoch() AND s.ends_at>unixepoch()-86400))
AND (NOT EXISTS(SELECT 1 FROM straus_reminder_dispatches d WHERE d.client_id=r.client_id AND d.revision=r.revision AND d.stage=r.stage)
 OR EXISTS(SELECT 1 FROM straus_reminder_dispatches d JOIN straus_reminder_retries t USING(client_id,revision,stage)
 WHERE d.client_id=r.client_id AND d.revision=r.revision AND d.stage=r.stage AND d.telegram_message_id IS NULL
 AND t.retry_at>d.attempted_at AND t.retry_at<=unixepoch()));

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

-- Native activation hook: only the successful NEW trial branch writes here.
-- Historical free_trial_taken is never sufficient to invent an activation date.
CREATE TABLE IF NOT EXISTS straus_trial_grants(
 client_id INTEGER PRIMARY KEY,telegram_id TEXT NOT NULL,
 vpn_key TEXT NOT NULL CHECK(vpn_key LIKE 'vmess://%' AND length(vpn_key)>8),
 activated_at INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE TRIGGER IF NOT EXISTS straus_trial_activate AFTER INSERT ON straus_trial_grants BEGIN
 INSERT INTO straus_accounts(client_id,telegram_id) VALUES(NEW.client_id,NEW.telegram_id)
 ON CONFLICT(client_id) DO UPDATE SET telegram_id=excluded.telegram_id
 WHERE straus_accounts.telegram_id='legacy:'||NEW.client_id;
 INSERT INTO straus_subscriptions(client_id,vpn_key,status,provider_verified,ends_at)
 SELECT NEW.client_id,NEW.vpn_key,'trial',1,NEW.activated_at+259200
 WHERE EXISTS(SELECT 1 FROM straus_accounts WHERE client_id=NEW.client_id AND telegram_id=NEW.telegram_id)
 AND NOT EXISTS(SELECT 1 FROM straus_orders WHERE client_id=NEW.client_id AND kind IN('subscription','redemption') AND paid_at IS NOT NULL)
 ON CONFLICT(client_id) DO UPDATE SET vpn_key=excluded.vpn_key,status='trial',provider_verified=1,
 ends_at=excluded.ends_at,revision=straus_subscriptions.revision+1
 WHERE straus_subscriptions.provider_verified=0;
 UPDATE straus_stock SET state='issued',client_id=NEW.client_id
 WHERE state='free' AND vpn_key=NEW.vpn_key;
END;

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

-- Native Salebot table 4 is the catalogue. This transaction owns usage and credit.
-- These requests are NOT exposed through the public Mini App command allowlist.
CREATE TABLE IF NOT EXISTS straus_promos(
 id INTEGER PRIMARY KEY,code TEXT NOT NULL UNIQUE,bonus INTEGER NOT NULL CHECK(bonus>0),
 max_uses INTEGER NOT NULL CHECK(max_uses>=0),used INTEGER NOT NULL CHECK(used>=0)
);
CREATE TABLE IF NOT EXISTS straus_promo_requests(
 id TEXT PRIMARY KEY,client_id INTEGER,telegram_id TEXT,campaign_id INTEGER,code TEXT,
 bonus INTEGER,max_uses INTEGER,legacy_uses INTEGER,legacy_already INTEGER,
 result INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE TABLE IF NOT EXISTS straus_promo_redemptions(
 campaign_id INTEGER NOT NULL,client_id INTEGER NOT NULL,request_id TEXT NOT NULL UNIQUE,
 amount INTEGER NOT NULL,historical INTEGER NOT NULL,created_at INTEGER NOT NULL DEFAULT(unixepoch()),
 PRIMARY KEY(campaign_id,client_id)
);
CREATE TRIGGER IF NOT EXISTS straus_promo_credit AFTER INSERT ON straus_promo_redemptions
WHEN NEW.historical=0 BEGIN
 INSERT INTO straus_ledger(id,client_id,delta,reason)
 VALUES('promo:'||NEW.campaign_id||':'||NEW.client_id,NEW.client_id,NEW.amount,'promo');
 UPDATE straus_promos SET used=used+1 WHERE id=NEW.campaign_id;
END;
CREATE TRIGGER IF NOT EXISTS straus_promo_redeem AFTER INSERT ON straus_promo_requests
WHEN typeof(NEW.client_id)='integer' AND NEW.client_id>0
 AND length(NEW.telegram_id) BETWEEN 1 AND 16 AND NEW.telegram_id NOT GLOB '*[^0-9]*' AND CAST(NEW.telegram_id AS INTEGER)>0
 AND typeof(NEW.campaign_id)='integer' AND NEW.campaign_id>0
 AND length(NEW.code) BETWEEN 1 AND 128 AND NEW.code=trim(NEW.code) AND instr(NEW.code,';')=0
 AND typeof(NEW.bonus)='integer' AND NEW.bonus>0 AND NEW.bonus<=1000000
 AND typeof(NEW.max_uses)='integer' AND NEW.max_uses>=0
 AND typeof(NEW.legacy_uses)='integer' AND NEW.legacy_uses>=0
 AND NEW.legacy_already IN(0,1) BEGIN
 INSERT INTO straus_accounts(client_id,telegram_id) VALUES(NEW.client_id,NEW.telegram_id)
 ON CONFLICT(client_id) DO UPDATE SET telegram_id=excluded.telegram_id WHERE straus_accounts.telegram_id='legacy:'||NEW.client_id;
 INSERT OR IGNORE INTO straus_promos(id,code,bonus,max_uses,used)
 SELECT NEW.campaign_id,NEW.code,NEW.bonus,NEW.max_uses,NEW.legacy_uses
 WHERE EXISTS(SELECT 1 FROM straus_accounts WHERE client_id=NEW.client_id AND telegram_id=NEW.telegram_id);
 UPDATE straus_promos SET bonus=NEW.bonus,max_uses=NEW.max_uses,used=max(used,NEW.legacy_uses)
 WHERE id=NEW.campaign_id AND code=NEW.code
 AND EXISTS(SELECT 1 FROM straus_accounts WHERE client_id=NEW.client_id AND telegram_id=NEW.telegram_id);
 INSERT OR IGNORE INTO straus_promo_redemptions(campaign_id,client_id,request_id,amount,historical)
 SELECT p.id,NEW.client_id,NEW.id,CASE WHEN NEW.legacy_already=1 THEN 0 ELSE p.bonus END,NEW.legacy_already
 FROM straus_promos p WHERE p.id=NEW.campaign_id AND p.code=NEW.code
 AND (NEW.legacy_already=1 OR p.used<p.max_uses)
 AND EXISTS(SELECT 1 FROM straus_accounts WHERE client_id=NEW.client_id AND telegram_id=NEW.telegram_id);
 UPDATE straus_promo_requests SET result=CASE
 WHEN EXISTS(SELECT 1 FROM straus_promo_redemptions WHERE request_id=NEW.id AND historical=0) THEN 1
 WHEN EXISTS(SELECT 1 FROM straus_promo_redemptions r JOIN straus_promos p ON p.id=r.campaign_id
 WHERE r.campaign_id=NEW.campaign_id AND r.client_id=NEW.client_id AND p.code=NEW.code) THEN 2 ELSE 0 END
 WHERE id=NEW.id AND EXISTS(SELECT 1 FROM straus_accounts WHERE client_id=NEW.client_id AND telegram_id=NEW.telegram_id);
END;

UPDATE straus_requests SET args=json_remove(args,'$._legacyKey','$._legacyRewarded','$._legacyReferrer') WHERE json_valid(args);
UPDATE straus_commands SET response=json_set(response,'$.profile.subscription.vpnKey',NULL) WHERE action='profile' AND json_valid(response) AND json_type(response,'$.profile')='object';
UPDATE straus_config SET value='2' WHERE name='schema_version';
INSERT OR IGNORE INTO straus_migrations(name,details) VALUES('accounting-periods-v2','Calendar periods, shared legacy keys, provider receipt commands');
COMMIT;
