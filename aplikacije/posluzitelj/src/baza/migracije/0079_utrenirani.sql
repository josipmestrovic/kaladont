-- #194: Utrenirani — maska i broj različitih težina Treninga s pobjedom.
ALTER TABLE "napredak_dostignuca_igraca"
  ADD COLUMN IF NOT EXISTS "trening_tezine_maska" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "napredak_dostignuca_igraca"
  ADD COLUMN IF NOT EXISTS "trening_tezine_pobjede" integer DEFAULT 0 NOT NULL;
