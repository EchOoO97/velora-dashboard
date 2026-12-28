# Velora development batch — 50 implementation and verification subtasks

These are granular engineering tasks, not 50 independent product modules. Implemented in the preview branch and connected Supabase project. No native Wallet or recovery activation, no production merge, no changes to existing customer data.

## Database reporting
1. [x] Store/date indexes for transactions, redemptions and customers
2. [x] Bounded analytics RPC
3. [x] Active manager authorization
4. [x] Inclusive date range validation (366 days maximum)
5. [x] Timezone-aware reporting boundaries
6. [x] Store-scoped branch validation
7. [x] Exclude cancelled invoices from completed sales
8. [x] Aggregate sales value
9. [x] Aggregate completed invoice count
10. [x] Average invoice value
11. [x] Earned points total
12. [x] Distinct purchasing customer count
13. [x] Repeat purchasers (2+ completed invoices in range)
14. [x] Count cancelled invoices by original transaction date
15. [x] Previous equal-length period summary
16. [x] Local-day grouping
17. [x] Zero-fill days without sales
18. [x] New-customer count for period
19. [x] Current active-customer count
20. [x] Completed redemption count
21. [x] Cancelled redemption count
22. [x] Redeemed points total
23. [x] Earned stamps total
24. [x] Stamp reward redemption count

## API and report UI
25. [x] Deploy store-analytics Edge Function
26. [x] Validate authenticated caller and request fields
27. [x] 7/30/90-day presets
28. [x] Branch selector with inactive branches
29. [x] Cairo/UTC selector
30. [x] Daily sales chart
31. [x] Previous-period comparisons and repeat percentage
32. [x] Daily CSV export
33. [x] Print report action and print styles
34. [x] Invalidate stale report/export on filter change
35. [x] Capture report branch label at request time

## Store onboarding
36. [x] Manager-scoped readiness RPC
37. [x] Deploy store-launch-readiness Edge Function
38. [x] Launch checklist navigation and home shortcut
39. [x] Loyalty mode readiness
40. [x] Saved branding readiness
41. [x] Logo presence check
42. [x] Active point rewards check
43. [x] Active staff count
44. [x] Active branch count
45. [x] Active customer count
46. [x] Completed invoice count
47. [x] Required vs optional progress and navigation

## Verification
48. [x] SQL rollback tests for reporting, access and bounds
49. [x] Readiness counts and authorization test
50. [x] Mock DOM/API tests for report filters, chart, export availability, stale result and readiness modes

## Remaining verification
- Real authenticated browser/API and CSV/print output tests; actual scanner tests; large-volume database performance testing.
- Revenue is limited to completed Velora-recorded invoices. Store-wide customer/redemption/stamp stats are not branch-filtered. Reports use current transaction/redemption status, not historical as-of accounting.
- Wallet credentials, Apple signing, periodic synchronization and recovery/OTP activation remain outstanding. Private commercial agreements stay unchanged.
