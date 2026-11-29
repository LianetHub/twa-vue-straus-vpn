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
