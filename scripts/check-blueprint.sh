#!/usr/bin/env bash
set -euo pipefail

exec "$(dirname "$0")/check-database.sh" blueprint
