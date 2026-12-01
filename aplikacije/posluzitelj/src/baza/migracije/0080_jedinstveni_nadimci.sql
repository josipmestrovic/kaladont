-- C01 / #205: jedinstveni nadimci aktivnih registriranih ljudi i admina (case-insensitive kanon).
-- Gosti, soft-delete i botovi nisu u partial UNIQUE; bot rezervacije rješava aplikacijski servis + sanacija.
-- Prije unique indeksa: deterministička sanacija kanonskih ljudskih duplikata (najstariji zadržava original).
-- Mapiranje stari→novi ide u migracija_nadimak_sanacija_0080 (oporavak); XP/rang/povijest/sesije/email/ID se ne diraju.

CREATE TABLE IF NOT EXISTS "migracija_nadimak_sanacija_0080" (
  "igrac_id" uuid PRIMARY KEY REFERENCES "igraci"("id") ON DELETE CASCADE,
  "stari_nadimak" text NOT NULL,
  "novi_nadimak" text NOT NULL,
  "saniran_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
DO $$
DECLARE
  r record;
  kandidat text;
  sufiks text;
  n integer;
  max_osnova integer;
  osnova text;
  kanonski_kandidat text;
BEGIN
  -- Spriječi konkurentne upise starih klijenata tijekom sanacije + kasnijeg unique indeksa.
  LOCK TABLE igraci IN SHARE ROW EXCLUSIVE MODE;

  CREATE TEMP TABLE tmp_rezervirani_botovi (
    kanonski text PRIMARY KEY
  ) ON COMMIT DROP;

  INSERT INTO tmp_rezervirani_botovi (kanonski)
  SELECT translate(v.nadimak, 'ABCDEFGHIJKLMNOPQRSTUVWXYZČĆĐŠŽ', 'abcdefghijklmnopqrstuvwxyzčćđšž')
  FROM (VALUES
    ('BOTINA'),
    ('BOTINI'),
    ('BOTANIČAR'),
    ('BOTOKSIĆ'),
    ('BOTULIZAM'),
    ('BOTULJAK'),
    ('BOTIVACIJA'),
    ('BOTENCIJAL'),
    ('BOTENTAN'),
    ('BOTERAPIJA'),
    ('BOTOPIJA'),
    ('BOTEMATIKA'),
    ('BOTETIKA'),
    ('BOTOVNIK'),
    ('BOTOLOG'),
    ('BOTOPED'),
    ('BOTOGRAF'),
    ('BOTOGENIČAN'),
    ('BOTOKRAT'),
    ('BOTONOMIJA'),
    ('BOTOMAT'),
    ('BOTOMANIJA'),
    ('BOTOTRES'),
    ('BOTOKALIPSA'),
    ('BOTNADO'),
    ('BOTENSTEIN'),
    ('BOTREBA'),
    ('BOTVRDA'),
    ('BOTROŠAČ'),
    ('BOTRAGA'),
    ('BOTKAZ'),
    ('BOTICAJ'),
    ('BOTDSJETNIK'),
    ('BOTOVNICA'),
    ('SABOTER'),
    ('SUBOTA'),
    ('BOTONJA'),
    ('BOTARA'),
    ('BOTARELLA'),
    ('BOTATOUILLE'),
    ('BOTERDAM'),
    ('BOTODROM'),
    ('BOTOSLAV'),
    ('BOTOMIR'),
    ('BOTOLJUB'),
    ('KALABOT'),
    ('BOTZILLA'),
    ('BOTIVZAUBOJSTVO')
  ) AS v(nadimak);

  CREATE TEMP TABLE tmp_zauzeti_nadimci (
    kanonski text PRIMARY KEY
  ) ON COMMIT DROP;

  INSERT INTO tmp_zauzeti_nadimci (kanonski)
  SELECT DISTINCT translate(i.nadimak, 'ABCDEFGHIJKLMNOPQRSTUVWXYZČĆĐŠŽ', 'abcdefghijklmnopqrstuvwxyzčćđšž')
  FROM igraci i
  LEFT JOIN botovi b ON b.igrac_id = i.id
  WHERE (
      i.upravljac = 'covjek'
      AND i.vrsta IN ('registriran', 'admin')
      AND i.obrisan_at IS NULL
    )
    OR (
      i.upravljac = 'bot'
      AND b.tip = 'imenovani'
    )
  ON CONFLICT DO NOTHING;

  INSERT INTO tmp_zauzeti_nadimci (kanonski)
  SELECT kanonski FROM tmp_rezervirani_botovi
  ON CONFLICT DO NOTHING;

  FOR r IN
    WITH aktivni AS (
      SELECT
        id,
        nadimak,
        registriran_at,
        stvoren,
        translate(nadimak, 'ABCDEFGHIJKLMNOPQRSTUVWXYZČĆĐŠŽ', 'abcdefghijklmnopqrstuvwxyzčćđšž') AS kanonski
      FROM igraci
      WHERE upravljac = 'covjek'
        AND vrsta IN ('registriran', 'admin')
        AND obrisan_at IS NULL
    ),
    rangirani AS (
      SELECT
        aktivni.*,
        row_number() OVER (
          PARTITION BY kanonski
          ORDER BY coalesce(registriran_at, stvoren) ASC, stvoren ASC, id ASC
        ) AS rn,
        count(*) OVER (PARTITION BY kanonski) AS broj_u_grupi
      FROM aktivni
    )
    SELECT id, nadimak, kanonski, rn
    FROM rangirani
    WHERE broj_u_grupi > 1
      AND rn > 1
    ORDER BY kanonski ASC, rn ASC
  LOOP
    n := 1;
    LOOP
      sufiks := '_' || n::text;
      max_osnova := 12 - char_length(sufiks);
      IF max_osnova < 1 THEN
        RAISE EXCEPTION 'Sufiks % ne stane u maksimalnu duljinu nadimka za %', sufiks, r.id;
      END IF;
      osnova := left(r.nadimak, max_osnova);
      kandidat := osnova || sufiks;
      kanonski_kandidat := translate(kandidat, 'ABCDEFGHIJKLMNOPQRSTUVWXYZČĆĐŠŽ', 'abcdefghijklmnopqrstuvwxyzčćđšž');
      IF NOT EXISTS (
        SELECT 1 FROM tmp_zauzeti_nadimci z WHERE z.kanonski = kanonski_kandidat
      ) THEN
        EXIT;
      END IF;
      n := n + 1;
      IF n > 10000 THEN
        RAISE EXCEPTION 'Nema slobodnog sufiksa za nadimak % (igrac %)', r.nadimak, r.id;
      END IF;
    END LOOP;

    UPDATE igraci
    SET nadimak = kandidat
    WHERE id = r.id;

    INSERT INTO migracija_nadimak_sanacija_0080 (igrac_id, stari_nadimak, novi_nadimak)
    VALUES (r.id, r.nadimak, kandidat)
    ON CONFLICT (igrac_id) DO UPDATE
      SET stari_nadimak = EXCLUDED.stari_nadimak,
          novi_nadimak = EXCLUDED.novi_nadimak,
          saniran_at = now();

    INSERT INTO tmp_zauzeti_nadimci (kanonski)
    VALUES (kanonski_kandidat)
    ON CONFLICT DO NOTHING;
  END LOOP;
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
