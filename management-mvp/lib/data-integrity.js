'use strict';
// A single SQL statement gives a consistent snapshot across all tables. Counts only; no private beneficiary details.
// Exact integrity failures are kept separate from review candidates and operational coverage.
const checks=[
 ['duplicate_studios','Duplicate studio names','error',"SELECT lower(btrim(name)) FROM studios GROUP BY 1 HAVING count(*)>1"],
 ['duplicate_codes','Duplicate beneficiary codes','error',"SELECT lower(btrim(code)) FROM beneficiaries GROUP BY 1 HAVING count(*)>1"],
 ['duplicate_receipts','Duplicate storage write receipts','error',"SELECT entity_id FROM audit_log WHERE action='storage_request' GROUP BY 1 HAVING count(*)>1"],
 ['user_studio','Beneficiary account linked to wrong studio','error',"SELECT u.id FROM app_users u JOIN beneficiaries b ON b.id=u.beneficiary_id WHERE u.studio_id IS DISTINCT FROM b.studio_id"],
 ['enrolment_studio','Enrollment linked to wrong studio','error',"SELECT e.id FROM diva_batch_enrolments e JOIN beneficiaries b ON b.id=e.beneficiary_id WHERE e.studio_id<>b.studio_id"],
 ['current_enrolment','Active beneficiary has no matching current enrollment','error',`SELECT b.id FROM beneficiaries b WHERE b.active AND b.code NOT LIKE 'DEMO-%' AND NOT EXISTS (SELECT 1 FROM diva_batch_enrolments e JOIN diva_batches d ON d.id=e.batch_id AND d.studio_id=e.studio_id WHERE e.beneficiary_id=b.id AND e.studio_id=b.studio_id AND d.name_key=lower(regexp_replace(btrim(coalesce(b.batch,'')),'[[:space:]_-]+','','g')) AND e.category=b.category)`],
 ['over_assigned','Order allocated beyond quantity received','error',"SELECT o.id FROM studio_work_orders o JOIN studio_work_assignments a ON a.order_id=o.id GROUP BY o.id HAVING sum(a.pieces)>o.pieces_received"],
 ['over_processed','Assignment processed beyond quantity assigned','error',"SELECT a.id FROM studio_work_assignments a JOIN studio_work_progress g ON g.assignment_id=a.id GROUP BY a.id HAVING sum(g.accepted+g.rejected)>a.pieces"],
 ['completion_mismatch','Closed assignment has incomplete progress','error',"SELECT a.id FROM studio_work_assignments a LEFT JOIN studio_work_progress g ON g.assignment_id=a.id WHERE a.completed_date IS NOT NULL GROUP BY a.id HAVING coalesce(sum(g.accepted+g.rejected),0)<>a.pieces"],
 ['production_balance','Production pieces differ from allocated pieces','error',"SELECT p.id FROM production p LEFT JOIN allocations l ON l.production_id=p.id AND l.studio_id=p.studio_id GROUP BY p.id HAVING coalesce(sum(l.pieces),0)<>p.pieces_completed"],
 ['progress_link','Completion linked to incorrect production, studio, date or beneficiary','error',"SELECT g.id FROM studio_work_progress g JOIN studio_work_assignments a ON a.id=g.assignment_id WHERE NOT EXISTS (SELECT 1 FROM production p JOIN allocations l ON l.production_id=p.id AND l.studio_id=p.studio_id WHERE p.id=g.production_id AND p.studio_id=a.studio_id AND p.work_date=g.work_date AND l.beneficiary_id=a.beneficiary_id AND l.pieces=g.accepted)"],
 ['assignment_link','Closed assignment points to different studio','error',"SELECT a.id FROM studio_work_assignments a JOIN production p ON p.id=a.production_id WHERE a.studio_id<>p.studio_id"],
 ['missing_facts','Allocation missing from reporting view','error',"SELECT l.id FROM allocations l LEFT JOIN diva_production_fact f ON f.allocation_id=l.id WHERE f.allocation_id IS NULL"],
 ['duplicate_facts','Allocation repeated in reporting view','error',"SELECT allocation_id FROM diva_production_fact GROUP BY 1 HAVING count(*)>1"],
 ['missing_snapshot','Completed work missing batch-at-work snapshot','error',"SELECT allocation_id FROM diva_production_fact WHERE NOT is_demo AND nullif(btrim(batch_at_work),'') IS NULL"],
 ['missing_reconciliation','Production day missing income reconciliation','error',"SELECT DISTINCT f.beneficiary_id,f.studio_id,f.work_date FROM diva_production_fact f LEFT JOIN diva_income_day r ON r.beneficiary_id=f.beneficiary_id AND r.studio_id=f.studio_id AND r.work_date=f.work_date WHERE NOT f.is_demo AND r.beneficiary_id IS NULL"],
 ['missing_self_income','Beneficiary income missing reconciliation','error',"SELECT i.id FROM self_income i LEFT JOIN diva_income_day r ON r.beneficiary_id=i.beneficiary_id AND r.studio_id=i.studio_id AND r.work_date=i.work_date WHERE r.beneficiary_id IS NULL"],
 ['duplicate_archive_cells','Exact duplicate archived source cells','error',"SELECT source_file,source_sheet,source_row,source_column FROM diva_archive_income_fact GROUP BY 1,2,3,4 HAVING count(*)>1"],
 ['similar_people','Similar active beneficiary names in same studio','review',"SELECT studio_id,lower(btrim(name)) FROM beneficiaries WHERE active AND code NOT LIKE 'DEMO-%' GROUP BY 1,2 HAVING count(*)>1"],
 ['similar_orders','Similar work orders (date/vendor/product/quantity/rate)','review',"SELECT studio_id,received_date,vendor_id,product_id,pieces_received,vendor_rate FROM studio_work_orders GROUP BY 1,2,3,4,5,6 HAVING count(*)>1"],
 ['similar_archive_rows','Archive name/month with multiple source rows (not proof of duplication)','review',"SELECT studio,source_sheet,lower(btrim(beneficiary_name)),month_start FROM diva_archive_income_fact GROUP BY 1,2,3,4 HAVING count(DISTINCT source_row)>1"],
 ['no_manager','Active centers with enrolled beneficiaries but no active manager','coverage',"SELECT s.id FROM studios s WHERE s.active AND EXISTS(SELECT 1 FROM beneficiaries b WHERE b.studio_id=s.id AND b.active AND b.code NOT LIKE 'DEMO-%') AND NOT EXISTS(SELECT 1 FROM app_users u WHERE u.studio_id=s.id AND u.role='manager' AND u.active)"],
 ['unsubmitted_income','Production days without beneficiary self-income submission','coverage',"SELECT r.beneficiary_id,r.studio_id,r.work_date FROM diva_income_day r WHERE NOT r.is_demo AND r.manager_income IS NOT NULL AND r.beneficiary_income IS NULL"]
];
const esc=x=>"'"+x.replaceAll("'","''")+"'";
const checkSQL=checks.map(([id,label,severity,sql])=>`SELECT ${esc(id)} AS id,${esc(label)} AS label,${esc(severity)} AS severity,count(*)::int AS count FROM (${sql}) issue`).join(' UNION ALL ');
const coverageSQL=`SELECT s.id::text,s.name,s.active,
 (SELECT count(*)::int FROM beneficiaries b WHERE b.studio_id=s.id AND b.active AND b.code NOT LIKE 'DEMO-%') beneficiaries,
 (SELECT count(*)::int FROM app_users u WHERE u.studio_id=s.id AND u.active AND u.role='manager') managers,
 (SELECT count(*)::int FROM diva_batches d WHERE d.studio_id=s.id) batches,
 (SELECT count(*)::int FROM attendance a JOIN beneficiaries b ON b.id=a.beneficiary_id AND b.studio_id=a.studio_id WHERE a.studio_id=s.id AND b.code NOT LIKE 'DEMO-%') attendance,
 (SELECT count(*)::int FROM studio_work_orders o WHERE o.studio_id=s.id) orders,
 (SELECT count(*)::int FROM diva_production_fact f WHERE f.studio_id=s.id AND NOT f.is_demo) production,
 (SELECT count(*)::int FROM diva_income_day r WHERE r.studio_id=s.id AND NOT r.is_demo AND r.manager_income IS NOT NULL AND r.beneficiary_income IS NULL) pending_income,
 (SELECT count(*)::int FROM diva_archive_income_fact f WHERE lower(btrim(f.studio))=lower(btrim(s.name))) archived
 FROM studios s ORDER BY s.name`;
const SQL=`WITH checks AS (${checkSQL}), coverage AS (${coverageSQL})
 SELECT jsonb_build_object('checked_at',now(),'checks',(SELECT jsonb_agg(to_jsonb(c) ORDER BY severity,id) FROM checks c),'studios',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY name) FROM coverage s),'[]'::jsonb)) payload`;
async function read(q){return (await q(SQL)).rows[0].payload}
module.exports={read,SQL,checks};
