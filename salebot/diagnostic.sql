-- Read-only checks. No VPN keys, credentials, Telegram IDs or customer balances.
PRAGMA integrity_check;
SELECT name,value FROM straus_config WHERE name IN
 ('schema_version','commerce_enabled','migration_ready','usdt_enabled','reminders_enabled','worker_enabled');
SELECT tariff_id,state,count(*) AS keys_count FROM straus_stock GROUP BY tariff_id,state;
SELECT status,count(*) AS orders_count FROM straus_orders GROUP BY status;
SELECT stars_offset,stars_cycle,last_completed_at,last_run_at,lease_until FROM straus_worker_state;
-- Ambiguous delivery needs operator inspection; explicit rejections have a scheduled retry.
SELECT stage,count(*) AS uncertain_deliveries FROM straus_reminder_dispatches
 WHERE telegram_message_id IS NULL AND NOT EXISTS (
  SELECT 1 FROM straus_reminder_retries r
  WHERE r.client_id=straus_reminder_dispatches.client_id
   AND r.revision=straus_reminder_dispatches.revision
   AND r.stage=straus_reminder_dispatches.stage
   AND r.retry_at>straus_reminder_dispatches.attempted_at
 ) GROUP BY stage;
-- Separate successful charges for an already-settled order must not disappear silently.
SELECT count(*) AS unmatched_star_charges FROM straus_star_receipts r
 JOIN straus_orders o ON o.id=r.order_id
 WHERE r.refunded=0 AND o.status<>'pending'
 AND NOT EXISTS(SELECT 1 FROM straus_payment_events e WHERE e.id='stars:'||r.id);
SELECT count(*) AS refunded_settled_charges FROM straus_star_receipts r
 JOIN straus_payment_events e ON e.id='stars:'||r.id WHERE r.refunded=1;
