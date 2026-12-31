-- CI synthetic records only; never export identifiers or row contents.
SET TIME ZONE 'UTC';
SELECT format(
 'SELECT %L, count(*), md5(coalesce(string_agg(to_jsonb(t)::text,E''\\n'' ORDER BY to_jsonb(t)::text COLLATE "C"),'''')) FROM %I.%I t;',
 n.nspname||'.'||c.relname,n.nspname,c.relname)
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE c.relkind='r' AND n.nspname IN ('public','velora_private','auth','storage')
ORDER BY n.nspname,c.relname
\gexec
