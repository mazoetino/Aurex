CREATE TABLE "executor_controls" (
	"ownerId" uuid PRIMARY KEY NOT NULL,
	"paused" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "claimedAt" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "executor_controls" ADD CONSTRAINT "executor_controls_ownerId_users_id_fk" FOREIGN KEY ("ownerId") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;