-- Post-upgrade audit, requires issued_receipts and current reversal columns.
-- Counts only. Run on a disposable restored copy in a read-only transaction.
WITH claims AS (
 SELECT store_id,reference_number,amount,'sale' AS action FROM public.transactions
 WHERE reference_number LIKE 'VL-%'
 UNION ALL
 SELECT store_id,reference_number,NULL::numeric,'stamp' FROM velora_private.stamp_events
 WHERE event_type='earn' AND reference_number LIKE 'VL-%'
 UNION ALL
 SELECT store_id,reference_number,NULL::numeric,'credit' FROM velora_private.cashback_events
 WHERE kind='spend' AND reference_number LIKE 'VL-%'
), source_collision AS (
 SELECT store_id,upper(translate(btrim(source_invoice_id),
 '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹','01234567890123456789'))
 FROM velora_private.issued_receipts GROUP BY 1,2 HAVING count(*)>1
), unresolved_voids AS (
 SELECT r.verification_code FROM velora_private.issued_receipts r
 WHERE r.voided_at IS NOT NULL AND (
 EXISTS(SELECT 1 FROM public.transactions t WHERE t.store_id=r.store_id
 AND t.reference_number=r.verification_code AND t.status='completed')
 OR EXISTS(SELECT 1 FROM velora_private.stamp_events e WHERE e.store_id=r.store_id
 AND e.reference_number=r.verification_code AND e.event_type='earn'
 AND NOT EXISTS(SELECT 1 FROM velora_private.stamp_events x WHERE x.reverses_event_id=e.id
 AND x.store_id=e.store_id AND x.customer_id=e.customer_id AND x.event_type='reverse_earn' AND x.delta=-e.delta))
 OR EXISTS(SELECT 1 FROM velora_private.cashback_events e WHERE e.store_id=r.store_id
 AND e.reference_number=r.verification_code AND e.kind='spend'
 AND NOT EXISTS(SELECT 1 FROM velora_private.cashback_events x WHERE x.reverses_event_id=e.id
 AND x.store_id=e.store_id AND x.customer_id=e.customer_id AND x.kind='reverse_spend' AND x.delta=-e.delta))
 )
), wrong_stamp_reversal AS (
 SELECT 1 FROM velora_private.stamp_events x
 LEFT JOIN velora_private.stamp_events e ON e.id=x.reverses_event_id
 WHERE x.event_type='reverse_earn' AND
 (e.id IS NULL OR e.event_type<>'earn' OR x.store_id<>e.store_id OR x.customer_id<>e.customer_id
 OR x.delta<>-e.delta OR x.reference_number IS DISTINCT FROM e.reference_number)
), wrong_credit_reversal AS (
 SELECT 1 FROM velora_private.cashback_events x
 LEFT JOIN velora_private.cashback_events e ON e.id=x.reverses_event_id
 WHERE x.kind IN ('reverse_earn','reverse_spend') AND
 (e.id IS NULL OR x.kind<>'reverse_'||e.kind OR x.store_id<>e.store_id
 OR x.customer_id<>e.customer_id OR x.delta<>-e.delta
 OR (x.kind='reverse_spend' AND x.reference_number IS DISTINCT FROM e.reference_number))
)
SELECT json_build_object(
 'normalized_source_collision_groups',(SELECT count(*) FROM source_collision),
 'receipt_claim_missing_or_foreign_rows',(SELECT count(*) FROM claims c
 LEFT JOIN velora_private.issued_receipts r ON r.verification_code=c.reference_number
 WHERE r.verification_code IS NULL OR r.store_id<>c.store_id),
 'receipt_sale_amount_mismatch_rows',(SELECT count(*) FROM claims c
 JOIN velora_private.issued_receipts r ON r.verification_code=c.reference_number AND r.store_id=c.store_id
 WHERE c.action='sale' AND c.amount<>r.amount),
 'voided_receipts_pending_settlement',(SELECT count(*) FROM unresolved_voids),
 'stamp_reversal_mismatch_rows',(SELECT count(*) FROM wrong_stamp_reversal),
 'cashback_reversal_mismatch_rows',(SELECT count(*) FROM wrong_credit_reversal)
);
