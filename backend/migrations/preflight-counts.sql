-- Count-only migration preflight. No DDL, DML, credentials or row identifiers.
-- Run with a read-only repeatable-read transaction, see README.
WITH phones AS (
 SELECT store_id, regexp_replace(translate(phone,
 '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹','01234567890123456789'),
 '[[:space:]()-]', '', 'g') AS normalized
 FROM public.customers
), phone_groups AS (
 SELECT store_id,ltrim(normalized,'+') AS phone_key
 FROM phones WHERE normalized ~ '^\+?[0-9]{8,15}$'
 GROUP BY 1,2 HAVING count(*) > 1
), claims_raw AS (
 SELECT store_id,customer_id,branch_id,reference_number,'sale' AS action FROM public.transactions
 WHERE reference_number IS NOT NULL
 UNION ALL
 SELECT store_id,customer_id,assigned_branch_id,reference_number,'stamp' FROM velora_private.stamp_events
 WHERE event_type='earn' AND reference_number IS NOT NULL
 UNION ALL
 SELECT store_id,customer_id,assigned_branch_id,reference_number,'credit' FROM velora_private.cashback_events
 WHERE kind='spend' AND reference_number IS NOT NULL
), claims AS (
 SELECT store_id,customer_id,branch_id,action,
 upper(translate(btrim(reference_number),
 '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹','01234567890123456789')) AS ref
 FROM claims_raw
), same_action AS (
 SELECT store_id,ref,action FROM claims GROUP BY 1,2,3 HAVING count(*)>1
), conflicting_claims AS (
 SELECT store_id,ref FROM claims GROUP BY 1,2
 HAVING count(DISTINCT customer_id)>1 OR count(DISTINCT branch_id)>1
), ledger AS (
 SELECT store_id,customer_id,sum(points_change) AS total
 FROM public.points_ledger GROUP BY 1,2
), replay_mismatch AS (
 SELECT 1 FROM velora_private.sale_requests s
 LEFT JOIN public.transactions t ON t.id=s.transaction_id
 WHERE t.id IS NULL OR (s.store_id,s.customer_id,s.branch_id,s.amount)
 IS DISTINCT FROM (t.store_id,t.customer_id,t.branch_id,t.amount)
 OR upper(translate(btrim(s.reference_number),'٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹','01234567890123456789'))
 IS DISTINCT FROM upper(translate(btrim(t.reference_number),'٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹','01234567890123456789'))
)
SELECT json_build_object(
 'phone_collision_groups',(SELECT count(*) FROM phone_groups),
 'invalid_phone_rows',(SELECT count(*) FROM phones WHERE normalized !~ '^\+?[0-9]{8,15}$'),
 'same_action_receipt_collision_groups',(SELECT count(*) FROM same_action),
 'conflicting_receipt_owner_or_branch_groups',(SELECT count(*) FROM conflicting_claims),
 'empty_receipt_reference_rows',(SELECT count(*) FROM claims WHERE ref=''),
 'sale_replay_mismatch_rows',(SELECT count(*) FROM replay_mismatch),
 'cashier_assignment_review_rows',(SELECT count(*) FROM public.store_cashier_branches a
 LEFT JOIN public.store_members m ON m.store_id=a.store_id AND m.user_id=a.user_id
 LEFT JOIN public.store_branches b ON b.store_id=a.store_id AND b.id=a.branch_id
 WHERE m.id IS NULL OR m.role<>'cashier' OR m.status<>'active'
 OR b.id IS NULL OR NOT b.is_active),
 'points_ledger_review_rows',(SELECT count(*) FROM public.customers c
 LEFT JOIN ledger l ON l.store_id=c.store_id AND l.customer_id=c.id
 WHERE c.points_balance IS DISTINCT FROM coalesce(l.total,0)),
 'negative_stamp_balance_groups',(SELECT count(*) FROM
 (SELECT 1 FROM velora_private.stamp_events GROUP BY store_id,customer_id HAVING sum(delta)<0) q),
 'negative_credit_balance_groups',(SELECT count(*) FROM
 (SELECT 1 FROM velora_private.cashback_events GROUP BY store_id,customer_id HAVING sum(delta)<0) q)
);
