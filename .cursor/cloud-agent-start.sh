#!/usr/bin/env bash
set -euo pipefail

KORIJEN_SKRIPTE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=cloud-agent-lib.sh
source "${KORIJEN_SKRIPTE}/cloud-agent-lib.sh"

udi_u_korijen_repozitorija

pokreni_postgresql
cekaj_postgresql
osiguraj_postgres_uloge_i_bazu
osiguraj_lokalne_env_datoteke
primijeni_migracije_dev

broj="$(broj_rijeci_u_dev_bazi)"
echo "kaladont_dev rječnik: ${broj} riječi."
if [ "$broj" -lt "$KALADONT_PRAG_RIJECI" ]; then
  echo "Rječnik ispod praga ${KALADONT_PRAG_RIJECI}; pokrećem hrLex uvoz na bootu."
  uvezi_hrlex_ako_treba
fi
osiguraj_bot_seed

echo "Cloud Agent environment ready"
