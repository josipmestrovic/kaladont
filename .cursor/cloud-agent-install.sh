#!/usr/bin/env bash
set -euo pipefail

KORIJEN_SKRIPTE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=cloud-agent-lib.sh
source "${KORIJEN_SKRIPTE}/cloud-agent-lib.sh"

udi_u_korijen_repozitorija

if ! command -v pnpm >/dev/null 2>&1; then
  corepack enable
fi
corepack prepare pnpm@9.15.9 --activate

pnpm_verzija="$(pnpm -v)"
if [ "$pnpm_verzija" != "9.15.9" ]; then
  echo "Očekivan pnpm 9.15.9, dobiveno: ${pnpm_verzija}" >&2
  exit 1
fi

node_major="$(node -p 'process.versions.node.split(".")[0]')"
if [ "$node_major" -lt 22 ]; then
  echo "Očekivan Node >= 22, dobiveno: $(node -v)" >&2
  exit 1
fi

pnpm install --frozen-lockfile
pnpm --filter zajednicko build

sudo --preserve-env=PATH env PATH="$PATH" pnpm exec playwright install-deps chromium webkit
pnpm exec playwright install chromium webkit

pokreni_postgresql
cekaj_postgresql
osiguraj_postgres_uloge_i_bazu
osiguraj_lokalne_env_datoteke
primijeni_migracije_dev
uvezi_hrlex_ako_treba
osiguraj_bot_seed

broj="$(broj_rijeci_u_dev_bazi)"
if [ "$broj" -lt "$KALADONT_PRAG_RIJECI" ]; then
  echo "kaladont_dev mora imati >= ${KALADONT_PRAG_RIJECI} riječi, dobiveno ${broj}." >&2
  exit 1
fi

sudo service postgresql stop
echo "Cloud Agent install gotov (${broj} riječi u kaladont_dev)."
