CREATE TABLE "training_attempts" (
	"id" serial PRIMARY KEY NOT NULL,
	"client_id" text NOT NULL,
	"item_key" text NOT NULL,
	"module" text NOT NULL,
	"date" date NOT NULL,
	"mode" text NOT NULL,
	"correct" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "training_attempts_client_id_unique" UNIQUE("client_id")
);
--> statement-breakpoint
CREATE TABLE "training_cards" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text,
	"module" text NOT NULL,
	"term" text NOT NULL,
	"definition" text,
	"apply_question" text,
	"apply_answer" text,
	"heard_where" text,
	"is_custom" boolean DEFAULT false NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "training_cards_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "training_progress" (
	"id" serial PRIMARY KEY NOT NULL,
	"item_key" text NOT NULL,
	"box" integer DEFAULT 1 NOT NULL,
	"due_date" date NOT NULL,
	"times_seen" integer DEFAULT 0 NOT NULL,
	"times_right" integer DEFAULT 0 NOT NULL,
	"last_seen_date" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "training_progress_item_key_unique" UNIQUE("item_key")
);
--> statement-breakpoint
CREATE INDEX "training_attempts_date_idx" ON "training_attempts" USING btree ("date");--> statement-breakpoint
CREATE INDEX "training_attempts_item_idx" ON "training_attempts" USING btree ("item_key");--> statement-breakpoint
CREATE INDEX "training_cards_module_idx" ON "training_cards" USING btree ("module");--> statement-breakpoint
CREATE INDEX "training_progress_due_idx" ON "training_progress" USING btree ("due_date");