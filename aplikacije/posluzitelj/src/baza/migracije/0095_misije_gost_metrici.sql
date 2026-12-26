CREATE TABLE IF NOT EXISTS "misije_gost_metrici" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"igrac_id" uuid NOT NULL,
	"kontekst_izvora" "kontekst_izvora_misije" NOT NULL,
	"izvor_id" uuid NOT NULL,
	"zavrseno_u" timestamp with time zone NOT NULL,
	"metrike" jsonb NOT NULL,
	"stvoreno_u" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "misije_migracije_gosta" (
	"igrac_id" uuid PRIMARY KEY NOT NULL,
	"idempotency_key" text NOT NULL,
	"xp_stvarno" integer DEFAULT 0 NOT NULL,
	"migrirano_u" timestamp with time zone NOT NULL,
	CONSTRAINT "chk_misije_migracije_gosta_xp" CHECK ("xp_stvarno" >= 0)
);--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "misije_gost_metrici" ADD CONSTRAINT "misije_gost_metrici_igrac_id_igraci_id_fk" FOREIGN KEY ("igrac_id") REFERENCES "public"."igraci"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "misije_migracije_gosta" ADD CONSTRAINT "misije_migracije_gosta_igrac_id_igraci_id_fk" FOREIGN KEY ("igrac_id") REFERENCES "public"."igraci"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_misije_gost_metrici_izvor" ON "misije_gost_metrici" USING btree ("igrac_id","kontekst_izvora","izvor_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_misije_gost_metrici_zavrseno" ON "misije_gost_metrici" USING btree ("zavrseno_u");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_misije_migracije_gosta_kljuc" ON "misije_migracije_gosta" USING btree ("igrac_id","idempotency_key");
