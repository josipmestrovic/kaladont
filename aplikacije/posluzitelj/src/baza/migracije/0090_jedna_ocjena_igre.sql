-- Jedna ocjena igre po recenziji. Stare kategorije se sažimaju u zaokruženi prosjek.

CREATE TABLE "ocjene_recenzija_nova" (
  "id" integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "povratna_id" integer NOT NULL,
  "ocjena" smallint NOT NULL,
  CONSTRAINT "ocjene_recenzija_nova_povratna_id_fk"
    FOREIGN KEY ("povratna_id") REFERENCES "public"."povratne_informacije"("id") ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "ocjene_recenzija_nova_povratna" UNIQUE ("povratna_id"),
  CONSTRAINT "chk_ocjene_recenzija_nova_ocjena" CHECK ("ocjena" BETWEEN 1 AND 5)
);
--> statement-breakpoint
INSERT INTO "ocjene_recenzija_nova" ("povratna_id", "ocjena")
SELECT "povratna_id", GREATEST(1, LEAST(5, ROUND(AVG("ocjena"))::int))
FROM "ocjene_recenzija"
GROUP BY "povratna_id";
--> statement-breakpoint
DROP TABLE "ocjene_recenzija";
--> statement-breakpoint
ALTER TABLE "ocjene_recenzija_nova" RENAME TO "ocjene_recenzija";
--> statement-breakpoint
ALTER TABLE "ocjene_recenzija" RENAME CONSTRAINT "ocjene_recenzija_nova_povratna_id_fk" TO "ocjene_recenzija_povratna_id_fk";
--> statement-breakpoint
ALTER TABLE "ocjene_recenzija" RENAME CONSTRAINT "ocjene_recenzija_nova_povratna" TO "ocjene_recenzija_povratna";
--> statement-breakpoint
ALTER TABLE "ocjene_recenzija" RENAME CONSTRAINT "chk_ocjene_recenzija_nova_ocjena" TO "chk_ocjene_recenzija_ocjena";
