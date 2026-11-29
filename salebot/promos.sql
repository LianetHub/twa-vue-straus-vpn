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
