-- VELORA RLS policies based on the export with local cashier branch restrictions. Required after 06_rls.sql.
-- RLS must remain enabled and correct when adapting this schema.

CREATE POLICY "Store admins delete customers" ON "public"."customers" AS PERMISSIVE FOR DELETE TO PUBLIC USING ((( SELECT is_super_admin() AS is_super_admin) OR ( SELECT is_store_admin(customers.store_id) AS is_store_admin)));
CREATE POLICY "Store admins update customers" ON "public"."customers" AS PERMISSIVE FOR UPDATE TO PUBLIC USING ((( SELECT is_super_admin() AS is_super_admin) OR ( SELECT is_store_admin(customers.store_id) AS is_store_admin))) WITH CHECK ((( SELECT is_super_admin() AS is_super_admin) OR ( SELECT is_store_admin(customers.store_id) AS is_store_admin)));
CREATE POLICY "Store admins insert customers" ON "public"."customers" AS PERMISSIVE FOR INSERT TO PUBLIC WITH CHECK ((( SELECT is_super_admin() AS is_super_admin) OR ( SELECT is_store_admin(customers.store_id) AS is_store_admin)));
CREATE POLICY "Store admins read customers" ON "public"."customers" AS PERMISSIVE FOR SELECT TO PUBLIC USING ((( SELECT is_super_admin() AS is_super_admin) OR ( SELECT is_store_admin(customers.store_id) AS is_store_admin)));
CREATE POLICY "Admins manage loyalty programs" ON "public"."loyalty_programs" AS PERMISSIVE FOR ALL TO PUBLIC USING ((( SELECT is_super_admin() AS is_super_admin) OR ( SELECT is_store_admin(loyalty_programs.store_id) AS is_store_admin))) WITH CHECK ((( SELECT is_super_admin() AS is_super_admin) OR ( SELECT is_store_admin(loyalty_programs.store_id) AS is_store_admin)));
CREATE POLICY "Members read loyalty programs" ON "public"."loyalty_programs" AS PERMISSIVE FOR SELECT TO PUBLIC USING ((( SELECT is_super_admin() AS is_super_admin) OR ( SELECT is_store_member(loyalty_programs.store_id) AS is_store_member)));
-- A sale reference in the ledger is subject to the transaction's branch scope.
CREATE POLICY "Members read points history" ON public.points_ledger FOR SELECT TO authenticated
USING (
  (SELECT public.is_super_admin()) OR public.is_store_admin(store_id)
  OR (public.is_store_member(store_id) AND (
    transaction_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.transactions t
      WHERE t.store_id=points_ledger.store_id AND t.id=points_ledger.transaction_id
    )
  ))
);
CREATE POLICY "Users read own profile" ON "public"."profiles" AS PERMISSIVE FOR SELECT TO PUBLIC USING (((id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_super_admin() AS is_super_admin)));
CREATE POLICY "Users update own profile" ON "public"."profiles" AS PERMISSIVE FOR UPDATE TO PUBLIC USING ((id = ( SELECT auth.uid() AS uid))) WITH CHECK (((id = ( SELECT auth.uid() AS uid)) AND (platform_role = 'user'::text)));
CREATE POLICY "Admins read redemptions" ON "public"."redemptions" AS PERMISSIVE FOR SELECT TO PUBLIC USING ((( SELECT is_super_admin() AS is_super_admin) OR ( SELECT is_store_admin(redemptions.store_id) AS is_store_admin)));
CREATE POLICY "Admins manage rewards" ON "public"."rewards" AS PERMISSIVE FOR ALL TO PUBLIC USING ((( SELECT is_super_admin() AS is_super_admin) OR ( SELECT is_store_admin(rewards.store_id) AS is_store_admin))) WITH CHECK ((( SELECT is_super_admin() AS is_super_admin) OR ( SELECT is_store_admin(rewards.store_id) AS is_store_admin)));
CREATE POLICY "Members read rewards" ON "public"."rewards" AS PERMISSIVE FOR SELECT TO PUBLIC USING ((( SELECT is_super_admin() AS is_super_admin) OR ( SELECT is_store_member(rewards.store_id) AS is_store_member)));
CREATE POLICY "Active members read branch directory" ON public.store_branches FOR SELECT TO authenticated
USING (
  (SELECT public.is_super_admin()) OR public.is_store_admin(store_id)
  OR (public.is_store_member(store_id) AND is_active AND NOT EXISTS (
    SELECT 1 FROM public.store_cashier_branches a
    WHERE a.store_id=store_branches.store_id AND a.user_id=(SELECT auth.uid())
      AND a.branch_id<>store_branches.id
  ))
);
CREATE POLICY "cashier_assignment_read" ON "public"."store_cashier_branches" AS PERMISSIVE FOR SELECT TO PUBLIC USING ((is_store_admin(store_id) OR ((user_id = ( SELECT auth.uid() AS uid)) AND is_store_member(store_id))));
CREATE POLICY "Members read store membership" ON "public"."store_members" AS PERMISSIVE FOR SELECT TO PUBLIC USING (((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_super_admin() AS is_super_admin) OR ( SELECT is_store_admin(store_members.store_id) AS is_store_admin)));
CREATE POLICY "Super admins manage memberships" ON "public"."store_members" AS PERMISSIVE FOR ALL TO PUBLIC USING (( SELECT is_super_admin() AS is_super_admin)) WITH CHECK (( SELECT is_super_admin() AS is_super_admin));
CREATE POLICY "Members and admins read stores" ON "public"."stores" AS PERMISSIVE FOR SELECT TO PUBLIC USING ((( SELECT is_super_admin() AS is_super_admin) OR ( SELECT is_store_member(stores.id) AS is_store_member)));
CREATE POLICY "Super admins delete stores" ON "public"."stores" AS PERMISSIVE FOR DELETE TO PUBLIC USING (( SELECT is_super_admin() AS is_super_admin));
CREATE POLICY "Super admins insert stores" ON "public"."stores" AS PERMISSIVE FOR INSERT TO PUBLIC WITH CHECK (( SELECT is_super_admin() AS is_super_admin));
CREATE POLICY "Super admins update stores" ON "public"."stores" AS PERMISSIVE FOR UPDATE TO PUBLIC USING (( SELECT is_super_admin() AS is_super_admin)) WITH CHECK (( SELECT is_super_admin() AS is_super_admin));
CREATE POLICY "Platform admins create plans" ON "public"."subscription_plans" AS PERMISSIVE FOR INSERT TO PUBLIC WITH CHECK (( SELECT is_super_admin() AS is_super_admin));
CREATE POLICY "Platform admins read plans" ON "public"."subscription_plans" AS PERMISSIVE FOR SELECT TO PUBLIC USING (( SELECT is_super_admin() AS is_super_admin));
CREATE POLICY "Platform admins update plans" ON "public"."subscription_plans" AS PERMISSIVE FOR UPDATE TO PUBLIC USING (( SELECT is_super_admin() AS is_super_admin)) WITH CHECK (( SELECT is_super_admin() AS is_super_admin));
CREATE POLICY "Super admins manage subscriptions" ON "public"."subscriptions" AS PERMISSIVE FOR ALL TO PUBLIC USING (( SELECT is_super_admin() AS is_super_admin)) WITH CHECK (( SELECT is_super_admin() AS is_super_admin));
CREATE POLICY "Members insert transactions" ON "public"."transactions" AS PERMISSIVE FOR INSERT TO PUBLIC WITH CHECK ((( SELECT is_super_admin() AS is_super_admin) OR ( SELECT is_store_member(transactions.store_id) AS is_store_member)));
-- Use the branch directory policy for assigned cashiers. Unassigned members
-- retain the store's existing branch selection and branchless sale behavior.
CREATE POLICY "Members read transactions" ON public.transactions FOR SELECT TO authenticated
USING (
  (SELECT public.is_super_admin()) OR public.is_store_admin(store_id)
  OR (public.is_store_member(store_id) AND (
    EXISTS (SELECT 1 FROM public.store_branches b
            WHERE b.store_id=transactions.store_id AND b.id=transactions.branch_id)
    OR (branch_id IS NULL AND NOT EXISTS (
      SELECT 1 FROM public.store_cashier_branches a
      WHERE a.store_id=transactions.store_id AND a.user_id=(SELECT auth.uid())
    ))
  ))
);
CREATE POLICY "Admins read wallet cards" ON "public"."wallet_cards" AS PERMISSIVE FOR SELECT TO PUBLIC USING ((( SELECT is_super_admin() AS is_super_admin) OR ( SELECT is_store_admin(wallet_cards.store_id) AS is_store_admin)));

CREATE POLICY "Active managers edit notification drafts" ON public.notification_drafts
 FOR ALL TO authenticated
 USING (public.is_store_admin(store_id))
 WITH CHECK (public.is_store_admin(store_id) AND (branch_id IS NULL OR EXISTS (
   SELECT 1 FROM public.store_branches b WHERE b.id=notification_drafts.branch_id
    AND b.store_id=notification_drafts.store_id AND b.is_active
 )));
