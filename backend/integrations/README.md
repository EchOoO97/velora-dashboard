# Optional trusted POS gateway

This SQL is separate from the default install. It provisions no login or mapping and does not connect a POS. Do not run against a hosted database without independent review and approval.

After the canonical clean install on a disposable database, apply pos-gateway.sql in one transaction using a trusted owner of the receipt functions and private data. Keep velora_pos outside the PostgREST exposed schemas. Review default privileges, connection limits, log redaction and statement timeouts. Never use a shared pool identity, browser client, service key or cashier login.

For each trusted server adapter use a separate restricted direct database login with a name matching velora_pos_[a-z0-9_]+, NOINHERIT, no memberships and no admin rights. Use verified TLS and server-side secret management. Restrict network access to the adapter. Grant only CONNECT, USAGE on velora_pos and EXECUTE on velora_pos.submit(text,text,numeric). Check effective privileges including PUBLIC before use. Never grant the adapter private schema access or table rights. A trusted operator must map the role OID and role name from pg_roles to exactly one approved store in velora_pos.sources. Rows default to disabled. Disable a source before rotating identities and terminate old sessions. Never repoint an existing login to a different store.

The adapter independently validates the upstream payment or void, then parameterizes the following call in a short transaction.

    SELECT velora_pos.submit($1::text, $2::text, $3::numeric);

Use paid or void, the stable store-wide invoice key, and the original exact paid total. No caller-supplied store is accepted. Retry the same tuple after uncertain responses. Print the returned verification_code only after commit. Keep the code out of logs. Quarantine out-of-order voids and amount conflicts for operator reconciliation. A void blocks new claims. An authorized manager still settles outstanding awards explicitly.

The PostgreSQL 17 workflow tests separate synthetic session identities in a rolled-back transaction. Those tests cannot establish payment authenticity, vendor connectivity, deployed role grants or device acceptance.
