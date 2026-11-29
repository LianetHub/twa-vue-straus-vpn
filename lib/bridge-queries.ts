/** SQL is shipped to the Salebot calculator at installation, never accepted from HTTP. */
export const acceptRequestSql = `
INSERT OR IGNORE INTO straus_requests(nonce,client_id,telegram_id,command_id,action,args)
SELECT json_extract(j,'$.nonce'),:client,CAST(:telegram AS TEXT),json_extract(j,'$.id'),json_extract(j,'$.action'),
json_set(json_extract(j,'$.args'),'$._legacyKey',CASE WHEN :key LIKE 'vmess://%' AND length(:key) BETWEEN 9 AND 65536 THEN :key ELSE NULL END,
'$._legacyRewarded',CASE WHEN CAST(:refPaid AS TEXT)='1' THEN 1 ELSE 0 END,
'$._legacyReferrer',CASE WHEN length(CAST(:referrer AS TEXT)) BETWEEN 1 AND 16 AND CAST(:referrer AS TEXT) NOT GLOB '*[^0-9]*' THEN CAST(:referrer AS INTEGER) ELSE NULL END)
FROM (SELECT CASE WHEN substr(:request,1,3)='v1:' AND json_valid(substr(:request,4)) THEN substr(:request,4) ELSE '{}' END AS j)
WHERE json_extract(j,'$.version')=1
AND json_extract(j,'$.clientId')=:client
AND json_extract(j,'$.telegramId')=CAST(:telegram AS TEXT)
AND json_extract(j,'$.expiresAt') BETWEEN unixepoch() AND unixepoch()+60
AND :question='twa_v1_'||json_extract(j,'$.nonce')
AND length(json_extract(j,'$.nonce'))=32 AND json_extract(j,'$.nonce') NOT GLOB '*[^a-f0-9]*'
AND length(json_extract(j,'$.id'))=64 AND json_extract(j,'$.id') NOT GLOB '*[^a-f0-9]*'
AND json_extract(j,'$.action') IN('profile','order.create','order.get','gift.claim','invoice.claim','invoice.attach','payment.confirm','order.expire','worker.claim','worker.state','worker.stars','worker.touch','worker.release','worker.reminder.claim','worker.reminder.done','worker.reminder.retry','worker.legacy.next','worker.legacy.touch','worker.legacy.result')
AND json_type(j,'$.args')='object'`.trim()

export const responseSql = `
SELECT 'v1:'||json_object('version',1,'requestId',r.nonce,'clientId',r.client_id,'result',json(
CASE WHEN c.id IS NULL OR c.client_id<>r.client_id OR c.action<>r.action OR c.args<>json_remove(r.args,'$._legacyKey','$._legacyRewarded','$._legacyReferrer')
THEN json_object('error','invalid_order')
WHEN json_extract(c.response,'$.error') IS NOT NULL THEN c.response
WHEN r.action='profile' THEN json_set(c.response,'$.profile.subscription.vpnKey',(SELECT vpn_key FROM straus_subscriptions WHERE client_id=r.client_id))
WHEN r.action IN('order.create','order.get','gift.claim') THEN COALESCE(
(SELECT json_object('order',json(body)) FROM straus_order_public WHERE client_id=r.client_id AND id=json_extract(c.response,'$.order.id')),json_object('error','not_found'))
ELSE c.response END))
FROM straus_requests r LEFT JOIN straus_commands c ON c.id=r.command_id
WHERE r.nonce=substr(:question,8) AND r.client_id=:client AND r.telegram_id=CAST(:telegram AS TEXT)`.trim()

/** This only reads the client's already-issued key. No stock or balance migration. */
export const importOwnKeySql = `
INSERT OR IGNORE INTO straus_subscriptions(client_id,vpn_key)
SELECT :client,:key WHERE :key LIKE 'vmess://%' AND length(:key)>8
AND EXISTS(SELECT 1 FROM straus_requests WHERE nonce=substr(:question,8) AND client_id=:client AND telegram_id=CAST(:telegram AS TEXT))`.trim()

/** Before cutover, read the existing tables without inventing a zero SQL balance. */
export const legacyProfileSql = `
SELECT 'v1:'||CASE WHEN (SELECT value FROM straus_config WHERE name='migration_ready')='0'
AND json_type(j,'$.result.profile')='object' THEN json_set(j,
'$.result.profile.balanceStars',CASE WHEN :balance='' OR :balance IS NULL THEN 0 WHEN CAST(:balance AS TEXT) NOT GLOB '*[^0-9]*' THEN CAST(:balance AS INTEGER) ELSE NULL END,
'$.result.profile.referrals.invited',CASE WHEN :invited='' OR :invited IS NULL THEN 0 WHEN CAST(:invited AS TEXT) NOT GLOB '*[^0-9]*' THEN CAST(:invited AS INTEGER) ELSE NULL END,
'$.result.profile.referrals.paid',NULL,'$.result.profile.referrals.accruedStars',NULL,
'$.result.profile.subscription.vpnKey',CASE WHEN :key LIKE 'vmess://%' AND length(:key)>8 THEN :key ELSE json_extract(j,'$.result.profile.subscription.vpnKey') END)
ELSE j END FROM (SELECT CASE WHEN json_valid(substr(:response,4)) THEN substr(:response,4) ELSE '{}' END AS j)`.trim()
