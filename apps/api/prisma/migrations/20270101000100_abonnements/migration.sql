-- Inscription analysée avant activation, abonnement et paiements (D36). Les cabinets existants restent actifs, sans formule.
ALTER TABLE cabinet_members ADD COLUMN admin boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT members_admin CHECK (NOT admin OR role = 'ASSOCIE');

CREATE TABLE plans (
  id text PRIMARY KEY,
  position integer NOT NULL,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  monthly_price bigint CHECK (monthly_price >= 0),
  yearly_price bigint CHECK (yearly_price >= 0),
  max_users integer CHECK (max_users > 0),
  max_missions integer CHECK (max_missions > 0),
  on_premise boolean NOT NULL DEFAULT false,
  published boolean NOT NULL DEFAULT true
);
-- Prix vides : « sur demande » tant que la plateforme ne les a pas fixés.
INSERT INTO plans (id, position, name, description, max_users, max_missions, on_premise) VALUES
  ('ESSENTIEL', 1, 'Essentiel', 'Pour un cabinet qui démarre ou qui suit peu de mandats.', 3, 10, false),
  ('CABINET', 2, 'Cabinet', 'Pour une équipe qui mène plusieurs missions en même temps.', 10, 50, false),
  ('GRAND_CABINET', 3, 'Grand cabinet', 'Pour plusieurs équipes, ou une installation dans vos locaux.', NULL, NULL, true);

CREATE TABLE platform_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  payment_instructions text NOT NULL DEFAULT ''
);
INSERT INTO platform_settings DEFAULT VALUES;

ALTER TABLE cabinets
  ADD COLUMN status text NOT NULL DEFAULT 'ACTIF'
    CONSTRAINT cabinets_status CHECK (status IN ('DOSSIER', 'EN_ANALYSE', 'COMPLEMENT', 'ACTIF', 'REFUSE')),
  ADD COLUMN tax_id text,
  ADD COLUMN trade_register text,
  ADD COLUMN phone text,
  ADD COLUMN signatory_name text,
  ADD COLUMN submitted_at timestamptz(3),
  ADD COLUMN decided_at timestamptz(3),
  ADD COLUMN review_message text,
  ADD COLUMN plan_id text REFERENCES plans (id) ON UPDATE CASCADE ON DELETE SET NULL,
  ADD COLUMN trial_ends_at timestamptz(3),
  ADD COLUMN paid_until timestamptz(3),
  ADD COLUMN last_reminder text;

CREATE TABLE cabinet_documents (
  id uuid PRIMARY KEY,
  cabinet_id uuid NOT NULL DEFAULT app_cabinet_id() REFERENCES cabinets (id) ON UPDATE CASCADE ON DELETE RESTRICT,
  kind text NOT NULL CHECK (kind IN ('ORDRE', 'RCCM')),
  name text NOT NULL,
  mime_type text NOT NULL,
  size integer NOT NULL,
  object_key text NOT NULL,
  uploaded_by uuid NOT NULL,
  created_at timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX cabinet_documents_cabinet_id_kind_key ON cabinet_documents (cabinet_id, kind);

CREATE TABLE payments (
  id uuid PRIMARY KEY,
  cabinet_id uuid NOT NULL DEFAULT app_cabinet_id() REFERENCES cabinets (id) ON UPDATE CASCADE ON DELETE RESTRICT,
  plan_id text NOT NULL REFERENCES plans (id) ON UPDATE CASCADE ON DELETE RESTRICT,
  months integer NOT NULL CHECK (months IN (1, 12)),
  amount bigint NOT NULL CHECK (amount >= 0),
  method text NOT NULL CHECK (method IN ('VIREMENT', 'WAVE', 'ORANGE_MONEY')),
  reference text NOT NULL,
  status text NOT NULL DEFAULT 'DECLARE' CHECK (status IN ('DECLARE', 'CONFIRME', 'REJETE')),
  reason text,
  declared_by uuid NOT NULL,
  created_at timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_at timestamptz(3),
  paid_until timestamptz(3)
);
CREATE INDEX payments_cabinet_id_idx ON payments (cabinet_id);
-- Un seul paiement en attente de confirmation par cabinet, même en cas de double envoi.
CREATE UNIQUE INDEX payments_pending ON payments (cabinet_id) WHERE status = 'DECLARE';

-- Droits : les formules et les réglages sont lus par tous, écrits par la plateforme ; rien ne s'efface, sauf une pièce remplacée.
REVOKE ALL ON plans, platform_settings, cabinet_documents, payments FROM app_user;
GRANT SELECT, UPDATE ON plans, platform_settings TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON cabinet_documents TO app_user;
GRANT SELECT, INSERT, UPDATE ON payments TO app_user;

ALTER TABLE plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE plans FORCE ROW LEVEL SECURITY;
CREATE POLICY plans_read ON plans FOR SELECT USING (true);
CREATE POLICY plans_platform ON plans FOR UPDATE USING (app_scope() = 'platform') WITH CHECK (app_scope() = 'platform');
ALTER TABLE platform_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_settings FORCE ROW LEVEL SECURITY;
CREATE POLICY settings_read ON platform_settings FOR SELECT USING (app_cabinet_id() IS NOT NULL OR app_scope() = 'platform');
CREATE POLICY settings_platform ON platform_settings FOR UPDATE USING (app_scope() = 'platform') WITH CHECK (app_scope() = 'platform');

ALTER TABLE cabinet_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE cabinet_documents FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON cabinet_documents USING (cabinet_id = app_cabinet_id()) WITH CHECK (cabinet_id = app_cabinet_id());
CREATE POLICY documents_platform ON cabinet_documents FOR SELECT USING (app_scope() = 'platform');
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_read ON payments FOR SELECT USING (cabinet_id = app_cabinet_id());
-- Le cabinet déclare un paiement ; seule la plateforme le confirme.
CREATE POLICY tenant_declare ON payments FOR INSERT
  WITH CHECK (cabinet_id = app_cabinet_id() AND status = 'DECLARE' AND paid_until IS NULL AND decided_at IS NULL);
CREATE POLICY payments_platform ON payments USING (app_scope() = 'platform') WITH CHECK (app_scope() = 'platform');

-- Un cabinet ne peut ni s'activer lui-même, ni prolonger son abonnement, même si l'application se trompait.
CREATE FUNCTION guard_cabinet() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF app_scope() = 'platform' THEN RETURN NEW; END IF;
  IF (NEW.trial_ends_at, NEW.paid_until, NEW.decided_at, NEW.review_message)
      IS DISTINCT FROM (OLD.trial_ends_at, OLD.paid_until, OLD.decided_at, OLD.review_message)
    OR (NEW.plan_id IS DISTINCT FROM OLD.plan_id AND OLD.status NOT IN ('DOSSIER', 'COMPLEMENT'))
    OR (NEW.status <> OLD.status AND NOT (OLD.status IN ('DOSSIER', 'COMPLEMENT') AND NEW.status = 'EN_ANALYSE')) THEN
    RAISE EXCEPTION 'Réservé à la plateforme' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER aa_guard BEFORE UPDATE ON cabinets FOR EACH ROW EXECUTE FUNCTION guard_cabinet();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['plans', 'platform_settings', 'cabinet_documents', 'payments'] LOOP
    EXECUTE format('CREATE TRIGGER zz_audit AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION audit_row()', t);
  END LOOP;
END $$;
