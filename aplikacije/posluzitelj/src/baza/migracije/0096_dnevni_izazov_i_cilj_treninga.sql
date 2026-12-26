-- Wave 2 PR 12: Izazov dana (200 XP) + dnevni cilj treninga (50 XP) + dostignuće Dnevni izazivač.
-- GET rute samo čitaju; dodjela ide na settlementu / kraju treninga / replayu registracije.

ALTER TABLE "pokusaji_izazova" ADD COLUMN IF NOT EXISTS "dnevni_datum" date;--> statement-breakpoint
ALTER TABLE "pokusaji_izazova" ADD COLUMN IF NOT EXISTS "dnevni_zaobilazak_zakljucavanja" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "napredak_dostignuca_igraca" ADD COLUMN IF NOT EXISTS "dnevni_izazovi_zavrseni" integer DEFAULT 0 NOT NULL;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "zavrseci_dnevnog_izazova" (
	"igrac_id" uuid NOT NULL,
	"lokalni_datum" date NOT NULL,
	"challenge_id" text NOT NULL,
	"attempt_id" uuid NOT NULL,
	"nominal_xp" integer NOT NULL,
	"awarded_xp" integer NOT NULL,
	"account_type_at_completion" "vrsta_racuna_izazova" NOT NULL,
	"zavrseno_at" timestamp with time zone NOT NULL,
	"migrirano_u" timestamp with time zone,
	CONSTRAINT "zavrseci_dnevnog_izazova_pkey" PRIMARY KEY("igrac_id","lokalni_datum"),
	CONSTRAINT "chk_zavrseci_dnevnog_izazova_xp" CHECK ("nominal_xp" >= 0 AND "awarded_xp" >= 0 AND "awarded_xp" <= "nominal_xp"),
	CONSTRAINT "chk_zavrseci_dnevnog_izazova_gost" CHECK (
		(
			"account_type_at_completion" = 'gost'
			AND "migrirano_u" IS NULL
			AND "nominal_xp" = 0
			AND "awarded_xp" = 0
		) OR (
			"account_type_at_completion" = 'gost'
			AND "migrirano_u" IS NOT NULL
			AND "nominal_xp" = 200
		) OR (
			"account_type_at_completion" = 'registriran'
			AND "migrirano_u" IS NULL
			AND "nominal_xp" = 200
		)
	)
);--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "dnevni_ciljevi_treninga" (
	"igrac_id" uuid NOT NULL,
	"lokalni_datum" date NOT NULL,
	"trening_id" uuid NOT NULL,
	"nominal_xp" integer NOT NULL,
	"awarded_xp" integer NOT NULL,
	"account_type_at_completion" "vrsta_racuna_izazova" NOT NULL,
	"zavrseno_at" timestamp with time zone NOT NULL,
	CONSTRAINT "dnevni_ciljevi_treninga_pkey" PRIMARY KEY("igrac_id","lokalni_datum"),
	CONSTRAINT "chk_dnevni_ciljevi_treninga_xp" CHECK ("nominal_xp" >= 0 AND "awarded_xp" >= 0 AND "awarded_xp" <= "nominal_xp"),
	CONSTRAINT "chk_dnevni_ciljevi_treninga_gost" CHECK (
		(
			"account_type_at_completion" = 'gost'
			AND "nominal_xp" = 0
			AND "awarded_xp" = 0
		) OR (
			"account_type_at_completion" = 'registriran'
			AND "nominal_xp" = 50
		)
	)
);--> statement-breakpoint

DO $$ BEGIN
 ALTER TABLE "zavrseci_dnevnog_izazova" ADD CONSTRAINT "zavrseci_dnevnog_izazova_igrac_id_igraci_id_fk" FOREIGN KEY ("igrac_id") REFERENCES "public"."igraci"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "zavrseci_dnevnog_izazova" ADD CONSTRAINT "zavrseci_dnevnog_izazova_attempt_id_pokusaji_izazova_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."pokusaji_izazova"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "dnevni_ciljevi_treninga" ADD CONSTRAINT "dnevni_ciljevi_treninga_igrac_id_igraci_id_fk" FOREIGN KEY ("igrac_id") REFERENCES "public"."igraci"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_zavrseci_dnevnog_izazova_datum" ON "zavrseci_dnevnog_izazova" USING btree ("lokalni_datum");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_dnevni_ciljevi_treninga_datum" ON "dnevni_ciljevi_treninga" USING btree ("lokalni_datum");
