CREATE TABLE "publishers" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"github_owner" text,
	"url" text,
	"verified" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "publishers_githubOwner_unique" UNIQUE("github_owner")
);
--> statement-breakpoint
ALTER TABLE "skills" ADD COLUMN "publisher_id" text;--> statement-breakpoint
ALTER TABLE "skills" ADD COLUMN "source_repo" text;--> statement-breakpoint
ALTER TABLE "skills" ADD COLUMN "source_path" text;--> statement-breakpoint
ALTER TABLE "skills" ADD COLUMN "source_commit" text;--> statement-breakpoint
ALTER TABLE "skills" ADD COLUMN "source_commit_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "skills" ADD COLUMN "source_files" jsonb;--> statement-breakpoint
ALTER TABLE "skills" ADD COLUMN "license" text;--> statement-breakpoint
ALTER TABLE "skills" ADD CONSTRAINT "skills_publisher_id_publishers_id_fk" FOREIGN KEY ("publisher_id") REFERENCES "public"."publishers"("id") ON DELETE set null ON UPDATE no action;