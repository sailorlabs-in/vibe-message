import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * SDK 1.2 (FCM parity): device properties, mute and topics; click / dismiss / inbox-read
 * tracking on logs; topic and property targeting, delivery options and cancellation on
 * notifications; quiet hours and frequency cap on apps. Additive only.
 */
export class SdkFcmParity1767200000000 implements MigrationInterface {
  name = 'SdkFcmParity1767200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "device_tokens" ADD COLUMN IF NOT EXISTS "properties" jsonb NOT NULL DEFAULT '{}'`
    );
    await queryRunner.query(
      `ALTER TABLE "device_tokens" ADD COLUMN IF NOT EXISTS "muted_until" TIMESTAMP`
    );

    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "device_topics" ("id" SERIAL NOT NULL, "device_token_id" integer NOT NULL, "app_id" integer NOT NULL, "topic" character varying(64) NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_device_topics_device_topic" UNIQUE ("device_token_id", "topic"), CONSTRAINT "PK_device_topics" PRIMARY KEY ("id"), CONSTRAINT "FK_device_topics_device" FOREIGN KEY ("device_token_id") REFERENCES "device_tokens"("id") ON DELETE CASCADE ON UPDATE NO ACTION)`
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_device_topics_app_topic" ON "device_topics" ("app_id", "topic")`
    );

    await queryRunner.query(
      `ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "target_topics" text`
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "target_properties" text`
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "options_json" text`
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "cancelled_at" TIMESTAMP`
    );

    await queryRunner.query(
      `ALTER TABLE "notification_logs" ADD COLUMN IF NOT EXISTS "clicked_at" TIMESTAMP`
    );
    await queryRunner.query(
      `ALTER TABLE "notification_logs" ADD COLUMN IF NOT EXISTS "clicked_action" character varying(64)`
    );
    await queryRunner.query(
      `ALTER TABLE "notification_logs" ADD COLUMN IF NOT EXISTS "dismissed_at" TIMESTAMP`
    );
    await queryRunner.query(
      `ALTER TABLE "notification_logs" ADD COLUMN IF NOT EXISTS "read_at" TIMESTAMP`
    );

    await queryRunner.query(
      `ALTER TABLE "apps" ADD COLUMN IF NOT EXISTS "quiet_hours_start" character varying(5)`
    );
    await queryRunner.query(
      `ALTER TABLE "apps" ADD COLUMN IF NOT EXISTS "quiet_hours_end" character varying(5)`
    );
    await queryRunner.query(
      `ALTER TABLE "apps" ADD COLUMN IF NOT EXISTS "frequency_cap_per_day" integer`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "apps" DROP COLUMN IF EXISTS "frequency_cap_per_day"`);
    await queryRunner.query(`ALTER TABLE "apps" DROP COLUMN IF EXISTS "quiet_hours_end"`);
    await queryRunner.query(`ALTER TABLE "apps" DROP COLUMN IF EXISTS "quiet_hours_start"`);
    await queryRunner.query(`ALTER TABLE "notification_logs" DROP COLUMN IF EXISTS "read_at"`);
    await queryRunner.query(`ALTER TABLE "notification_logs" DROP COLUMN IF EXISTS "dismissed_at"`);
    await queryRunner.query(
      `ALTER TABLE "notification_logs" DROP COLUMN IF EXISTS "clicked_action"`
    );
    await queryRunner.query(`ALTER TABLE "notification_logs" DROP COLUMN IF EXISTS "clicked_at"`);
    await queryRunner.query(`ALTER TABLE "notifications" DROP COLUMN IF EXISTS "cancelled_at"`);
    await queryRunner.query(`ALTER TABLE "notifications" DROP COLUMN IF EXISTS "options_json"`);
    await queryRunner.query(
      `ALTER TABLE "notifications" DROP COLUMN IF EXISTS "target_properties"`
    );
    await queryRunner.query(`ALTER TABLE "notifications" DROP COLUMN IF EXISTS "target_topics"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_device_topics_app_topic"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "device_topics"`);
    await queryRunner.query(`ALTER TABLE "device_tokens" DROP COLUMN IF EXISTS "muted_until"`);
    await queryRunner.query(`ALTER TABLE "device_tokens" DROP COLUMN IF EXISTS "properties"`);
  }
}
