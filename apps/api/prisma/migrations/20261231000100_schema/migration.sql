-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "cabinets" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "order_number" TEXT,
    "country" TEXT NOT NULL DEFAULT 'SN',
    "address" TEXT,
    "retention_years" INTEGER NOT NULL DEFAULT 10,
    "suspended" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cabinets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "is_platform_admin" BOOLEAN NOT NULL DEFAULT false,
    "must_change_password" BOOLEAN NOT NULL DEFAULT false,
    "totp_secret" TEXT,
    "totp_enabled" BOOLEAN NOT NULL DEFAULT false,
    "totp_last_step" INTEGER NOT NULL DEFAULT 0,
    "email_code_enabled" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "failed_attempts" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cabinet_members" (
    "id" UUID NOT NULL,
    "cabinet_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cabinet_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invitations" (
    "id" UUID NOT NULL,
    "cabinet_id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "accepted_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "cabinet_id" UUID,
    "step" TEXT NOT NULL,
    "ip" TEXT,
    "user_agent" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "login_codes" (
    "user_id" UUID NOT NULL,
    "code_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "sent_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "login_codes_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "backup_codes" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "code_hash" TEXT NOT NULL,
    "used_at" TIMESTAMPTZ(3),

    CONSTRAINT "backup_codes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "known_devices" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "known_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chart_accounts" (
    "number" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "account_class" INTEGER NOT NULL,
    "normal_side" TEXT NOT NULL,

    CONSTRAINT "chart_accounts_pkey" PRIMARY KEY ("number")
);

-- CreateTable
CREATE TABLE "audit_cycles" (
    "code" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "audit_cycles_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "cycle_account_rules" (
    "prefix" TEXT NOT NULL,
    "cycle_code" TEXT NOT NULL,

    CONSTRAINT "cycle_account_rules_pkey" PRIMARY KEY ("prefix")
);

-- CreateTable
CREATE TABLE "workpaper_templates" (
    "id" UUID NOT NULL,
    "cycle_code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "objectives" TEXT NOT NULL,
    "procedures" JSONB NOT NULL,
    "questions" JSONB NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "workpaper_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cabinet_cycle_rules" (
    "id" UUID NOT NULL,
    "cabinet_id" UUID NOT NULL,
    "prefix" TEXT NOT NULL,
    "cycle_code" TEXT NOT NULL,

    CONSTRAINT "cabinet_cycle_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cabinet_templates" (
    "id" UUID NOT NULL,
    "cabinet_id" UUID NOT NULL,
    "cycle_code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "objectives" TEXT NOT NULL,
    "procedures" JSONB NOT NULL,
    "questions" JSONB NOT NULL,

    CONSTRAINT "cabinet_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "entities" (
    "id" UUID NOT NULL,
    "cabinet_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "legal_form" TEXT,
    "rccm" TEXT,
    "tax_id" TEXT,
    "sector" TEXT,
    "address" TEXT,
    "managers" TEXT,
    "contact_name" TEXT,
    "contact_email" TEXT,
    "group_name" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "entities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mandates" (
    "id" UUID NOT NULL,
    "cabinet_id" UUID NOT NULL,
    "entity_id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "appointed_on" DATE NOT NULL,
    "appointed_by" TEXT,
    "first_year" INTEGER NOT NULL,
    "last_year" INTEGER NOT NULL,
    "co_auditor" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mandates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "missions" (
    "id" UUID NOT NULL,
    "cabinet_id" UUID NOT NULL,
    "entity_id" UUID NOT NULL,
    "mandate_id" UUID NOT NULL,
    "fiscal_year" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'EN_COURS',
    "starts_on" DATE NOT NULL,
    "ends_on" DATE NOT NULL,
    "planning_on" DATE,
    "interim_on" DATE,
    "final_on" DATE,
    "report_on" DATE,
    "materiality" BIGINT NOT NULL,
    "planning_materiality" BIGINT NOT NULL,
    "trivial_threshold" BIGINT NOT NULL,
    "variation_percent" INTEGER NOT NULL DEFAULT 10,
    "visa_levels" INTEGER NOT NULL DEFAULT 3,
    "eqcr_required" BOOLEAN NOT NULL DEFAULT false,
    "previous_mission_id" UUID,
    "closed_at" TIMESTAMPTZ(3),
    "closed_by" UUID,
    "purge_after" DATE,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "missions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mission_members" (
    "id" UUID NOT NULL,
    "cabinet_id" UUID NOT NULL,
    "mission_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" TEXT NOT NULL,

    CONSTRAINT "mission_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permanent_items" (
    "id" UUID NOT NULL,
    "cabinet_id" UUID NOT NULL,
    "entity_id" UUID NOT NULL,
    "lineage_id" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "is_current" BOOLEAN NOT NULL DEFAULT true,
    "section" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "document_date" DATE,
    "valid_from" DATE,
    "valid_until" DATE,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "permanent_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "worksheets" (
    "id" UUID NOT NULL,
    "cabinet_id" UUID NOT NULL,
    "mission_id" UUID NOT NULL,
    "cycle_code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "objectives" TEXT NOT NULL DEFAULT '',
    "findings" JSONB NOT NULL,
    "conclusion" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "locked" BOOLEAN NOT NULL DEFAULT false,
    "updated_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "worksheets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "procedures" (
    "id" UUID NOT NULL,
    "cabinet_id" UUID NOT NULL,
    "worksheet_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'A_FAIRE',
    "comment" TEXT NOT NULL DEFAULT '',
    "reference" TEXT NOT NULL DEFAULT '',
    "updated_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "procedures_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "question_answers" (
    "id" UUID NOT NULL,
    "cabinet_id" UUID NOT NULL,
    "worksheet_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "answer" TEXT,
    "comment" TEXT NOT NULL DEFAULT '',
    "updated_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "question_answers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cross_refs" (
    "id" UUID NOT NULL,
    "cabinet_id" UUID NOT NULL,
    "worksheet_id" UUID NOT NULL,
    "target_worksheet_id" UUID,
    "target_account" TEXT,
    "label" TEXT,

    CONSTRAINT "cross_refs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "anomalies" (
    "id" UUID NOT NULL,
    "cabinet_id" UUID NOT NULL,
    "mission_id" UUID NOT NULL,
    "worksheet_id" UUID NOT NULL,
    "description" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "effect" TEXT NOT NULL,
    "corrected" BOOLEAN NOT NULL DEFAULT false,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "anomalies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "balances" (
    "id" UUID NOT NULL,
    "cabinet_id" UUID NOT NULL,
    "mission_id" UUID NOT NULL,
    "period" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "is_current" BOOLEAN NOT NULL DEFAULT true,
    "file_name" TEXT NOT NULL,
    "total_debit" BIGINT NOT NULL,
    "total_credit" BIGINT NOT NULL,
    "issues" JSONB NOT NULL,
    "comparison" JSONB,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "balances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "balance_lines" (
    "id" UUID NOT NULL,
    "cabinet_id" UUID NOT NULL,
    "balance_id" UUID NOT NULL,
    "account" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "debit" BIGINT NOT NULL,
    "credit" BIGINT NOT NULL,
    "cycle_code" TEXT,
    "manual_cycle" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "balance_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "balance_mappings" (
    "id" UUID NOT NULL,
    "cabinet_id" UUID NOT NULL,
    "signature" TEXT NOT NULL,
    "mapping" JSONB NOT NULL,

    CONSTRAINT "balance_mappings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lead_comments" (
    "id" UUID NOT NULL,
    "cabinet_id" UUID NOT NULL,
    "mission_id" UUID NOT NULL,
    "cycle_code" TEXT NOT NULL,
    "account" TEXT NOT NULL DEFAULT '',
    "text" TEXT NOT NULL,
    "worksheet_id" UUID,
    "updated_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lead_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documents" (
    "id" UUID NOT NULL,
    "cabinet_id" UUID NOT NULL,
    "entity_id" UUID NOT NULL,
    "mission_id" UUID,
    "worksheet_id" UUID,
    "procedure_id" UUID,
    "permanent_item_id" UUID,
    "lineage_id" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "sha256" TEXT,
    "object_key" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'EN_ATTENTE',
    "uploaded_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(3),
    "deleted_reason" TEXT,

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "review_notes" (
    "id" UUID NOT NULL,
    "cabinet_id" UUID NOT NULL,
    "mission_id" UUID NOT NULL,
    "worksheet_id" UUID NOT NULL,
    "procedure_id" UUID,
    "author_id" UUID NOT NULL,
    "assignee_id" UUID,
    "text" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OUVERT',
    "reminded_at" TIMESTAMPTZ(3),
    "closed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "review_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "note_replies" (
    "id" UUID NOT NULL,
    "cabinet_id" UUID NOT NULL,
    "note_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "text" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "note_replies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "visas" (
    "id" UUID NOT NULL,
    "cabinet_id" UUID NOT NULL,
    "mission_id" UUID NOT NULL,
    "worksheet_id" UUID NOT NULL,
    "level" INTEGER NOT NULL,
    "role" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "signed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "content_hash" TEXT NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "revoked_reason" TEXT,
    "revoked_by_id" UUID,

    CONSTRAINT "visas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "jobs" (
    "id" UUID NOT NULL,
    "cabinet_id" UUID NOT NULL,
    "mission_id" UUID,
    "type" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'EN_ATTENTE',
    "payload" JSONB NOT NULL,
    "result" JSONB,
    "error" TEXT,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(3),

    CONSTRAINT "jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" BIGSERIAL NOT NULL,
    "seq" BIGINT NOT NULL,
    "at" TIMESTAMPTZ(6) NOT NULL,
    "cabinet_id" UUID,
    "mission_id" UUID,
    "user_id" UUID,
    "action" TEXT NOT NULL,
    "object_type" TEXT NOT NULL,
    "object_id" TEXT,
    "before" JSONB,
    "after" JSONB,
    "ip" TEXT,
    "user_agent" TEXT,
    "prev_hash" TEXT NOT NULL,
    "hash" TEXT NOT NULL,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "cabinet_members_cabinet_id_user_id_key" ON "cabinet_members"("cabinet_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "invitations_token_hash_key" ON "invitations"("token_hash");

-- CreateIndex
CREATE INDEX "invitations_cabinet_id_idx" ON "invitations"("cabinet_id");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "backup_codes_user_id_idx" ON "backup_codes"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "known_devices_user_id_fingerprint_key" ON "known_devices"("user_id", "fingerprint");

-- CreateIndex
CREATE UNIQUE INDEX "workpaper_templates_cycle_code_title_key" ON "workpaper_templates"("cycle_code", "title");

-- CreateIndex
CREATE UNIQUE INDEX "cabinet_cycle_rules_cabinet_id_prefix_key" ON "cabinet_cycle_rules"("cabinet_id", "prefix");

-- CreateIndex
CREATE UNIQUE INDEX "cabinet_templates_cabinet_id_cycle_code_title_key" ON "cabinet_templates"("cabinet_id", "cycle_code", "title");

-- CreateIndex
CREATE INDEX "entities_cabinet_id_idx" ON "entities"("cabinet_id");

-- CreateIndex
CREATE INDEX "mandates_cabinet_id_entity_id_idx" ON "mandates"("cabinet_id", "entity_id");

-- CreateIndex
CREATE UNIQUE INDEX "missions_previous_mission_id_key" ON "missions"("previous_mission_id");

-- CreateIndex
CREATE INDEX "missions_cabinet_id_status_idx" ON "missions"("cabinet_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "missions_mandate_id_fiscal_year_key" ON "missions"("mandate_id", "fiscal_year");

-- CreateIndex
CREATE INDEX "mission_members_cabinet_id_user_id_idx" ON "mission_members"("cabinet_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "mission_members_mission_id_user_id_key" ON "mission_members"("mission_id", "user_id");

-- CreateIndex
CREATE INDEX "permanent_items_cabinet_id_entity_id_idx" ON "permanent_items"("cabinet_id", "entity_id");

-- CreateIndex
CREATE UNIQUE INDEX "permanent_items_lineage_id_version_key" ON "permanent_items"("lineage_id", "version");

-- CreateIndex
CREATE INDEX "worksheets_cabinet_id_idx" ON "worksheets"("cabinet_id");

-- CreateIndex
CREATE UNIQUE INDEX "worksheets_mission_id_cycle_code_title_key" ON "worksheets"("mission_id", "cycle_code", "title");

-- CreateIndex
CREATE INDEX "procedures_cabinet_id_worksheet_id_idx" ON "procedures"("cabinet_id", "worksheet_id");

-- CreateIndex
CREATE INDEX "question_answers_cabinet_id_worksheet_id_idx" ON "question_answers"("cabinet_id", "worksheet_id");

-- CreateIndex
CREATE INDEX "cross_refs_cabinet_id_worksheet_id_idx" ON "cross_refs"("cabinet_id", "worksheet_id");

-- CreateIndex
CREATE INDEX "anomalies_cabinet_id_mission_id_idx" ON "anomalies"("cabinet_id", "mission_id");

-- CreateIndex
CREATE INDEX "balances_cabinet_id_idx" ON "balances"("cabinet_id");

-- CreateIndex
CREATE UNIQUE INDEX "balances_mission_id_period_version_key" ON "balances"("mission_id", "period", "version");

-- CreateIndex
CREATE INDEX "balance_lines_cabinet_id_idx" ON "balance_lines"("cabinet_id");

-- CreateIndex
CREATE UNIQUE INDEX "balance_lines_balance_id_account_key" ON "balance_lines"("balance_id", "account");

-- CreateIndex
CREATE UNIQUE INDEX "balance_mappings_cabinet_id_signature_key" ON "balance_mappings"("cabinet_id", "signature");

-- CreateIndex
CREATE INDEX "lead_comments_cabinet_id_idx" ON "lead_comments"("cabinet_id");

-- CreateIndex
CREATE UNIQUE INDEX "lead_comments_mission_id_cycle_code_account_key" ON "lead_comments"("mission_id", "cycle_code", "account");

-- CreateIndex
CREATE UNIQUE INDEX "documents_object_key_key" ON "documents"("object_key");

-- CreateIndex
CREATE INDEX "documents_cabinet_id_mission_id_idx" ON "documents"("cabinet_id", "mission_id");

-- CreateIndex
CREATE UNIQUE INDEX "documents_lineage_id_version_key" ON "documents"("lineage_id", "version");

-- CreateIndex
CREATE INDEX "review_notes_cabinet_id_mission_id_status_idx" ON "review_notes"("cabinet_id", "mission_id", "status");

-- CreateIndex
CREATE INDEX "note_replies_cabinet_id_note_id_idx" ON "note_replies"("cabinet_id", "note_id");

-- CreateIndex
CREATE INDEX "visas_cabinet_id_mission_id_idx" ON "visas"("cabinet_id", "mission_id");

-- CreateIndex
CREATE INDEX "jobs_cabinet_id_mission_id_idx" ON "jobs"("cabinet_id", "mission_id");

-- CreateIndex
CREATE INDEX "audit_log_cabinet_id_at_idx" ON "audit_log"("cabinet_id", "at");

-- CreateIndex
CREATE INDEX "audit_log_cabinet_id_mission_id_idx" ON "audit_log"("cabinet_id", "mission_id");

-- AddForeignKey
ALTER TABLE "cabinet_members" ADD CONSTRAINT "cabinet_members_cabinet_id_fkey" FOREIGN KEY ("cabinet_id") REFERENCES "cabinets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cabinet_members" ADD CONSTRAINT "cabinet_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mandates" ADD CONSTRAINT "mandates_entity_id_fkey" FOREIGN KEY ("entity_id") REFERENCES "entities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "missions" ADD CONSTRAINT "missions_entity_id_fkey" FOREIGN KEY ("entity_id") REFERENCES "entities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "missions" ADD CONSTRAINT "missions_mandate_id_fkey" FOREIGN KEY ("mandate_id") REFERENCES "mandates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mission_members" ADD CONSTRAINT "mission_members_mission_id_fkey" FOREIGN KEY ("mission_id") REFERENCES "missions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worksheets" ADD CONSTRAINT "worksheets_mission_id_fkey" FOREIGN KEY ("mission_id") REFERENCES "missions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "procedures" ADD CONSTRAINT "procedures_worksheet_id_fkey" FOREIGN KEY ("worksheet_id") REFERENCES "worksheets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_answers" ADD CONSTRAINT "question_answers_worksheet_id_fkey" FOREIGN KEY ("worksheet_id") REFERENCES "worksheets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cross_refs" ADD CONSTRAINT "cross_refs_worksheet_id_fkey" FOREIGN KEY ("worksheet_id") REFERENCES "worksheets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "balance_lines" ADD CONSTRAINT "balance_lines_balance_id_fkey" FOREIGN KEY ("balance_id") REFERENCES "balances"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_notes" ADD CONSTRAINT "review_notes_worksheet_id_fkey" FOREIGN KEY ("worksheet_id") REFERENCES "worksheets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "note_replies" ADD CONSTRAINT "note_replies_note_id_fkey" FOREIGN KEY ("note_id") REFERENCES "review_notes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visas" ADD CONSTRAINT "visas_worksheet_id_fkey" FOREIGN KEY ("worksheet_id") REFERENCES "worksheets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

