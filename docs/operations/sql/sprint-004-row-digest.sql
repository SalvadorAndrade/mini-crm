-- Row-level digest of the pre-0003 business data (columns that existed before 0003 only). Same query on the restored
-- backup and on hosted: equal digests = rows intact. Epoch microseconds avoid session time zone; texts enter as md5.
select
  (select count(*) from public.opportunities) as opportunities,
  (select md5(coalesce(string_agg(concat_ws('|', id, stage, version, source, contact_id, coalesce(owner_user_id, '-'),
     (extract(epoch from created_at) * 1000000)::bigint, (extract(epoch from updated_at) * 1000000)::bigint, md5(title)),
     ',' order by id), '')) from public.opportunities) as opportunities_digest,
  (select count(*) from public.activities) as activities,
  (select md5(coalesce(string_agg(concat_ws('|', id, opportunity_id, kind, type, coalesce(md5(body), '-'), md5(metadata::text),
     (extract(epoch from occurred_at) * 1000000)::bigint, coalesce(created_by, '-')),
     ',' order by id), '')) from public.activities) as activities_digest,
  (select count(*) from public.contacts) as contacts,
  (select md5(coalesce(string_agg(concat_ws('|', id, version, md5(display_name), (extract(epoch from updated_at) * 1000000)::bigint),
     ',' order by id), '')) from public.contacts) as contacts_digest,
  (select count(*) from public.contact_identifiers) as identifiers,
  (select md5(coalesce(string_agg(concat_ws('|', id, contact_id, type, md5(value_normalized), is_primary), ',' order by id), ''))
     from public.contact_identifiers) as identifiers_digest;
