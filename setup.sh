#!/usr/bin/env bash
# ── ENER·F2 Intelligence Dashboard — One-Command Setup (Mac / Linux) ─────────
# Usage: chmod +x setup.sh && ./setup.sh

set -euo pipefail

clear

echo ""
echo "  ╔══════════════════════════════════════════════════════════╗"
echo "  ║     ENER·F2 Intelligence Dashboard — Setup Script        ║"
echo "  ╚══════════════════════════════════════════════════════════╝"
echo ""

# ── 1. Check Node.js ──────────────────────────────────────────────────────────
if ! command -v node &>/dev/null; then
  echo "  ❌  Node.js is not installed."
  echo ""
  echo "  Please do the following:"
  echo "   1. Open your browser and go to: https://nodejs.org"
  echo "   2. Click the big green 'LTS' download button"
  echo "   3. Run the installer"
  echo "   4. Close and reopen this terminal"
  echo "   5. Run this script again:  ./setup.sh"
  echo ""
  exit 1
fi

NODE_MAJOR=$(node -e "console.log(parseInt(process.version.slice(1)))")
if [ "${NODE_MAJOR}" -lt 18 ]; then
  echo "  ❌  Node.js 18 or higher is required."
  echo "  You currently have: $(node --version)"
  echo "  Please update at: https://nodejs.org"
  echo ""
  exit 1
fi

echo "  ✓  Node.js $(node --version) detected"
echo ""

# ── 2. Install npm dependencies ───────────────────────────────────────────────
echo "  Installing dependencies (this may take a minute)..."
npm install --loglevel=error 2>/dev/null || npm install --loglevel=warn
echo "  ✓  Dependencies installed"
echo ""

# ── 3. Hand off to the cross-platform Node.js setup script ───────────────────
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
node "${SCRIPT_DIR}/scripts/setup-interactive.js"
