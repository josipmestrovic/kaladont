-- Oznaka završetka dopune PROPN. Odluka o pokretanju gleda nju, ne broj redaka.
CREATE TABLE "oznake_uvoza" (
  "kljuc" text PRIMARY KEY NOT NULL,
  "zavrseno_u" timestamp with time zone DEFAULT now() NOT NULL
);
