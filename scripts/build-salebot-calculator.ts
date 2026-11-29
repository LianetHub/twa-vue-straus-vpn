import { writeFileSync } from 'node:fs'
import { acceptRequestSql, responseSql, legacyProfileSql } from '../lib/bridge-queries.js'

const line=(query:string)=>JSON.stringify(query.replace(/\s+/g,' '))
// No variable interpolation in SQL. Native Salebot parameters remain values.
const params='{"request":client.twa_request,"question":question,"client":client_id,"telegram":platform_id,"key":vpn_key,"refPaid":client.ref_paid,"referrer":client.ref}'
writeFileSync('salebot/bridge.calculator.txt',[
 `twa_accept = sql(${line(acceptRequestSql)}, ${params})`,
 `twa_result = sql_value(${line(responseSql)}, {"question":question,"client":client_id,"telegram":platform_id})`,
 `twa_legacy_balance = find_record(2, client_id, 'Партнёр', 'Звёзды')`,
 `twa_legacy_invited = find_record(2, client_id, 'Партнёр', 'Рефералы')`,
 `client.twa_response = sql_value(${line(legacyProfileSql)}, {"response":twa_result,"balance":twa_legacy_balance,"invited":twa_legacy_invited,"key":vpn_key})`,
 '',
].join('\n'))
