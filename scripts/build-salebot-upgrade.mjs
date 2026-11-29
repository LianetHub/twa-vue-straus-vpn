import { readFileSync, writeFileSync } from 'node:fs'

const schema = readFileSync('salebot/schema.sql', 'utf8')
const all = [schema, ...['bridge.sql', 'reminders.sql', 'worker.sql', 'trial.sql', 'legacy-cutover.sql', 'promos.sql'].map(file => readFileSync('salebot/' + file, 'utf8'))].join('\n')
const drops = [...all.matchAll(/CREATE (TRIGGER|VIEW) IF NOT EXISTS (straus_\w+)/g)]
  .map(([, kind, name]) => `DROP ${kind} IF EXISTS ${name};`).join('\n')
const subscription = schema.match(/CREATE TABLE IF NOT EXISTS straus_subscriptions\([\s\S]+?\n\);/)[0]
const rebuild = subscription.replace('IF NOT EXISTS straus_subscriptions', 'straus_subscriptions_next') + `
INSERT INTO straus_subscriptions_next SELECT * FROM straus_subscriptions;
DROP TABLE straus_subscriptions;
ALTER TABLE straus_subscriptions_next RENAME TO straus_subscriptions;
`
writeFileSync('salebot/upgrade-v1.sql', `-- Back up the existing SQL database first. Atomic upgrade; preserves existing rows.
-- Run with the calculator stopped; leave commerce disabled until cutover checks pass.
BEGIN IMMEDIATE;
DROP INDEX IF EXISTS straus_one_unfulfilled_subscription;
${drops}
${rebuild}
${all}
UPDATE straus_requests SET args=json_remove(args,'$._legacyKey','$._legacyRewarded','$._legacyReferrer') WHERE json_valid(args);
UPDATE straus_commands SET response=json_set(response,'$.profile.subscription.vpnKey',NULL) WHERE action='profile' AND json_valid(response) AND json_type(response,'$.profile')='object';
UPDATE straus_config SET value='2' WHERE name='schema_version';
INSERT OR IGNORE INTO straus_migrations(name,details) VALUES('accounting-periods-v2','Calendar periods, shared legacy keys, provider receipt commands');
COMMIT;
`)
// Keep the historical filename safe for operators: it now contains the full upgrade.
writeFileSync('salebot/update-command-v1.sql', '-- Superseded: use upgrade-v1.sql; command-only update lacks required tables and views.\n')
