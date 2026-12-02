ALTER TABLE "albums" ADD COLUMN "visibility" text DEFAULT 'unlisted' NOT NULL;--> statement-breakpoint
ALTER TABLE "albums" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "visibility" text DEFAULT 'public' NOT NULL;--> statement-breakpoint
ALTER TABLE "album_files" ADD PRIMARY KEY ("album_id","file_id");--> statement-breakpoint
ALTER TABLE "files" DROP COLUMN "is_public";--> statement-breakpoint
ALTER TABLE "albums" ALTER COLUMN "owner_id" SET NOT NULL;--> statement-breakpoint
CREATE INDEX "album_files_album_position_idx" ON "album_files" ("album_id","position");--> statement-breakpoint
CREATE INDEX "album_files_file_idx" ON "album_files" ("file_id");--> statement-breakpoint
CREATE INDEX "albums_owner_created_idx" ON "albums" ("owner_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "albums_listed_created_idx" ON "albums" ("created_at" DESC NULLS LAST,"id" DESC NULLS LAST) WHERE "visibility" = 'listed';--> statement-breakpoint
ALTER TABLE "albums" DROP CONSTRAINT "albums_owner_id_users_id_fkey", ADD CONSTRAINT "albums_owner_id_users_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "albums" ADD CONSTRAINT "albums_visibility_valid" CHECK ("visibility" IN ('private', 'unlisted', 'listed', 'paywalled'));--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_visibility_valid" CHECK ("visibility" IN ('public', 'private'));