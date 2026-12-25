-- Odvojena analitika onboarding tutoriala. Ne dira javne ljestvice ni eliminacije_po_rijeci.
-- Bez PII: samo igrac_id, uređaj, brojači i vremena.

CREATE TABLE IF NOT EXISTS "analitika_tutoriala" (
	"partija_id" uuid PRIMARY KEY NOT NULL,
	"igrac_id" uuid NOT NULL,
	"uredjaj" text DEFAULT 'nepoznato' NOT NULL,
	"gost" boolean NOT NULL,
	"verzija" text NOT NULL,
	"zapoceto_u" timestamp with time zone NOT NULL,
	"zavrseno_u" timestamp with time zone,
	"ishod" text,
	"zadnji_korak" text,
	"trajanje_sec" integer,
	"potezi_igraca" integer DEFAULT 0 NOT NULL,
	"ukupno_poteza" integer DEFAULT 0 NOT NULL,
	"botovi_ispali" integer DEFAULT 0 NOT NULL,
	"nevaljani_pokusaji" integer DEFAULT 0 NOT NULL,
	"prva_rijec_sec" integer,
	"predaje_blokirane" integer DEFAULT 0 NOT NULL,
	"predaje_dopustene" integer DEFAULT 0 NOT NULL,
	"pomoc_koristena" boolean DEFAULT false NOT NULL,
	"pomoc_izbacila_bota" boolean,
	"koraci" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"prva_stvarna_igra_u" timestamp with time zone,
	"prva_stvarna_igra_kontekst" text,
	"racun_nakon_u" timestamp with time zone,
	CONSTRAINT "analitika_tutoriala_igrac_id_igraci_id_fk" FOREIGN KEY ("igrac_id") REFERENCES "public"."igraci"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "chk_analitika_tutoriala_uredjaj" CHECK ("uredjaj" in ('desktop', 'mobile', 'nepoznato')),
	CONSTRAINT "chk_analitika_tutoriala_ishod" CHECK ("ishod" is null or "ishod" in ('win', 'loss', 'surrender', 'abandoned')),
	CONSTRAINT "chk_analitika_tutoriala_prva_igra" CHECK ("prva_stvarna_igra_kontekst" is null or "prva_stvarna_igra_kontekst" in ('javna', 'privatna', 'trening', 'izazov'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_analitika_tutoriala_zapoceto" ON "analitika_tutoriala" USING btree ("zapoceto_u");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_analitika_tutoriala_igrac" ON "analitika_tutoriala" USING btree ("igrac_id","zapoceto_u");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_analitika_tutoriala_ishod" ON "analitika_tutoriala" USING btree ("ishod","zapoceto_u");
