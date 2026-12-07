#!/usr/bin/env sh
# KIB2 palaišana Linux/macOS datorā
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null 2>&1 || { echo "Node.js nav uzstādīts (vajag 22.13+): https://nodejs.org"; exit 1; }
grep -q '^ADMIN_PASSWORD_HASH=scrypt' .env 2>/dev/null || node scripts/setup.js || exit 1
exec node --disable-warning=ExperimentalWarning src/index.js
