-- #298: postojeći registrirani korisnici s potvrđenim emailom primaju obavijest
-- o izdanju. Svaki mail nosi trajnu one-click odjavu (List-Unsubscribe, RFC 8058)
-- i poveznicu na postavke. Novi računi ostaju opt-in (DEFAULT false).
-- `obavijesti_izdanja_privola_at` bilježi trenutak uključenja ovom migracijom.

UPDATE "igraci"
SET
  "obavijesti_izdanja" = true,
  "obavijesti_izdanja_privola_at" = now()
WHERE
  "vrsta" IN ('registriran', 'admin')
  AND "upravljac" = 'covjek'
  AND "email_potvrdjen" = true
  AND "email" IS NOT NULL
  AND "obrisan_at" IS NULL
  AND "obavijesti_izdanja" = false;
