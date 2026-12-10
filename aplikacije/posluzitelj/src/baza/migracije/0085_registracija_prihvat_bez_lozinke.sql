-- #284: email pending smije nastati bez lozinke ako je prihvat uvjeta već spremljen.
-- Stari aktivni red s lozinka_hash ostaje valjan tijekom deploya.

ALTER TABLE "registracije_na_cekanju"
  ADD COLUMN "potvrda_dob_16" boolean DEFAULT false NOT NULL,
  ADD COLUMN "uvjeti_verzija" text,
  ADD COLUMN "uvjeti_prihvaceni_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "oauth_transakcije"
  ADD COLUMN "potvrda_dob_16" boolean DEFAULT false NOT NULL,
  ADD COLUMN "uvjeti_verzija" text,
  ADD COLUMN "uvjeti_prihvaceni_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "registracije_na_cekanju" DROP CONSTRAINT "chk_registracije_na_cekanju_metoda_polja";
--> statement-breakpoint
ALTER TABLE "registracije_na_cekanju" ADD CONSTRAINT "chk_registracije_na_cekanju_metoda_polja" CHECK (
  ("status" <> 'aktivna')
  OR (
    "metoda" = 'email'
    AND "email" IS NOT NULL
    AND "provider_subject" IS NULL
    AND (
      "lozinka_hash" IS NOT NULL
      OR (
        "lozinka_hash" IS NULL
        AND "potvrda_dob_16" = true
        AND "uvjeti_prihvaceni_at" IS NOT NULL
        AND "uvjeti_verzija" IS NOT NULL
      )
    )
  )
  OR (
    "metoda" = 'google'
    AND "provider_subject" IS NOT NULL
    AND "lozinka_hash" IS NULL
  )
);
