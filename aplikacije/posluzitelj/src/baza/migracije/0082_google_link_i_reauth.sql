-- Aditivni C04 temelji za auth kontinuitet, atomarni Google link i recent reauth.
-- Postojeće 0080/0081 nisu izmijenjene.

ALTER TABLE "registracije_na_cekanju"
  ADD COLUMN "email_limit_hash" text;
--> statement-breakpoint
CREATE INDEX "idx_registracije_na_cekanju_email_limit_hash"
  ON "registracije_na_cekanju" USING btree ("email_limit_hash");
--> statement-breakpoint
ALTER TABLE "sesije"
  ADD COLUMN "google_reauth_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "autentikacijski_handoff"
  ADD COLUMN "google_provider_subject" text,
  ADD COLUMN "google_email" text,
  ADD COLUMN "google_email_potvrdjen" boolean,
  ADD COLUMN "google_auth_time_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "autentikacijski_handoff"
  ADD CONSTRAINT "chk_autentikacijski_handoff_google_link"
  CHECK (
    (
      "google_provider_subject" IS NULL
      AND "google_email" IS NULL
      AND "google_email_potvrdjen" IS NULL
      AND "google_auth_time_at" IS NULL
    )
    OR (
      "tip_ishoda" = 'potrebno_povezivanje'
      AND "google_provider_subject" IS NOT NULL
      AND "google_email" IS NOT NULL
      AND "google_email_potvrdjen" = TRUE
      AND "google_auth_time_at" IS NOT NULL
    )
  );
