-- #252: „noću” više nije sistemska početna riječ. Seed u kodu više je nema;
-- runtime izvor je ova tablica, pa se briše i postojeći redak. 0059 se ne dira.
DELETE FROM "sigurne_pocetne_rijeci" WHERE "rijec" = 'noću';
