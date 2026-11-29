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
