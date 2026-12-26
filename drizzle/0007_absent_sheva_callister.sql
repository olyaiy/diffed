ALTER TABLE "runs" ADD COLUMN "skill_commit" text;--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "prompt" text;--> statement-breakpoint
ALTER TABLE "skills" DROP COLUMN "votes";--> statement-breakpoint
ALTER TABLE "skills" DROP COLUMN "lift";--> statement-breakpoint
ALTER TABLE "skills" DROP COLUMN "style";