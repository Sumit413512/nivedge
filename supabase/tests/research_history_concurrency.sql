-- Dedicated, disposable research rehearsal database only.
DO $guard$
BEGIN
    IF current_database() <> 'nivedge_research_rehearsal' THEN
        RAISE EXCEPTION 'Wrong research rehearsal database';
    END IF;
END;
$guard$;

CREATE EXTENSION dblink;

WITH seeded AS (
    INSERT INTO nivedge_research.history
      (tenant_id, publication_id, content_sha256, published_ns, last_recorded_ns)
      VALUES ('tenant-a', 'p1', repeat('a', 64), 1234567890000000001, 1234567890000000001)
      RETURNING id
), member AS (
    INSERT INTO nivedge_research.membership
      SELECT id, 'actor-a', true FROM seeded
)
INSERT INTO nivedge_research.source_grant SELECT id, 'source-1', true FROM seeded;

CREATE FUNCTION pg_temp.expect_blocked(waiting_pid integer, holding_pid integer) RETURNS void
LANGUAGE plpgsql AS $wait$
DECLARE
    deadline timestamptz := clock_timestamp() + INTERVAL '5 seconds';
BEGIN
    LOOP
        IF holding_pid = ANY(pg_blocking_pids(waiting_pid)) THEN
            RETURN;
        END IF;
        IF clock_timestamp() >= deadline THEN
            RAISE EXCEPTION 'Expected concurrent transaction to wait for the other connection';
        END IF;
        PERFORM pg_sleep(0.02);
    END LOOP;
END;
$wait$;

DO $race$
DECLARE
    connection text := format('host=127.0.0.1 port=%s dbname=%s user=%s connect_timeout=5 options=-cstatement_timeout=10000',
        current_setting('port'), current_database(), current_user);
    holder_pid integer;
    contender_pid integer;
    add_revision text := format(
        'SELECT * FROM nivedge_research.append_event(%L,%L,%L,1234567890000000001,%L,0,%L,NULL,NULL,NULL,NULL)',
        'tenant-a', 'p1', repeat('a', 64), 'actor-a', '[{"id":"a","maxEvidenceAgeMs":86400000}]');
    add_observation text := format(
        'SELECT * FROM nivedge_research.append_event(%L,%L,%L,1234567890000000001,%L,1,NULL,%L,%L,%L,%L)',
        'tenant-a', 'p1', repeat('a', 64), 'actor-a', 'event-a', 'source-1', repeat('c', 64),
        '{"assumptionId":"a"}');
BEGIN
    PERFORM dblink_connect('holder', connection);
    PERFORM dblink_connect('contender', connection);
    SELECT pid INTO STRICT holder_pid FROM dblink('holder', 'SELECT pg_backend_pid()') AS p(pid integer);
    SELECT pid INTO STRICT contender_pid FROM dblink('contender', 'SELECT pg_backend_pid()') AS p(pid integer);

    PERFORM dblink_exec('holder', 'BEGIN');
    PERFORM version FROM dblink('holder', add_revision) AS r(version integer, revision integer);
    IF dblink_send_query('contender', add_revision) <> 1 THEN
        RAISE EXCEPTION 'Could not start concurrent append';
    END IF;
    PERFORM pg_temp.expect_blocked(contender_pid, holder_pid);
    PERFORM dblink_exec('holder', 'COMMIT');
    PERFORM version FROM dblink_get_result('contender', false) AS r(version integer, revision integer);
    IF dblink_error_message('contender') NOT LIKE '%Research history version conflict%' THEN
        RAISE EXCEPTION 'Concurrent append did not fail with a version conflict';
    END IF;
    PERFORM dblink_disconnect('contender');
    PERFORM dblink_connect('contender', connection);
    SELECT pid INTO STRICT contender_pid FROM dblink('contender', 'SELECT pg_backend_pid()') AS p(pid integer);

    PERFORM dblink_exec('holder', 'BEGIN');
    PERFORM dblink_exec('holder', 'UPDATE nivedge_research.source_grant SET active = false');
    IF dblink_send_query('contender', add_observation) <> 1 THEN
        RAISE EXCEPTION 'Could not start append during source revocation';
    END IF;
    PERFORM pg_temp.expect_blocked(contender_pid, holder_pid);
    PERFORM dblink_exec('holder', 'COMMIT');
    PERFORM version FROM dblink_get_result('contender', false) AS r(version integer, revision integer);
    IF dblink_error_message('contender') NOT LIKE '%Research source denied%' THEN
        RAISE EXCEPTION 'Concurrent append did not observe committed source revocation';
    END IF;
    PERFORM dblink_disconnect('contender');
    PERFORM dblink_disconnect('holder');
END;
$race$;

DO $verify$
BEGIN
    IF (SELECT count(*) FROM nivedge_research.event) <> 1
        OR (SELECT version FROM nivedge_research.history) IS DISTINCT FROM 1
        OR (SELECT active FROM nivedge_research.source_grant) IS DISTINCT FROM false THEN
        RAISE EXCEPTION 'Unexpected persisted research state after concurrency tests';
    END IF;
    RAISE NOTICE 'Independent connections verified append conflict and revocation ordering';
END;
$verify$;
