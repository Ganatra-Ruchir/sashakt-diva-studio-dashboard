'use strict';
// The audit records give a date and actor for each stock distribution.
// Older assignments without a distribution audit are attributed to receipt date.
const ordersSQL = `WITH orders AS (
 SELECT o.id,o.studio_id,s.name studio,o.received_date,o.pieces_received,o.vendor_rate,v.name vendor,p.name product,o.extra_fields,
 coalesce(nullif(u.display_name,''),u.username::text,'Unknown') receiver
 FROM studio_work_orders o JOIN studios s ON s.id=o.studio_id JOIN vendors v ON v.id=o.vendor_id JOIN products p ON p.id=o.product_id
 LEFT JOIN app_users u ON u.id=o.created_by
 WHERE ($1::bigint IS NULL OR o.studio_id=$1) AND o.received_date <= $2::date AND v.name !~* '^DEMO' AND p.name !~* '^DEMO'
), audit AS (
 SELECT o.id order_id,e->>'beneficiary_id' beneficiary_id,(e->>'pieces')::int pieces,
 CASE WHEN l.new_value->>'action'='assign_stock' THEN coalesce(nullif(l.new_value->>'recorded_date','')::date,(l.created_at AT TIME ZONE 'Asia/Kolkata')::date) ELSE o.received_date END event_day,
 coalesce(nullif(u.display_name,''),u.username::text,'Unknown') actor
 FROM audit_log l JOIN orders o ON o.id::text=l.new_value->>'order_id'
 CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(l.new_value->'assignments')='array' THEN l.new_value->'assignments' ELSE '[]'::jsonb END) e
 LEFT JOIN app_users u ON u.id=l.actor_id WHERE l.action='storage_request'
), totals AS (
 SELECT order_id,beneficiary_id,sum(pieces) total,coalesce(sum(pieces) FILTER(WHERE event_day <= $2::date),0) asof,
 coalesce(sum(pieces) FILTER(WHERE event_day=$2::date),0) daily,
 string_agg(DISTINCT actor,', ' ORDER BY actor) FILTER(WHERE event_day <= $2::date) actors,
 string_agg(DISTINCT actor,', ' ORDER BY actor) FILTER(WHERE event_day=$2::date) daily_actors
 FROM audit GROUP BY order_id,beneficiary_id
), workers AS (
 SELECT a.id,a.order_id,a.beneficiary_id::text beneficiary_id,b.name,b.code,coalesce(a.batch_at_assignment,b.batch,'Unassigned') batch,
 coalesce(a.category_at_assignment,b.category) category,a.rate,greatest(0,a.pieces-coalesce(t.total,0)) legacy,
 greatest(0,a.pieces-coalesce(t.total,0))+coalesce(t.asof,0) assigned,
 CASE WHEN o.received_date=$2::date THEN greatest(0,a.pieces-coalesce(t.total,0)) ELSE 0 END+coalesce(t.daily,0) assigned_today,
 concat_ws(', ',CASE WHEN a.pieces>coalesce(t.total,0) THEN o.receiver END,t.actors) actors,
 concat_ws(', ',CASE WHEN o.received_date=$2::date AND a.pieces>coalesce(t.total,0) THEN o.receiver END,t.daily_actors) daily_actors,
 coalesce(g.accepted,CASE WHEN a.completed_date<=$2::date THEN a.pieces ELSE 0 END,0) accepted,
 coalesce(g.rejected,0) rejected,
 coalesce(g.accepted_today,CASE WHEN a.completed_date=$2::date THEN a.pieces ELSE 0 END,0) accepted_today,
 coalesce(g.rejected_today,0) rejected_today
 FROM studio_work_assignments a JOIN orders o ON o.id=a.order_id JOIN beneficiaries b ON b.id=a.beneficiary_id AND b.code NOT LIKE 'DEMO-%'
 LEFT JOIN totals t ON t.order_id=a.order_id AND t.beneficiary_id=a.beneficiary_id::text
 LEFT JOIN LATERAL (SELECT sum(accepted) FILTER(WHERE work_date<=$2::date) accepted,sum(rejected) FILTER(WHERE work_date<=$2::date) rejected,
 CASE WHEN count(*)>0 THEN coalesce(sum(accepted) FILTER(WHERE work_date=$2::date),0) END accepted_today,
 coalesce(sum(rejected) FILTER(WHERE work_date=$2::date),0) rejected_today FROM studio_work_progress WHERE assignment_id=a.id) g ON true
), grouped AS (
 SELECT order_id,sum(assigned) assigned,sum(assigned_today) assigned_today,sum(accepted) accepted,sum(rejected) rejected,
 sum(accepted_today) accepted_today,sum(rejected_today) rejected_today,
 jsonb_agg(to_jsonb(w) ORDER BY name,id) FILTER(WHERE assigned>0) workers FROM workers w GROUP BY order_id
)
SELECT o.id::text,o.studio_id::text,o.studio,o.received_date::text,o.pieces_received received,o.vendor_rate,o.vendor,o.product,o.receiver,
 coalesce(o.extra_fields->>'custom_value',o.extra_fields->>'value','') work_detail,
 coalesce(g.assigned,0) assigned,coalesce(g.assigned_today,0) assigned_today,coalesce(g.accepted,0) accepted,coalesce(g.rejected,0) rejected,
 coalesce(g.accepted_today,0) accepted_today,coalesce(g.rejected_today,0) rejected_today,coalesce(g.workers,'[]'::jsonb) workers
 FROM orders o LEFT JOIN grouped g ON g.order_id=o.id WHERE o.received_date=$2::date OR o.pieces_received>coalesce(g.accepted,0)+coalesce(g.rejected,0)
 OR coalesce(g.assigned_today,0)>0 OR coalesce(g.accepted_today,0)+coalesce(g.rejected_today,0)>0
 ORDER BY (o.received_date=$2::date) DESC,o.received_date DESC,o.id DESC`;
const attendanceSQL = `SELECT b.id::text,b.studio_id::text,s.name studio,b.name,b.code,b.batch,b.category,b.active,a.status,a.marked_at,
 coalesce(nullif(u.display_name,''),u.username::text) marked_by
 FROM beneficiaries b JOIN studios s ON s.id=b.studio_id LEFT JOIN attendance a ON a.beneficiary_id=b.id AND a.studio_id=b.studio_id AND a.work_date=$2::date
 LEFT JOIN app_users u ON u.id=a.marked_by WHERE ($1::bigint IS NULL OR b.studio_id=$1) AND b.code NOT LIKE 'DEMO-%'
 AND ((b.active AND s.active) OR a.status IS NOT NULL) ORDER BY s.name,b.name,b.id`;
// Use recorded enrolments for historical attendance; legacy records have no date.
const attendanceHistorySQL = `SELECT b.id::text,b.studio_id::text,s.name studio,b.name,b.code,coalesce(h.batch,b.batch) batch,coalesce(h.category,b.category) category,b.active,a.status,a.marked_at,
 coalesce(nullif(u.display_name,''),u.username::text) marked_by
 FROM beneficiaries b JOIN studios s ON s.id=b.studio_id
 LEFT JOIN LATERAL (SELECT d.name batch,e.category FROM diva_batch_enrolments e JOIN diva_batches d ON d.id=e.batch_id
 WHERE e.beneficiary_id=b.id AND e.studio_id=b.studio_id AND (e.enrolled_on IS NULL OR e.enrolled_on<=$2::date)
 ORDER BY e.enrolled_on DESC NULLS LAST,e.recorded_at DESC,e.id DESC LIMIT 1) h ON true
 LEFT JOIN attendance a ON a.beneficiary_id=b.id AND a.studio_id=b.studio_id AND a.work_date=$2::date
 LEFT JOIN app_users u ON u.id=a.marked_by WHERE ($1::bigint IS NULL OR b.studio_id=$1) AND b.code NOT LIKE 'DEMO-%'
 AND ((b.active AND s.active AND (h.batch IS NOT NULL OR NOT EXISTS(SELECT 1 FROM diva_batch_enrolments e WHERE e.beneficiary_id=b.id AND e.studio_id=b.studio_id))) OR a.status IS NOT NULL)
 ORDER BY s.name,b.name,b.id`;
const activitiesSQL = `SELECT a.id::text,a.studio_id::text,s.name studio,a.title,a.notes,l.created_at,coalesce(nullif(u.display_name,''),u.username::text) actor
 FROM studio_activities a JOIN studios s ON s.id=a.studio_id
 LEFT JOIN LATERAL (SELECT actor_id,created_at FROM audit_log WHERE action='daily_activity' AND entity_id=a.id::text ORDER BY id DESC LIMIT 1) l ON true
 LEFT JOIN app_users u ON u.id=l.actor_id WHERE ($1::bigint IS NULL OR a.studio_id=$1) AND a.activity_date=$2::date ORDER BY a.id DESC`;
const remarksSQL = `SELECT r.studio_id::text,s.name studio,b.name,b.code,r.remark,r.updated_at,coalesce(nullif(u.display_name,''),u.username::text) actor
 FROM studio_daily_remarks r JOIN beneficiaries b ON b.id=r.beneficiary_id AND b.code NOT LIKE 'DEMO-%'
 JOIN studios s ON s.id=r.studio_id LEFT JOIN app_users u ON u.id=r.updated_by
 WHERE ($1::bigint IS NULL OR r.studio_id=$1) AND r.work_date=$2::date AND r.remark<>'' ORDER BY r.updated_at DESC`;
async function dailyMonitor(q,studio,day){
 const [orders,attendance,activities,remarks]=await Promise.all([ordersSQL,attendanceHistorySQL,activitiesSQL,remarksSQL].map(sql=>q(sql,[studio,day])));
 return {day,orders:orders.rows,attendance:attendance.rows,activities:activities.rows,remarks:remarks.rows};
}
module.exports={dailyMonitor,ordersSQL,attendanceSQL,attendanceHistorySQL,activitiesSQL,remarksSQL};
