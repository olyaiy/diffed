CREATE TABLE "skill_files" (
	"skill_id" text NOT NULL,
	"commit" text NOT NULL,
	"path" text NOT NULL,
	"blob_sha" text NOT NULL,
	"size" integer NOT NULL,
	CONSTRAINT "skill_files_skill_id_commit_path_pk" PRIMARY KEY("skill_id","commit","path")
);
--> statement-breakpoint
ALTER TABLE "skill_files" ADD CONSTRAINT "skill_files_skill_id_skills_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."skills"("id") ON DELETE cascade ON UPDATE no action;