-- Jedna tablica za sve zvjezdice iz ankete. Prosjek javne ocjene čita se odavde.

CREATE TABLE "ocjene_recenzija" (
  "id" integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "povratna_id" integer NOT NULL,
  "kategorija" text NOT NULL,
  "ocjena" smallint NOT NULL,
  CONSTRAINT "ocjene_recenzija_povratna_id_fk"
    FOREIGN KEY ("povratna_id") REFERENCES "public"."povratne_informacije"("id") ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "ocjene_recenzija_povratna_kategorija" UNIQUE ("povratna_id", "kategorija"),
  CONSTRAINT "chk_ocjene_recenzija_kategorija"
    CHECK ("kategorija" IN ('pravila', 'rjecnik', 'vrijeme_poteza', 'snalazenje_u_aplikaciji', 'brzina_ucitavanja', 'gamifikacija')),
  CONSTRAINT "chk_ocjene_recenzija_ocjena"
    CHECK ("ocjena" BETWEEN 1 AND 5)
);
--> statement-breakpoint
CREATE INDEX "idx_ocjene_recenzija_povratna" ON "ocjene_recenzija" ("povratna_id");
--> statement-breakpoint
INSERT INTO "ocjene_recenzija" ("povratna_id", "kategorija", "ocjena")
SELECT "id", 'pravila', "pravila" FROM "povratne_informacije" WHERE "pravila" IS NOT NULL
UNION ALL
SELECT "id", 'rjecnik', "rjecnik" FROM "povratne_informacije" WHERE "rjecnik" IS NOT NULL
UNION ALL
SELECT "id", 'vrijeme_poteza', "vrijeme_poteza" FROM "povratne_informacije" WHERE "vrijeme_poteza" IS NOT NULL
UNION ALL
SELECT "id", 'snalazenje_u_aplikaciji', "snalazenje_u_aplikaciji" FROM "povratne_informacije" WHERE "snalazenje_u_aplikaciji" IS NOT NULL
UNION ALL
SELECT "id", 'brzina_ucitavanja', "brzina_ucitavanja" FROM "povratne_informacije" WHERE "brzina_ucitavanja" IS NOT NULL
UNION ALL
SELECT "id", 'gamifikacija', "gamifikacija" FROM "povratne_informacije" WHERE "gamifikacija" IS NOT NULL;
