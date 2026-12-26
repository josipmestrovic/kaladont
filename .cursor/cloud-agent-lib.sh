#!/usr/bin/env bash
# Zajedničke pomoćne funkcije za Cloud Agent setup. Sourceati iz ostalih skripti.

# Isti prag kao produkcijski `provjeri-rjecnik`: puni hrLex, ne djelomični uvoz.
KALADONT_PRAG_RIJECI=1000000
KALADONT_DEV_URL='postgresql://kaladont:kaladont@127.0.0.1:5432/kaladont_dev'
KALADONT_CI_URL='postgresql://kaladont_ci_local:kaladont_ci_local@127.0.0.1:5432/postgres'

udi_u_korijen_repozitorija() {
  if [ -d /agent/repos/kaladont/.git ]; then
    cd /agent/repos/kaladont
  elif [ -d /workspace/.git ]; then
    cd /workspace
  else
    local korijen=""
    if korijen="$(git rev-parse --show-toplevel 2>/dev/null)"; then
      if [ -d "$korijen/.git" ]; then
        cd "$korijen"
        return 0
      fi
    fi
    echo "Kaladont checkout nije pronađen." >&2
    exit 1
  fi
}

pokreni_postgresql() {
  sudo service postgresql start
}

cekaj_postgresql() {
  local pokusaj
  for pokusaj in $(seq 1 15); do
    if pg_isready -h 127.0.0.1 -p 5432 >/dev/null 2>&1; then
      echo "PostgreSQL je spreman (pokušaj ${pokusaj}/15)."
      return 0
    fi
    echo "Čekam PostgreSQL (${pokusaj}/15)..."
    sleep 2
  done
  echo "PostgreSQL nije postao spreman unutar 30 s." >&2
  pg_isready -h 127.0.0.1 -p 5432 >&2
  exit 1
}

osiguraj_postgres_uloge_i_bazu() {
  sudo -u postgres psql -v ON_ERROR_STOP=1 <<'SQL'
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kaladont') THEN
    CREATE ROLE kaladont LOGIN PASSWORD 'kaladont';
  ELSE
    ALTER ROLE kaladont WITH LOGIN PASSWORD 'kaladont';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kaladont_ci_local') THEN
    CREATE ROLE kaladont_ci_local LOGIN CREATEDB PASSWORD 'kaladont_ci_local';
  ELSE
    ALTER ROLE kaladont_ci_local WITH LOGIN CREATEDB PASSWORD 'kaladont_ci_local';
  END IF;
END
$$;

GRANT CONNECT ON DATABASE postgres TO kaladont_ci_local;
SQL

  local postoji
  postoji="$(sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname = 'kaladont_dev'")"
  if [ "$postoji" != "1" ]; then
    sudo -u postgres createdb -O kaladont kaladont_dev
  else
    sudo -u postgres psql -v ON_ERROR_STOP=1 -c "ALTER DATABASE kaladont_dev OWNER TO kaladont;"
  fi

  sudo -u postgres psql -v ON_ERROR_STOP=1 -d kaladont_dev <<'SQL'
GRANT ALL ON DATABASE kaladont_dev TO kaladont;
GRANT ALL ON SCHEMA public TO kaladont;
ALTER SCHEMA public OWNER TO kaladont;
SQL
}

osiguraj_lokalne_env_datoteke() {
  if [ ! -f .env ]; then
    cp .env.primjer .env
    echo "Stvoren dummy .env iz .env.primjer."
  fi
  if [ ! -f .env.ci-local ]; then
    cat > .env.ci-local <<EOF
# Lokalna Cloud Agent CI konfiguracija. Dummy vrijednosti, samo loopback.
KALADONT_CI_DB_URL=${KALADONT_CI_URL}
EOF
    echo "Stvoren dummy .env.ci-local."
  fi
}

broj_rijeci_u_dev_bazi() {
  PGPASSWORD=kaladont psql -h 127.0.0.1 -U kaladont -d kaladont_dev -tAc 'SELECT count(*) FROM rijeci'
}

primijeni_migracije_dev() {
  pnpm --filter posluzitelj migracije
}

uvezi_hrlex_ako_treba() {
  local broj
  broj="$(broj_rijeci_u_dev_bazi)"
  if [ "$broj" -ge "$KALADONT_PRAG_RIJECI" ]; then
    echo "Rječnik već ima ${broj} riječi (prag ${KALADONT_PRAG_RIJECI}); uvoz se preskače."
    return 0
  fi

  echo "Rječnik ima ${broj} riječi; pokrećem hrLex uvoz."
  local pocetak kraj trajanje
  pocetak="$(date +%s)"
  pnpm --filter uvoz-rjecnika start
  kraj="$(date +%s)"
  trajanje="$((kraj - pocetak))"
  echo "hrLex uvoz trajao ${trajanje} s."

  broj="$(broj_rijeci_u_dev_bazi)"
  if [ "$broj" -lt "$KALADONT_PRAG_RIJECI" ]; then
    echo "Nakon hrLex uvoza očekivano >= ${KALADONT_PRAG_RIJECI} riječi, dobiveno ${broj}." >&2
    exit 1
  fi
  echo "hrLex uvoz potvrđen: ${broj} riječi."
}

osiguraj_bot_seed() {
  pnpm --filter posluzitelj seed-botova -- --broj=40
  pnpm --filter posluzitelj seed-bot-poolova
}
