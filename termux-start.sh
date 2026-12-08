#!/data/data/com.termux/files/usr/bin/bash
# GrowVault V2 — One-Command Termux / Linux Launcher
# Usage: bash termux-start.sh

set -euo pipefail

echo "=== GrowVault V2 Server Setup ==="

if ! command -v node >/dev/null 2>&1; then
  echo "[!] Node.js belum terpasang."
  if command -v pkg >/dev/null 2>&1; then
    echo "[*] Menginstal nodejs-lts di Termux..."
    pkg update -y && pkg install -y nodejs-lts
  else
    echo "Silakan instal Node.js LTS (v20+) terlebih dahulu."
    exit 1
  fi
fi

# Create secure .env if not present (0600 permissions, random local SESSION_SECRET)
if [ ! -f ".env" ]; then
  echo "[*] Membuat file .env lokal..."
  SECRET=$(node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))")
  cat > .env <<EOF
PORT=3000
NODE_ENV=production
OWNER_USERNAME=raihanvgt
OWNER_PASSWORD=
SESSION_SECRET=${SECRET}
DATA_DIR=./data
EOF
  chmod 600 .env
  echo "[+] .env dibuat (permission 600). Kamu bisa klaim password Owner langsung di menu Keamanan [K] atau isi OWNER_PASSWORD di .env."
fi

if [ ! -d "node_modules" ]; then
  echo "[*] Menginstal dependensi npm..."
  npm install
fi

echo "[*] Membangun bundle produksi (dist/)..."
npm run build

PORT_VAL=$(grep -E '^PORT=' .env | head -n1 | cut -d'=' -f2 || echo "3000")
PORT_VAL=${PORT_VAL:-3000}

echo "[+] Menjalankan GrowVault V2 di http://127.0.0.1:${PORT_VAL}"
echo "    (Tips Termux: jalankan 'termux-wake-lock' agar server tidak tidur saat layar mati)"
NODE_ENV=production exec npx tsx server.ts
