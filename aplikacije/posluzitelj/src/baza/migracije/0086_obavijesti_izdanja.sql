-- Obavijest registriranima o novom izdanju. Zadano uključeno; odjava ne dira sigurnosne mailove.

ALTER TABLE "igraci" ADD COLUMN "obavijesti_izdanja" boolean DEFAULT true NOT NULL;
--> statement-breakpoint
CREATE TABLE "obavijesti_izdanja_poslane" (
  "oznaka" text NOT NULL,
  "igrac_id" uuid NOT NULL,
  "poslano_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "obavijesti_izdanja_poslane_igrac_id_igraci_id_fk"
    FOREIGN KEY ("igrac_id") REFERENCES "public"."igraci"("id") ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "obavijesti_izdanja_poslane_pkey" PRIMARY KEY ("oznaka", "igrac_id")
);
