-- Privola se skuplja na zadnjem koraku, ne pri pokretanju emaila.
-- Aktivni email pending smije postojati bez lozinke i bez spremljenog prihvata.

ALTER TABLE "registracije_na_cekanju" DROP CONSTRAINT "chk_registracije_na_cekanju_metoda_polja";
--> statement-breakpoint
ALTER TABLE "registracije_na_cekanju" ADD CONSTRAINT "chk_registracije_na_cekanju_metoda_polja" CHECK (
  ("status" <> 'aktivna')
  OR (
    "metoda" = 'email'
    AND "email" IS NOT NULL
    AND "provider_subject" IS NULL
    AND (
      "potvrda_dob_16" = false
      OR (
        "uvjeti_prihvaceni_at" IS NOT NULL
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
