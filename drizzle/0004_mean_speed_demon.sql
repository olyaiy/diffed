CREATE TABLE "skill_commands" (
	"skill_id" text NOT NULL,
	"command" text NOT NULL,
	"description" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "skill_commands_skill_id_command_pk" PRIMARY KEY("skill_id","command")
);
--> statement-breakpoint
DROP INDEX "runs_one_current";--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "command" text;--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "base_run_id" uuid;--> statement-breakpoint
ALTER TABLE "skill_commands" ADD CONSTRAINT "skill_commands_skill_id_skills_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."skills"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "runs" ADD CONSTRAINT "runs_base_run_id_runs_id_fk" FOREIGN KEY ("base_run_id") REFERENCES "public"."runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "runs_one_current" ON "runs" USING btree ("example_id",coalesce("skill_id", ''),coalesce("command", ''),"model") WHERE "runs"."is_current";