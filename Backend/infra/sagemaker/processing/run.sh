#!/usr/bin/env bash
set -euo pipefail

# Log everything to run.log
exec > >(tee /opt/ml/processing/output/run.log) 2>&1

# Normalize any Windows CRLF that might have slipped into code files
sed -i 's/\r$//' /opt/ml/processing/input/code/*.py || true
sed -i 's/\r$//' /opt/ml/processing/input/code/*.sh || true

# Upgrade pip + install deps (save pip output)
python -m pip install --upgrade pip
pip install -r /opt/ml/processing/input/code/requirements.txt | tee /opt/ml/processing/output/pip.log

# Run your BE script (Chronos-2 -> Chronos-1 -> fallback is handled inside your main.py)
python /opt/ml/processing/input/code/main.py
