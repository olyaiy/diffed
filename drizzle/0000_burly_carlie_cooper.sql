CREATE TABLE "examples" (
	"id" text PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"prompt" text,
	"viewport_width" integer DEFAULT 1600 NOT NULL,
	"viewport_height" integer DEFAULT 1138 NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"example_id" text NOT NULL,
	"skill_id" text,
	"skill_version" text,
	"model" text NOT NULL,
	"hash" text NOT NULL,
	"is_current" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "runs_hash_unique" UNIQUE("hash")
);
--> statement-breakpoint
CREATE TABLE "skills" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"author" text NOT NULL,
	"category" text NOT NULL,
	"version" text NOT NULL,
	"description" text NOT NULL,
	"source_url" text,
	"skill_md" text,
	"votes" integer DEFAULT 0 NOT NULL,
	"lift" integer DEFAULT 0 NOT NULL,
	"style" jsonb,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "runs" ADD CONSTRAINT "runs_example_id_examples_id_fk" FOREIGN KEY ("example_id") REFERENCES "public"."examples"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "runs" ADD CONSTRAINT "runs_skill_id_skills_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."skills"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "runs_one_current" ON "runs" USING btree ("example_id",coalesce("skill_id", ''),"model") WHERE "runs"."is_current";--> statement-breakpoint
CREATE INDEX "runs_skill_idx" ON "runs" USING btree ("skill_id");