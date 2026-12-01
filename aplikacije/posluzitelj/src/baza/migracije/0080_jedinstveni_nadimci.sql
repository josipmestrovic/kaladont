-- C01 / #205: jedinstveni nadimci aktivnih registriranih ljudi i admina (case-insensitive kanon).
-- Gosti, soft-delete i botovi nisu u partial UNIQUE; bot rezervacije rješava aplikacijski servis.
-- Read-only preflight: ako postoje ljudski duplikati, migracija staje bez mutacije podataka.
DO $$ BEGIN
  IF EXISTS (
    SELECT 1
    FROM (
      SELECT 1
      FROM igraci
      WHERE upravljac = 'covjek'
        AND vrsta IN ('registriran', 'admin')
        AND obrisan_at IS NULL
      GROUP BY translate(nadimak, 'ABCDEFGHIJKLMNOPQRSTUVWXYZČĆĐŠŽ', 'abcdefghijklmnopqrstuvwxyzčćđšž')
      HAVING count(*) > 1
    ) d
  ) THEN
    RAISE EXCEPTION 'Preflight jedinstvenih nadimaka: postoje duplikati aktivnih ljudi/admina';
  END IF;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_igraci_nadimak_kanonski_aktivni_ljudi"
ON "igraci" (
  translate(
    "nadimak",
    'ABCDEFGHIJKLMNOPQRSTUVWXYZČĆĐŠŽ',
    'abcdefghijklmnopqrstuvwxyzčćđšž'
  )
)
WHERE "upravljac" = 'covjek'
  AND "vrsta" IN ('registriran', 'admin')
  AND "obrisan_at" IS NULL;
