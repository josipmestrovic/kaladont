#!/usr/bin/env bash
set -euo pipefail

# baseInstall može krenuti iz /agent ili iz checkouta; apt ne smije ovisiti o repou.
cd /tmp

sudo apt-get update
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
  ca-certificates \
  postgresql-16 \
  postgresql-client-16

verzija="$(psql --version)"
echo "$verzija"
if ! printf '%s\n' "$verzija" | grep -Eq 'PostgreSQL\) 16\.'; then
  echo "Očekivan PostgreSQL 16, dobiveno: ${verzija}" >&2
  exit 1
fi

echo "Cloud Agent baseInstall gotov."
