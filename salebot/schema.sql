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
