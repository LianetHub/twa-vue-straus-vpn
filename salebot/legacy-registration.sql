INSERT OR REPLACE INTO straus_legacy_imports(client_id,telegram_id,vpn_key,referrer_id,rewarded,invoice_id,tariff_id)
VALUES(:client,CAST(:telegram AS TEXT),:key,
 CASE WHEN length(CAST(:referrer AS TEXT)) BETWEEN 1 AND 16 AND CAST(:referrer AS TEXT) NOT GLOB '*[^0-9]*' THEN CAST(:referrer AS INTEGER) ELSE NULL END,
 CASE WHEN CAST(:rewarded AS TEXT)='1' THEN 1 ELSE 0 END,CAST(:invoice AS TEXT),:tariff);
