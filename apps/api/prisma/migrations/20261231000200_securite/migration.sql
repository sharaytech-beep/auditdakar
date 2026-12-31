-- Sécurité de la base : isolation des cabinets (RLS), piste d'audit en ajout seul, verrouillages.
-- L'API se connecte avec app_user (sans BYPASSRLS, non propriétaire) et positionne à chaque transaction :
--   app.cabinet_id, app.user_id, app.scope ('auth' pour la connexion, 'platform' pour l'administrateur), app.ip, app.agent.

CREATE FUNCTION app_cabinet_id() RETURNS uuid LANGUAGE sql STABLE AS
  $$ SELECT nullif(current_setting('app.cabinet_id', true), '')::uuid $$;
CREATE FUNCTION app_user_id() RETURNS uuid LANGUAGE sql STABLE AS
  $$ SELECT nullif(current_setting('app.user_id', true), '')::uuid $$;
CREATE FUNCTION app_scope() RETURNS text LANGUAGE sql STABLE AS
  $$ SELECT coalesce(current_setting('app.scope', true), '') $$;

GRANT USAGE ON SCHEMA public TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user;

-- 1. Isolation : toutes les tables qui portent cabinet_id, sauf les cas particuliers traités ensuite.
DO $$
DECLARE t text;
BEGIN
  FOR t IN
    SELECT c.table_name FROM information_schema.columns c
    JOIN information_schema.tables b USING (table_schema, table_name)
    WHERE c.table_schema = 'public' AND c.column_name = 'cabinet_id' AND b.table_type = 'BASE TABLE'
      AND c.table_name NOT IN ('audit_log', 'sessions')
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (cabinet_id = app_cabinet_id()) WITH CHECK (cabinet_id = app_cabinet_id())', t);
    -- cabinet_id est posé par la base : l'application ne peut pas l'oublier.
    EXECUTE format('ALTER TABLE %I ALTER COLUMN cabinet_id SET DEFAULT app_cabinet_id()', t);
  END LOOP;
END $$;

-- 2. Cabinets et comptes : le cabinet courant, la connexion ('auth') et la plateforme ('platform', sans aucun dossier).
ALTER TABLE cabinets ENABLE ROW LEVEL SECURITY;
ALTER TABLE cabinets FORCE ROW LEVEL SECURITY;
CREATE POLICY own_cabinet ON cabinets USING (id = app_cabinet_id()) WITH CHECK (id = app_cabinet_id());
CREATE POLICY cabinets_auth ON cabinets FOR SELECT USING (app_scope() = 'auth');
CREATE POLICY cabinets_platform ON cabinets USING (app_scope() = 'platform') WITH CHECK (app_scope() = 'platform');

CREATE POLICY members_auth ON cabinet_members USING (app_scope() = 'auth') WITH CHECK (app_scope() = 'auth');
CREATE POLICY members_platform ON cabinet_members FOR SELECT USING (app_scope() = 'platform');
CREATE POLICY invitations_auth ON invitations USING (app_scope() = 'auth') WITH CHECK (app_scope() = 'auth');
CREATE POLICY invitations_platform ON invitations USING (app_scope() = 'platform') WITH CHECK (app_scope() = 'platform');

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE users FORCE ROW LEVEL SECURITY;
CREATE POLICY users_auth ON users USING (app_scope() = 'auth') WITH CHECK (app_scope() = 'auth');
CREATE POLICY users_colleagues ON users FOR SELECT USING (
  EXISTS (SELECT 1 FROM cabinet_members m WHERE m.user_id = users.id AND m.cabinet_id = app_cabinet_id()));

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['sessions', 'login_codes', 'backup_codes', 'known_devices'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY auth_only ON %I USING (app_scope() = ''auth'') WITH CHECK (app_scope() = ''auth'')', t);
  END LOOP;
END $$;

-- 3. Référentiel global : lecture seule pour l'application.
REVOKE INSERT, UPDATE, DELETE ON chart_accounts, audit_cycles, cycle_account_rules, workpaper_templates FROM app_user;

-- 4. Piste d'audit (ISA 230) : ajout seul, empreintes chaînées par cabinet.
CREATE TABLE audit_chain_heads (chain_key text PRIMARY KEY, last_seq bigint NOT NULL, last_hash text NOT NULL);
REVOKE ALL ON audit_chain_heads FROM app_user;
REVOKE ALL ON audit_log FROM app_user;
GRANT SELECT ON audit_log TO app_user;
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log FORCE ROW LEVEL SECURITY;
CREATE POLICY audit_read ON audit_log FOR SELECT USING (cabinet_id = app_cabinet_id() OR (cabinet_id IS NULL AND app_scope() = 'platform'));
CREATE POLICY audit_append ON audit_log FOR INSERT WITH CHECK (cabinet_id IS NOT DISTINCT FROM app_cabinet_id());
CREATE UNIQUE INDEX audit_log_chain ON audit_log (cabinet_id, seq) NULLS NOT DISTINCT;

CREATE FUNCTION audit_hash(prev text, seq bigint, at timestamptz, cabinet uuid, mission uuid, usr uuid, action text,
  object_type text, object_id text, before jsonb, after jsonb, ip text, agent text) RETURNS text LANGUAGE sql STABLE
  SET timezone = 'UTC' AS $$
  SELECT encode(sha256(convert_to(jsonb_build_array(prev, seq, to_char(at, 'YYYY-MM-DD"T"HH24:MI:SS.US'), cabinet, mission, usr,
    action, object_type, object_id, before, after, ip, agent)::text, 'UTF8')), 'hex') $$;

CREATE FUNCTION audit_append(p_action text, p_type text, p_id text, p_mission uuid, p_before jsonb, p_after jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_cabinet uuid := app_cabinet_id();
  v_key text := coalesce(v_cabinet::text, 'platform');
  v_at timestamptz;
  v_ip text := nullif(current_setting('app.ip', true), '');
  v_agent text := left(nullif(current_setting('app.agent', true), ''), 300);
  h audit_chain_heads%ROWTYPE;
  v_hash text;
BEGIN
  INSERT INTO audit_chain_heads VALUES (v_key, 0, repeat('0', 64)) ON CONFLICT DO NOTHING;
  SELECT * INTO h FROM audit_chain_heads WHERE chain_key = v_key FOR UPDATE;
  v_at := clock_timestamp();
  v_hash := audit_hash(h.last_hash, h.last_seq + 1, v_at, v_cabinet, p_mission, app_user_id(), p_action, p_type, p_id,
    p_before, p_after, v_ip, v_agent);
  INSERT INTO audit_log (seq, at, cabinet_id, mission_id, user_id, action, object_type, object_id, before, after, ip, user_agent, prev_hash, hash)
  VALUES (h.last_seq + 1, v_at, v_cabinet, p_mission, app_user_id(), p_action, p_type, p_id, p_before, p_after, v_ip, v_agent, h.last_hash, v_hash);
  UPDATE audit_chain_heads SET last_seq = h.last_seq + 1, last_hash = v_hash WHERE chain_key = v_key;
END $$;
REVOKE ALL ON FUNCTION audit_append(text, text, text, uuid, jsonb, jsonb) FROM PUBLIC;

-- Événements applicatifs (connexion, téléchargement, export…) : seule porte d'entrée de l'application.
CREATE FUNCTION audit_event(p_action text, p_type text, p_id text, p_mission uuid, p_details jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF p_action !~ '^[a-z0-9_]+(\.[a-z0-9_]+)+$' THEN RAISE EXCEPTION 'Action invalide : %', p_action; END IF;
  PERFORM audit_append(p_action, p_type, p_id, p_mission, NULL, p_details);
END $$;
REVOKE ALL ON FUNCTION audit_event(text, text, text, uuid, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION audit_event(text, text, text, uuid, jsonb) TO app_user;

CREATE FUNCTION audit_row() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  o jsonb := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END;
  n jsonb := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END;
  r jsonb := coalesce(n, o);
  k text;
  v_mission uuid;
BEGIN
  IF o IS NOT NULL AND n IS NOT NULL THEN
    FOR k IN SELECT jsonb_object_keys(r) LOOP
      IF o -> k IS NOT DISTINCT FROM n -> k THEN o := o - k; n := n - k; END IF;
    END LOOP;
    IF n = '{}'::jsonb THEN RETURN NULL; END IF;
  END IF;
  v_mission := CASE WHEN TG_TABLE_NAME = 'missions' THEN (r ->> 'id')::uuid ELSE (r ->> 'mission_id')::uuid END;
  IF v_mission IS NULL AND r ? 'worksheet_id' THEN
    SELECT mission_id INTO v_mission FROM worksheets WHERE id = (r ->> 'worksheet_id')::uuid;
  ELSIF v_mission IS NULL AND r ? 'note_id' THEN
    SELECT mission_id INTO v_mission FROM review_notes WHERE id = (r ->> 'note_id')::uuid;
  END IF;
  PERFORM audit_append(TG_TABLE_NAME || '.' || lower(TG_OP), TG_TABLE_NAME, r ->> 'id', v_mission, o, n);
  RETURN NULL;
END $$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['cabinets', 'cabinet_members', 'cabinet_cycle_rules', 'cabinet_templates', 'entities', 'mandates',
    'missions', 'mission_members', 'permanent_items', 'worksheets', 'procedures', 'question_answers', 'cross_refs', 'anomalies',
    'balances', 'lead_comments', 'documents', 'review_notes', 'note_replies', 'visas'] LOOP
    EXECUTE format('CREATE TRIGGER zz_audit AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION audit_row()', t);
  END LOOP;
END $$;
-- Lignes de balance : seules les corrections de rattachement sont suivies (l'import est tracé par la table balances).
CREATE TRIGGER zz_audit AFTER UPDATE ON balance_lines FOR EACH ROW EXECUTE FUNCTION audit_row();

CREATE FUNCTION forbid_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'La piste d''audit est en ajout seul' USING ERRCODE = 'insufficient_privilege'; END $$;
CREATE TRIGGER audit_append_only BEFORE UPDATE OR DELETE ON audit_log FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER audit_no_truncate BEFORE TRUNCATE ON audit_log FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

-- Vérification : recalcule la chaîne du cabinet courant ; renvoie la première rupture, ou aucune ligne si elle est intacte.
CREATE FUNCTION audit_verify() RETURNS TABLE (broken_seq bigint, reason text) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, pg_temp AS $$
DECLARE
  r audit_log%ROWTYPE;
  prev text := repeat('0', 64);
  expected bigint := 1;
  h audit_chain_heads%ROWTYPE;
BEGIN
  FOR r IN SELECT * FROM audit_log WHERE cabinet_id IS NOT DISTINCT FROM app_cabinet_id() ORDER BY seq LOOP
    IF r.seq <> expected THEN RETURN QUERY SELECT expected, 'Ligne manquante'; RETURN; END IF;
    IF r.prev_hash <> prev OR r.hash <> audit_hash(prev, r.seq, r.at, r.cabinet_id, r.mission_id, r.user_id, r.action,
      r.object_type, r.object_id, r.before, r.after, r.ip, r.user_agent) THEN
      RETURN QUERY SELECT r.seq, 'Contenu modifié'; RETURN;
    END IF;
    prev := r.hash; expected := expected + 1;
  END LOOP;
  SELECT * INTO h FROM audit_chain_heads WHERE chain_key = coalesce(app_cabinet_id()::text, 'platform');
  IF FOUND AND (h.last_seq <> expected - 1 OR h.last_hash <> prev) THEN
    RETURN QUERY SELECT expected, 'Fin du journal supprimée';
  END IF;
END $$;
REVOKE ALL ON FUNCTION audit_verify() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION audit_verify() TO app_user;

-- La purge n'est admise que pour une mission clôturée dont la conservation est échue : app.purge seul ne suffit pas.
CREATE FUNCTION purging(p_mission uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT coalesce(current_setting('app.purge', true), '') = 'on'
    AND EXISTS (SELECT 1 FROM missions WHERE id = p_mission AND status = 'CLOTUREE' AND purge_after < now()) $$;

-- 5. Mission clôturée : lecture seule. Seule la purge planifiée (app.purge) peut encore agir.
CREATE FUNCTION guard_closed_mission() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  r jsonb := CASE WHEN TG_OP = 'DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
  v_mission uuid := (r ->> 'mission_id')::uuid;
BEGIN
  IF v_mission IS NULL AND r ? 'worksheet_id' THEN
    SELECT mission_id INTO v_mission FROM worksheets WHERE id = (r ->> 'worksheet_id')::uuid;
  ELSIF v_mission IS NULL AND r ? 'balance_id' THEN
    SELECT mission_id INTO v_mission FROM balances WHERE id = (r ->> 'balance_id')::uuid;
  ELSIF v_mission IS NULL AND r ? 'note_id' THEN
    SELECT mission_id INTO v_mission FROM review_notes WHERE id = (r ->> 'note_id')::uuid;
  END IF;
  IF EXISTS (SELECT 1 FROM missions WHERE id = v_mission AND status <> 'EN_COURS') AND NOT purging(v_mission) THEN
    RAISE EXCEPTION 'MISSION_CLOTUREE' USING ERRCODE = 'check_violation';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;

-- 6. Feuille verrouillée par le dernier visa : aucune modification du contenu, seule la réouverture est possible.
CREATE FUNCTION guard_locked_worksheet() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.locked AND NOT purging(OLD.mission_id) THEN
    IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'FEUILLE_VERROUILLEE' USING ERRCODE = 'check_violation'; END IF;
    IF NEW.locked OR (to_jsonb(NEW) - 'locked') IS DISTINCT FROM (to_jsonb(OLD) - 'locked') THEN
      RAISE EXCEPTION 'FEUILLE_VERROUILLEE' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE TRIGGER aa_locked BEFORE UPDATE OR DELETE ON worksheets FOR EACH ROW EXECUTE FUNCTION guard_locked_worksheet();

CREATE FUNCTION guard_locked_child() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE r jsonb := CASE WHEN TG_OP = 'DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
BEGIN
  IF EXISTS (SELECT 1 FROM worksheets w WHERE w.id = (r ->> 'worksheet_id')::uuid AND w.locked AND NOT purging(w.mission_id)) THEN
    RAISE EXCEPTION 'FEUILLE_VERROUILLEE' USING ERRCODE = 'check_violation';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['worksheets', 'procedures', 'question_answers', 'cross_refs', 'anomalies', 'balances', 'balance_lines',
    'lead_comments', 'documents', 'review_notes', 'note_replies', 'visas', 'mission_members'] LOOP
    EXECUTE format('CREATE TRIGGER ab_closed BEFORE INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION guard_closed_mission()', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['procedures', 'question_answers', 'cross_refs', 'anomalies', 'documents'] LOOP
    EXECUTE format('CREATE TRIGGER aa_locked BEFORE INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION guard_locked_child()', t);
  END LOOP;
END $$;

-- 7. Contraintes métier et droits de suppression réduits au nécessaire.
ALTER TABLE balances ADD CONSTRAINT balances_balanced CHECK (total_debit = total_credit);
ALTER TABLE missions ADD CONSTRAINT missions_status CHECK (status IN ('EN_COURS', 'CLOTUREE', 'PURGEE'));
CREATE UNIQUE INDEX visas_active ON visas (worksheet_id, level) WHERE revoked_at IS NULL;
CREATE UNIQUE INDEX balances_current ON balances (mission_id, period) WHERE is_current;
REVOKE DELETE ON cabinets, users, cabinet_members, visas FROM app_user;

-- 8. Purge après la durée de conservation : seule voie de suppression des visas, pour une mission clôturée et échue.
CREATE FUNCTION purge_visas(p_mission uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM missions WHERE id = p_mission AND cabinet_id = app_cabinet_id() AND status = 'CLOTUREE' AND purge_after < now()) THEN
    RAISE EXCEPTION 'Purge interdite : durée de conservation non écoulée';
  END IF;
  DELETE FROM visas WHERE mission_id = p_mission;
END $$;
REVOKE ALL ON FUNCTION purge_visas(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION purge_visas(uuid) TO app_user;
