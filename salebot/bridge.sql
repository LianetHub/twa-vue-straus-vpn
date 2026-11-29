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
