#!/usr/bin/env bash
cd "$(dirname "$0")"
open http://localhost:3000 >/dev/null 2>&1 &
exec ./iniciar.sh
