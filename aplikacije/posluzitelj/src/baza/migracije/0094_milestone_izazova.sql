-- Milestone nagrade Izazova (15/30/45/60 jedinstvenih aktivnih završetaka).
-- GET /izazovi ostaje read-only; dodjela ide ovdje (backfill) i na settlementu.

CREATE TABLE "nagrade_milestone_izazova" (
	"igrac_id" uuid NOT NULL,
	"prag" integer NOT NULL,
	"nominal_xp" integer NOT NULL,
	"awarded_xp" integer NOT NULL,
	"dodijeljeno_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "nagrade_milestone_izazova_pkey" PRIMARY KEY("igrac_id","prag"),
	CONSTRAINT "chk_nagrade_milestone_izazova_prag" CHECK ("prag" IN (15, 30, 45, 60)),
	CONSTRAINT "chk_nagrade_milestone_izazova_xp" CHECK ("nominal_xp" >= 0 AND "awarded_xp" >= 0 AND "awarded_xp" <= "nominal_xp")
);--> statement-breakpoint
ALTER TABLE "nagrade_milestone_izazova" ADD CONSTRAINT "nagrade_milestone_izazova_igrac_id_igraci_id_fk" FOREIGN KEY ("igrac_id") REFERENCES "public"."igraci"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_nagrade_milestone_izazova_prag" ON "nagrade_milestone_izazova" USING btree ("prag");--> statement-breakpoint
-- Jednokratni idempotentni backfill za postojeće igrače s >= 15 aktivnih završetaka.
WITH broj AS (
	SELECT z.igrac_id, count(*)::integer AS n
	FROM zavrseci_izazova z
	WHERE z.challenge_id LIKE 'IZ-L%'
	GROUP BY z.igrac_id
),
kandidati AS (
	SELECT b.igrac_id, p.prag, p.nominal_xp
	FROM broj b
	CROSS JOIN (VALUES (15, 250), (30, 600), (45, 1200), (60, 2500)) AS p(prag, nominal_xp)
	WHERE b.n >= p.prag
),
redoslijed AS (
	SELECT
		k.igrac_id,
		k.prag,
		k.nominal_xp,
		i.iskustvo_ukupno,
		sum(k.nominal_xp) OVER (PARTITION BY k.igrac_id ORDER BY k.prag) AS kumulativ
	FROM kandidati k
	INNER JOIN igraci i ON i.id = k.igrac_id
	WHERE i.upravljac = 'covjek' AND i.obrisan_at IS NULL
),
dodjela AS (
	SELECT
		igrac_id,
		prag,
		nominal_xp,
		GREATEST(0, LEAST(nominal_xp, 284975 - iskustvo_ukupno - (kumulativ - nominal_xp)))::integer AS awarded_xp
	FROM redoslijed
),
umetnuto AS (
	INSERT INTO nagrade_milestone_izazova (igrac_id, prag, nominal_xp, awarded_xp)
	SELECT igrac_id, prag, nominal_xp, awarded_xp FROM dodjela
	ON CONFLICT DO NOTHING
	RETURNING igrac_id, awarded_xp
)
UPDATE igraci i
SET iskustvo_ukupno = LEAST(i.iskustvo_ukupno + s.zbroj, 284975)
FROM (
	SELECT igrac_id, sum(awarded_xp)::integer AS zbroj
	FROM umetnuto
	GROUP BY igrac_id
) s
WHERE i.id = s.igrac_id;
