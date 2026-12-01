-- C02 / #205: temelji višestrukih načina autentikacije (aditivno; bez promjene postojećih računa).

CREATE TABLE IF NOT EXISTS "autentikacijski_identiteti" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "igrac_id" uuid NOT NULL REFERENCES "igraci"("id") ON DELETE CASCADE,
  "provider" text NOT NULL,
  "provider_subject" text NOT NULL,
  "stvoren" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "chk_autentikacijski_identiteti_provider" CHECK ("provider" IN ('google')),
  CONSTRAINT "uq_autentikacijski_identiteti_provider_subject" UNIQUE ("provider", "provider_subject"),
  CONSTRAINT "uq_autentikacijski_identiteti_igrac_provider" UNIQUE ("igrac_id", "provider")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "registracije_na_cekanju" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "token_hash" text NOT NULL,
  "preglednik_hash" text NOT NULL,
  "metoda" text NOT NULL,
  "email" text,
  "email_potvrdjen" boolean DEFAULT false NOT NULL,
  "lozinka_hash" text,
  "provider_subject" text,
  "inicijalna_sesija_vrsta" text NOT NULL,
  "inicijalna_sesija_id" uuid,
  "inicijalni_igrac_id" uuid,
  "status" text DEFAULT 'aktivna' NOT NULL,
  "potvrda_email_token_hash" text,
  "ponovno_slanje_broj" integer DEFAULT 0 NOT NULL,
  "ponovno_slanje_at" timestamptz,
  "stvoren" timestamptz DEFAULT now() NOT NULL,
  "istice" timestamptz NOT NULL,
  "potroseno_at" timestamptz,
  CONSTRAINT "uq_registracije_na_cekanju_token_hash" UNIQUE ("token_hash"),
  CONSTRAINT "chk_registracije_na_cekanju_metoda" CHECK ("metoda" IN ('email', 'google')),
  CONSTRAINT "chk_registracije_na_cekanju_sesija_vrsta" CHECK ("inicijalna_sesija_vrsta" IN ('gost', 'registriran')),
  CONSTRAINT "chk_registracije_na_cekanju_status" CHECK ("status" IN ('aktivna', 'potrosena', 'opozvana', 'istekla')),
  -- Aktivni redovi moraju imati konzistentna polja metode; neaktivni smiju biti scrubani (bez lozinke/emaila).
  CONSTRAINT "chk_registracije_na_cekanju_metoda_polja" CHECK (
    ("status" <> 'aktivna')
    OR ("metoda" = 'email' AND "email" IS NOT NULL AND "lozinka_hash" IS NOT NULL AND "provider_subject" IS NULL)
    OR ("metoda" = 'google' AND "provider_subject" IS NOT NULL AND "lozinka_hash" IS NULL)
  ),
  CONSTRAINT "fk_registracije_na_cekanju_sesija" FOREIGN KEY ("inicijalna_sesija_id") REFERENCES "sesije"("id") ON DELETE SET NULL,
  CONSTRAINT "fk_registracije_na_cekanju_igrac" FOREIGN KEY ("inicijalni_igrac_id") REFERENCES "igraci"("id") ON DELETE SET NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_registracije_na_cekanju_istice" ON "registracije_na_cekanju" ("istice");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_registracije_na_cekanju_email" ON "registracije_na_cekanju" ("email") WHERE "email" IS NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "oauth_transakcije" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "state_hash" text NOT NULL,
  "nonce" text NOT NULL,
  "pkce_verifier" text NOT NULL,
  "preglednik_hash" text NOT NULL,
  "namjera" text NOT NULL,
  "inicijalna_sesija_vrsta" text NOT NULL,
  "inicijalna_sesija_id" uuid,
  "inicijalni_igrac_id" uuid,
  "povratni_put" text NOT NULL,
  "stvoren" timestamptz DEFAULT now() NOT NULL,
  "istice" timestamptz NOT NULL,
  "potroseno_at" timestamptz,
  CONSTRAINT "uq_oauth_transakcije_state_hash" UNIQUE ("state_hash"),
  CONSTRAINT "chk_oauth_transakcije_namjera" CHECK ("namjera" IN ('prijava', 'registracija', 'povezivanje')),
  CONSTRAINT "chk_oauth_transakcije_sesija_vrsta" CHECK ("inicijalna_sesija_vrsta" IN ('gost', 'registriran')),
  CONSTRAINT "fk_oauth_transakcije_sesija" FOREIGN KEY ("inicijalna_sesija_id") REFERENCES "sesije"("id") ON DELETE SET NULL,
  CONSTRAINT "fk_oauth_transakcije_igrac" FOREIGN KEY ("inicijalni_igrac_id") REFERENCES "igraci"("id") ON DELETE SET NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_oauth_transakcije_istice" ON "oauth_transakcije" ("istice");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "autentikacijski_handoff" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "token_hash" text NOT NULL,
  "preglednik_hash" text NOT NULL,
  "sesija_id" uuid,
  -- Snimak bindinga bez FK: ostaje i kad je živa sesija obrisana (razlikuje „nije traženo” od „opozvano”).
  "inicijalna_sesija_vrsta" text,
  "inicijalna_sesija_id" uuid,
  "inicijalni_igrac_id" uuid,
  "tip_ishoda" text NOT NULL,
  "referenca_vrsta" text NOT NULL,
  "referenca_id" uuid NOT NULL,
  "stvoren" timestamptz DEFAULT now() NOT NULL,
  "istice" timestamptz NOT NULL,
  "potroseno_at" timestamptz,
  CONSTRAINT "uq_autentikacijski_handoff_token_hash" UNIQUE ("token_hash"),
  CONSTRAINT "chk_autentikacijski_handoff_tip_ishoda" CHECK (
    "tip_ishoda" IN (
      'prijavljen',
      'potrebno_dovrsavanje_registracije',
      'potrebna_potvrda_emaila',
      'potrebno_povezivanje',
      'istekao_ili_neuspjesan'
    )
  ),
  CONSTRAINT "chk_autentikacijski_handoff_referenca_vrsta" CHECK (
    "referenca_vrsta" IN ('igrac', 'registracija_na_cekanju')
  ),
  CONSTRAINT "chk_autentikacijski_handoff_referenca" CHECK (
    ("tip_ishoda" = 'prijavljen' AND "referenca_vrsta" = 'igrac')
    OR ("tip_ishoda" IN ('potrebno_dovrsavanje_registracije', 'potrebna_potvrda_emaila') AND "referenca_vrsta" = 'registracija_na_cekanju')
    OR ("tip_ishoda" = 'potrebno_povezivanje' AND "referenca_vrsta" = 'igrac')
    OR ("tip_ishoda" = 'istekao_ili_neuspjesan')
  ),
  CONSTRAINT "chk_autentikacijski_handoff_inicijalna_sesija" CHECK (
    (
      "inicijalna_sesija_vrsta" IS NULL
      AND "inicijalna_sesija_id" IS NULL
      AND "inicijalni_igrac_id" IS NULL
    )
    OR (
      "inicijalna_sesija_vrsta" IN ('gost', 'registriran')
      AND "inicijalna_sesija_id" IS NOT NULL
      AND "inicijalni_igrac_id" IS NOT NULL
    )
  ),
  CONSTRAINT "fk_autentikacijski_handoff_sesija" FOREIGN KEY ("sesija_id") REFERENCES "sesije"("id") ON DELETE SET NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_autentikacijski_handoff_istice" ON "autentikacijski_handoff" ("istice");
