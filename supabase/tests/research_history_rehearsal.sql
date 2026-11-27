-- Execute after the draft's DDL and before its final rollback.
DO $test$
DECLARE
    first_digest text := repeat('a', 64);
    second_digest text := repeat('b', 64);
    artifact text := repeat('c', 64);
    publication_time numeric := 1234567890000000001;
    history_a bigint;
    history_b bigint;
    receipt record;
    client_role text;
BEGIN
    INSERT INTO nivedge_research.history
      (tenant_id, publication_id, content_sha256, published_ns, last_recorded_ns)
      VALUES ('tenant-a', 'p1', first_digest, publication_time, publication_time)
      RETURNING id INTO history_a;
    INSERT INTO nivedge_research.history
      (tenant_id, publication_id, content_sha256, published_ns, last_recorded_ns)
      VALUES ('tenant-b', 'p1', first_digest, publication_time, publication_time)
      RETURNING id INTO history_b;
    INSERT INTO nivedge_research.membership VALUES (history_a, 'actor-a', true);
    INSERT INTO nivedge_research.source_grant VALUES (history_a, 'source-1', true), (history_b, 'source-1', true);

    SELECT * INTO STRICT receipt FROM nivedge_research.append_event(
      'tenant-a', 'p1', first_digest, publication_time, 'actor-a', 0,
      '[{"id":"a","maxEvidenceAgeMs":86400000}]', NULL, NULL, NULL, NULL);
    ASSERT receipt.version = 1 AND receipt.revision = 1;
    ASSERT (SELECT published_ns FROM nivedge_research.history WHERE id = history_a) = publication_time;

    BEGIN
        PERFORM nivedge_research.append_event('tenant-b', 'p1', first_digest, publication_time,
          'actor-a', 0, '[]', NULL, NULL, NULL, NULL);
        RAISE EXCEPTION 'Cross-tenant append succeeded';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
        PERFORM nivedge_research.append_event('tenant-a', 'p1', second_digest, publication_time,
          'actor-a', 0, '[]', NULL, NULL, NULL, NULL);
        RAISE EXCEPTION 'Append with wrong fingerprint succeeded';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
        PERFORM nivedge_research.append_event('tenant-a', 'p1', first_digest, publication_time - 1,
          'actor-a', 0, '[]', NULL, NULL, NULL, NULL);
        RAISE EXCEPTION 'Append with wrong publication timestamp succeeded';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
        PERFORM nivedge_research.append_event('tenant-a', 'p1', first_digest, publication_time,
          'actor-a', 0, '[]', NULL, NULL, NULL, NULL);
        RAISE EXCEPTION 'Stale version append succeeded';
    EXCEPTION WHEN SQLSTATE 'P2001' THEN NULL;
    END;

    SELECT * INTO STRICT receipt FROM nivedge_research.append_event(
      'tenant-a', 'p1', first_digest, publication_time, 'actor-a', 1,
      NULL, 'event-1', 'source-1', artifact, '{"assumptionId":"a"}');
    ASSERT receipt.version = 2 AND receipt.revision = 1;
    ASSERT (SELECT count(*) FROM nivedge_research.event WHERE history_id = history_a) = 2;
    ASSERT (SELECT recorded_ns >= publication_time FROM nivedge_research.event WHERE history_id = history_a AND version = 2);
    ASSERT (SELECT version FROM nivedge_research.history WHERE id = history_b) = 0;
    BEGIN
        PERFORM nivedge_research.append_event('tenant-a', 'p1', first_digest, publication_time,
          'actor-a', 2, NULL, 'event-1', 'source-1', artifact, '{}');
        RAISE EXCEPTION 'Duplicate observation succeeded';
    EXCEPTION WHEN unique_violation THEN NULL;
    END;
    BEGIN
        PERFORM nivedge_research.append_event('tenant-a', 'p1', first_digest, publication_time,
          'actor-a', 2, NULL, 'rollback-event', 'source-1', artifact, '{}');
        RAISE EXCEPTION 'Roll back staged append' USING ERRCODE = 'P2002';
    EXCEPTION WHEN SQLSTATE 'P2002' THEN NULL;
    END;
    ASSERT (SELECT version FROM nivedge_research.history WHERE id = history_a) = 2;
    ASSERT (SELECT count(*) FROM nivedge_research.event WHERE history_id = history_a) = 2;

    UPDATE nivedge_research.source_grant SET active = false WHERE history_id = history_a;
    BEGIN
        PERFORM nivedge_research.append_event('tenant-a', 'p1', first_digest, publication_time,
          'actor-a', 2, NULL, 'event-2', 'source-1', artifact, '{}');
        RAISE EXCEPTION 'Append with revoked source succeeded';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    UPDATE nivedge_research.membership SET active = false WHERE history_id = history_a;
    BEGIN
        PERFORM nivedge_research.append_event('tenant-a', 'p1', first_digest, publication_time,
          'actor-a', 2, '[]', NULL, NULL, NULL, NULL);
        RAISE EXCEPTION 'Append with revoked member succeeded';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;

    FOREACH client_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
        ASSERT NOT has_schema_privilege(client_role, 'nivedge_research', 'USAGE');
        ASSERT NOT has_table_privilege(client_role, 'nivedge_research.event', 'SELECT,INSERT,UPDATE,DELETE');
        ASSERT NOT has_function_privilege(client_role,
            'nivedge_research.append_event(text,text,text,numeric,text,integer,jsonb,text,text,text,jsonb)', 'EXECUTE');
    END LOOP;
    ASSERT (SELECT count(*) FROM pg_class AS c JOIN pg_namespace AS n ON n.oid = c.relnamespace
        WHERE n.nspname = 'nivedge_research' AND c.relrowsecurity AND c.relforcerowsecurity) = 4;
    RAISE NOTICE 'Research SQL assertions passed';
END;
$test$;
