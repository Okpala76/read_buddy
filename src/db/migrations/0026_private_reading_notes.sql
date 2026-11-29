CREATE TABLE "reading_session_notes" (
	"session_id" uuid PRIMARY KEY NOT NULL,
	"content" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reading_session_notes_length_check" CHECK (char_length("reading_session_notes"."content") <= 4000)
);
--> statement-breakpoint
ALTER TABLE "reading_session_notes" ADD CONSTRAINT "reading_session_notes_session_id_reading_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."reading_sessions"("id") ON DELETE cascade ON UPDATE no action;