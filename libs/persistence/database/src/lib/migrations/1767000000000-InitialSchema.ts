import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Baseline: the full schema as TypeORM `synchronize` builds it from the
 * entities (same constraint and index names).
 *
 * Databases created before migrations existed (old `synchronize: true` plus
 * the scripts in legacy-sql/) already have this schema: when the `users`
 * table exists the migration does nothing and is only recorded as applied.
 */
export class InitialSchema1767000000000 implements MigrationInterface {
  name = 'InitialSchema1767000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable('users')) {
      return;
    }

    await queryRunner.query(
      `CREATE TABLE "users" ("id" SERIAL NOT NULL, "name" character varying(255) NOT NULL, "email" character varying(255) NOT NULL, "password_hash" character varying(255) NOT NULL, "role" character varying(20) NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'PENDING', "app_limit" integer, "cron_job_limit" integer, "can_manage_retention" boolean NOT NULL DEFAULT false, "enterprise_key" character varying(255), "enterprise_key_requested" boolean NOT NULL DEFAULT false, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email"), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE TABLE "apps" ("id" SERIAL NOT NULL, "user_id" integer NOT NULL, "name" character varying(255) NOT NULL, "description" text, "public_app_id" character varying(50) NOT NULL, "public_key" character varying(100) NOT NULL, "secret_key" character varying(100) NOT NULL, "is_active" boolean NOT NULL DEFAULT true, "retention_days" integer, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_1acd7a48fb9eb286ce5988a26db" UNIQUE ("public_app_id"), CONSTRAINT "PK_c5121fda0f8268f1f7f84134e19" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE TABLE "app_members" ("id" SERIAL NOT NULL, "app_id" integer NOT NULL, "user_id" integer NOT NULL, "role" character varying(20) NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_e26978d49490ca0001740761f48" UNIQUE ("app_id", "user_id"), CONSTRAINT "PK_69de80a057ab367bdd783d6debd" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE TABLE "cron_jobs" ("id" SERIAL NOT NULL, "user_id" integer NOT NULL, "title" character varying(255) NOT NULL, "url" text NOT NULL, "method" character varying(10) NOT NULL DEFAULT 'GET', "schedule" character varying(100) NOT NULL DEFAULT '*/5 * * * *', "timezone" character varying(50) NOT NULL DEFAULT 'UTC', "headers" jsonb, "body" text, "timeout_seconds" integer NOT NULL DEFAULT '30', "retries" integer NOT NULL DEFAULT '0', "is_enabled" boolean NOT NULL DEFAULT true, "notify_on_failure" boolean NOT NULL DEFAULT true, "last_run_at" TIMESTAMP WITH TIME ZONE, "last_status_code" integer, "last_duration_ms" integer, "last_status" character varying(20), "consecutive_failures" integer NOT NULL DEFAULT '0', "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_189a8029b8fff4f0e2040f652ee" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE TABLE "cron_job_logs" ("id" SERIAL NOT NULL, "cron_job_id" integer NOT NULL, "triggered_at" TIMESTAMP WITH TIME ZONE NOT NULL, "duration_ms" integer NOT NULL, "status_code" integer, "status" character varying(20) NOT NULL, "response_headers" jsonb, "response_body" text, "error_message" text, "is_manual" boolean NOT NULL DEFAULT false, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_58e866ac82f38cb52774e5f7a98" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_6a893495ea4da86ce97a038e85" ON "cron_job_logs" ("cron_job_id")`
    );
    await queryRunner.query(
      `CREATE TABLE "device_tokens" ("id" SERIAL NOT NULL, "app_id" integer NOT NULL, "external_user_id" character varying(255) NOT NULL, "subscription_json" text NOT NULL, "timezone" character varying(100) NOT NULL DEFAULT 'UTC', "is_active" boolean NOT NULL DEFAULT true, "drip_anchor_date" TIMESTAMP NOT NULL DEFAULT now(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_84700be257607cfb1f9dc2e52c3" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE TABLE "drip_campaigns" ("id" SERIAL NOT NULL, "app_id" integer NOT NULL, "name" character varying(255) NOT NULL, "is_active" boolean NOT NULL DEFAULT true, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_aab88cb44be1afe313005e22f27" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE TABLE "drip_steps" ("id" SERIAL NOT NULL, "campaign_id" integer NOT NULL, "step_number" integer NOT NULL, "delay_days" integer NOT NULL DEFAULT '0', "notification_payload_json" text NOT NULL, "scheduled_at_local_time" TIME, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_9cc03561fefc473b30cb6f8510c" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE TABLE "drip_sent_logs" ("id" SERIAL NOT NULL, "drip_step_id" integer NOT NULL, "device_token_id" integer NOT NULL, "sent_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_a0d098e09e1a6e208c801a41bd7" UNIQUE ("drip_step_id", "device_token_id"), CONSTRAINT "PK_683caa555fe364676b2b73f1110" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE TABLE "notifications" ("id" SERIAL NOT NULL, "app_id" integer NOT NULL, "payload_json" text NOT NULL, "is_silent" boolean NOT NULL DEFAULT false, "scheduled_at" TIMESTAMP, "target_user_ids" text, "dispatched_at" TIMESTAMP, "created_by" integer, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_6a72c3c0f683f6462415e653c3a" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE TABLE "notification_logs" ("id" SERIAL NOT NULL, "notification_id" integer NOT NULL, "device_token_id" integer NOT NULL, "status" character varying(20) NOT NULL, "error_message" text, "sent_at" TIMESTAMP, "delivered_at" TIMESTAMP, CONSTRAINT "PK_19c524e644cdeaebfcffc284871" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE TABLE "system_settings" ("id" SERIAL NOT NULL, "default_retention_days" integer NOT NULL DEFAULT '14', "smtp_host" character varying(255), "smtp_port" integer, "smtp_secure" boolean, "smtp_user" character varying(255), "smtp_pass" character varying(255), "smtp_from" character varying(255), "hide_forgot_password" boolean NOT NULL DEFAULT false, "hide_email_verification" boolean NOT NULL DEFAULT false, "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_82521f08790d248b2a80cc85d40" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE TABLE "warnings" ("id" SERIAL NOT NULL, "user_id" integer NOT NULL, "message" text NOT NULL, "created_by" integer, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_90d86ac75b7dcd1e29e9755e78e" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `ALTER TABLE "apps" ADD CONSTRAINT "FK_f941b1b6d148f527bfd4f20a1ca" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`
    );
    await queryRunner.query(
      `ALTER TABLE "app_members" ADD CONSTRAINT "FK_42e7a27c18d2ce9e85e2736ccc0" FOREIGN KEY ("app_id") REFERENCES "apps"("id") ON DELETE CASCADE ON UPDATE NO ACTION`
    );
    await queryRunner.query(
      `ALTER TABLE "app_members" ADD CONSTRAINT "FK_516459ffc921f4864b32e611f63" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`
    );
    await queryRunner.query(
      `ALTER TABLE "cron_jobs" ADD CONSTRAINT "FK_967761424045000ceda880e3b64" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`
    );
    await queryRunner.query(
      `ALTER TABLE "cron_job_logs" ADD CONSTRAINT "FK_6a893495ea4da86ce97a038e85f" FOREIGN KEY ("cron_job_id") REFERENCES "cron_jobs"("id") ON DELETE CASCADE ON UPDATE NO ACTION`
    );
    await queryRunner.query(
      `ALTER TABLE "device_tokens" ADD CONSTRAINT "FK_8b13b374b0de8bd773ff30cb609" FOREIGN KEY ("app_id") REFERENCES "apps"("id") ON DELETE CASCADE ON UPDATE NO ACTION`
    );
    await queryRunner.query(
      `ALTER TABLE "drip_campaigns" ADD CONSTRAINT "FK_e3e1af0a2d8e7c38f4fa7b0a781" FOREIGN KEY ("app_id") REFERENCES "apps"("id") ON DELETE CASCADE ON UPDATE NO ACTION`
    );
    await queryRunner.query(
      `ALTER TABLE "drip_steps" ADD CONSTRAINT "FK_f749ecef57ca21a726b7a348cc4" FOREIGN KEY ("campaign_id") REFERENCES "drip_campaigns"("id") ON DELETE CASCADE ON UPDATE NO ACTION`
    );
    await queryRunner.query(
      `ALTER TABLE "drip_sent_logs" ADD CONSTRAINT "FK_5fdeb7c1dfb529f3ccc4964f112" FOREIGN KEY ("drip_step_id") REFERENCES "drip_steps"("id") ON DELETE CASCADE ON UPDATE NO ACTION`
    );
    await queryRunner.query(
      `ALTER TABLE "drip_sent_logs" ADD CONSTRAINT "FK_5b82ab0cd37a8d1cc281fa0732d" FOREIGN KEY ("device_token_id") REFERENCES "device_tokens"("id") ON DELETE CASCADE ON UPDATE NO ACTION`
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" ADD CONSTRAINT "FK_7170e9715627f5b4564d0f91088" FOREIGN KEY ("app_id") REFERENCES "apps"("id") ON DELETE CASCADE ON UPDATE NO ACTION`
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" ADD CONSTRAINT "FK_19629e8eb1e6023c4c73e661c82" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`
    );
    await queryRunner.query(
      `ALTER TABLE "notification_logs" ADD CONSTRAINT "FK_c2ebd7cc75091c58fc810a2e31b" FOREIGN KEY ("notification_id") REFERENCES "notifications"("id") ON DELETE CASCADE ON UPDATE NO ACTION`
    );
    await queryRunner.query(
      `ALTER TABLE "notification_logs" ADD CONSTRAINT "FK_e155b1cac7e70c60b8b1f081c33" FOREIGN KEY ("device_token_id") REFERENCES "device_tokens"("id") ON DELETE CASCADE ON UPDATE NO ACTION`
    );
    await queryRunner.query(
      `ALTER TABLE "warnings" ADD CONSTRAINT "FK_7a14eba00a6aaf0dc04f76aff02" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`
    );
    await queryRunner.query(
      `ALTER TABLE "warnings" ADD CONSTRAINT "FK_f41f087770b54f3d71655cbc832" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "warnings" DROP CONSTRAINT "FK_f41f087770b54f3d71655cbc832"`
    );
    await queryRunner.query(
      `ALTER TABLE "warnings" DROP CONSTRAINT "FK_7a14eba00a6aaf0dc04f76aff02"`
    );
    await queryRunner.query(
      `ALTER TABLE "notification_logs" DROP CONSTRAINT "FK_e155b1cac7e70c60b8b1f081c33"`
    );
    await queryRunner.query(
      `ALTER TABLE "notification_logs" DROP CONSTRAINT "FK_c2ebd7cc75091c58fc810a2e31b"`
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" DROP CONSTRAINT "FK_19629e8eb1e6023c4c73e661c82"`
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" DROP CONSTRAINT "FK_7170e9715627f5b4564d0f91088"`
    );
    await queryRunner.query(
      `ALTER TABLE "drip_sent_logs" DROP CONSTRAINT "FK_5b82ab0cd37a8d1cc281fa0732d"`
    );
    await queryRunner.query(
      `ALTER TABLE "drip_sent_logs" DROP CONSTRAINT "FK_5fdeb7c1dfb529f3ccc4964f112"`
    );
    await queryRunner.query(
      `ALTER TABLE "drip_steps" DROP CONSTRAINT "FK_f749ecef57ca21a726b7a348cc4"`
    );
    await queryRunner.query(
      `ALTER TABLE "drip_campaigns" DROP CONSTRAINT "FK_e3e1af0a2d8e7c38f4fa7b0a781"`
    );
    await queryRunner.query(
      `ALTER TABLE "device_tokens" DROP CONSTRAINT "FK_8b13b374b0de8bd773ff30cb609"`
    );
    await queryRunner.query(
      `ALTER TABLE "cron_job_logs" DROP CONSTRAINT "FK_6a893495ea4da86ce97a038e85f"`
    );
    await queryRunner.query(
      `ALTER TABLE "cron_jobs" DROP CONSTRAINT "FK_967761424045000ceda880e3b64"`
    );
    await queryRunner.query(
      `ALTER TABLE "app_members" DROP CONSTRAINT "FK_516459ffc921f4864b32e611f63"`
    );
    await queryRunner.query(
      `ALTER TABLE "app_members" DROP CONSTRAINT "FK_42e7a27c18d2ce9e85e2736ccc0"`
    );
    await queryRunner.query(`ALTER TABLE "apps" DROP CONSTRAINT "FK_f941b1b6d148f527bfd4f20a1ca"`);
    await queryRunner.query(`DROP TABLE "warnings"`);
    await queryRunner.query(`DROP TABLE "system_settings"`);
    await queryRunner.query(`DROP TABLE "notification_logs"`);
    await queryRunner.query(`DROP TABLE "notifications"`);
    await queryRunner.query(`DROP TABLE "drip_sent_logs"`);
    await queryRunner.query(`DROP TABLE "drip_steps"`);
    await queryRunner.query(`DROP TABLE "drip_campaigns"`);
    await queryRunner.query(`DROP TABLE "device_tokens"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_6a893495ea4da86ce97a038e85"`);
    await queryRunner.query(`DROP TABLE "cron_job_logs"`);
    await queryRunner.query(`DROP TABLE "cron_jobs"`);
    await queryRunner.query(`DROP TABLE "app_members"`);
    await queryRunner.query(`DROP TABLE "apps"`);
    await queryRunner.query(`DROP TABLE "users"`);
  }
}
