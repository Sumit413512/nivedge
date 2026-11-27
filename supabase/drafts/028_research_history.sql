-- DRAFT SQL — NOT AN EXECUTABLE MIGRATION
-- Run only in an isolated review transaction. No runtime role is provisioned.
BEGIN;

CREATE SCHEMA nivedge_research;

CREATE TABLE nivedge_research.history (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tenant_id text NOT NULL CHECK (tenant_id ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$'),
    publication_id text NOT NULL CHECK (publication_id ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$'),
    content_sha256 text NOT NULL CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
    published_ns numeric(22,0) NOT NULL,
    last_recorded_ns numeric(22,0) NOT NULL CHECK (last_recorded_ns >= published_ns),
    revision integer NOT NULL DEFAULT 0 CHECK (revision BETWEEN 0 AND 64),
    observations integer NOT NULL DEFAULT 0 CHECK (observations BETWEEN 0 AND 256),
    version integer GENERATED ALWAYS AS (revision + observations) STORED,
    UNIQUE (tenant_id, publication_id, content_sha256)
);

CREATE TABLE nivedge_research.membership (
    history_id bigint NOT NULL REFERENCES nivedge_research.history(id),
    actor_id text NOT NULL CHECK (length(actor_id) BETWEEN 1 AND 128),
    active boolean NOT NULL DEFAULT false,
    PRIMARY KEY (history_id, actor_id)
);

CREATE TABLE nivedge_research.source_grant (
    history_id bigint NOT NULL REFERENCES nivedge_research.history(id),
    source_id text NOT NULL CHECK (source_id ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$'),
    active boolean NOT NULL DEFAULT false,
    PRIMARY KEY (history_id, source_id)
);

CREATE TABLE nivedge_research.event (
    history_id bigint NOT NULL REFERENCES nivedge_research.history(id),
    version integer NOT NULL CHECK (version BETWEEN 1 AND 320),
    revision integer NOT NULL CHECK (revision BETWEEN 1 AND 64),
    recorded_ns numeric(22,0) NOT NULL,
    assumptions jsonb,
    observation_id text CHECK (observation_id ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$'),
    source_id text,
    artifact_sha256 text CHECK (artifact_sha256 ~ '^[0-9a-f]{64}$'),
    observation jsonb,
    PRIMARY KEY (history_id, version),
    UNIQUE (history_id, observation_id),
    FOREIGN KEY (history_id, source_id) REFERENCES nivedge_research.source_grant(history_id, source_id),
    CHECK (
        (assumptions IS NOT NULL AND observation_id IS NULL AND source_id IS NULL
            AND artifact_sha256 IS NULL AND observation IS NULL)
        OR
        (assumptions IS NULL AND observation_id IS NOT NULL AND source_id IS NOT NULL
            AND artifact_sha256 IS NOT NULL AND observation IS NOT NULL)
    ),
    CHECK (CASE WHEN jsonb_typeof(assumptions) = 'array'
        THEN jsonb_array_length(assumptions) <= 32 AND octet_length(assumptions::text) <= 8192
        ELSE assumptions IS NULL END),
    CHECK (observation IS NULL OR
        (jsonb_typeof(observation) = 'object' AND octet_length(observation::text) <= 2048))
);

-- The caller is a future trusted adapter. The SQL checks storage invariants and
-- current grants. Domain validation of the append payload is required upstream.
CREATE FUNCTION nivedge_research.append_event(
    p_tenant_id text, p_publication_id text, p_content_sha256 text, p_published_ns numeric,
    p_actor_id text, p_expected_version integer, p_assumptions jsonb,
    p_observation_id text, p_source_id text, p_artifact_sha256 text, p_observation jsonb
) RETURNS TABLE (version integer, revision integer)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog
AS $append$
DECLARE
    current_history nivedge_research.history%ROWTYPE;
    stamp numeric(22,0);
    adding_revision boolean := p_assumptions IS NOT NULL;
    next_revision integer;
BEGIN
    SELECT h.* INTO current_history FROM nivedge_research.history AS h
      WHERE h.tenant_id = p_tenant_id AND h.publication_id = p_publication_id
        AND h.content_sha256 = p_content_sha256 AND h.published_ns = p_published_ns
      FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Research scope denied' USING ERRCODE = '42501';
    END IF;

    PERFORM 1 FROM nivedge_research.membership AS m
      WHERE m.history_id = current_history.id AND m.actor_id = p_actor_id AND m.active
      FOR SHARE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Research scope denied' USING ERRCODE = '42501';
    END IF;
    IF current_history.version IS DISTINCT FROM p_expected_version THEN
        RAISE EXCEPTION 'Research history version conflict' USING ERRCODE = 'P2001';
    END IF;

    IF NOT adding_revision THEN
        PERFORM 1 FROM nivedge_research.source_grant AS g
          WHERE g.history_id = current_history.id AND g.source_id = p_source_id AND g.active
          FOR SHARE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Research source denied' USING ERRCODE = '42501';
        END IF;
    END IF;

    stamp := extract(epoch FROM clock_timestamp()) * 1000000000;
    IF stamp < current_history.last_recorded_ns OR
        (adding_revision AND stamp = current_history.last_recorded_ns) THEN
        RAISE EXCEPTION 'Research recorded clock did not advance' USING ERRCODE = '22000';
    END IF;
    next_revision := current_history.revision + adding_revision::integer;

    INSERT INTO nivedge_research.event
        (history_id, version, revision, recorded_ns, assumptions, observation_id,
         source_id, artifact_sha256, observation)
      VALUES (current_history.id, current_history.version + 1, next_revision, stamp,
        p_assumptions, p_observation_id, p_source_id, p_artifact_sha256, p_observation);

    UPDATE nivedge_research.history AS h
      SET revision = next_revision,
          observations = h.observations + (NOT adding_revision)::integer,
          last_recorded_ns = stamp
      WHERE h.id = current_history.id;
    RETURN QUERY SELECT current_history.version + 1, next_revision;
END;
$append$;

ALTER TABLE nivedge_research.history ENABLE ROW LEVEL SECURITY;
ALTER TABLE nivedge_research.history FORCE ROW LEVEL SECURITY;
ALTER TABLE nivedge_research.membership ENABLE ROW LEVEL SECURITY;
ALTER TABLE nivedge_research.membership FORCE ROW LEVEL SECURITY;
ALTER TABLE nivedge_research.source_grant ENABLE ROW LEVEL SECURITY;
ALTER TABLE nivedge_research.source_grant FORCE ROW LEVEL SECURITY;
ALTER TABLE nivedge_research.event ENABLE ROW LEVEL SECURITY;
ALTER TABLE nivedge_research.event FORCE ROW LEVEL SECURITY;

REVOKE ALL ON SCHEMA nivedge_research FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL TABLES IN SCHEMA nivedge_research FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA nivedge_research FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA nivedge_research FROM PUBLIC, anon, authenticated, service_role;

ROLLBACK;
