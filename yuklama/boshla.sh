#!/bin/sh
# Kerakli kutubxonani o'rnatadi (faqat birinchi marta) va yuklama.py ni ishga tushiradi. Argumentlar: --help
set -e
cd "$(dirname "$0")"
if [ ! -x .venv/bin/python ] || [ requirements.txt -nt .venv/.tayyor ]; then
    python3 -m venv .venv
    .venv/bin/pip install -q -r requirements.txt
    touch .venv/.tayyor
fi
exec .venv/bin/python yuklama.py "$@"
