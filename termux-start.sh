#!/data/data/com.termux/files/usr/bin/bash
# GrowVault V3.7 — One-Command Termux / Linux Open-World Launcher
# Usage:
#   bash termux-start.sh            -> Lokal + Open World LAN (Wi-Fi / Hotspot)
#   bash termux-start.sh --public   -> Lokal + LAN + Open World Publik (Cloudflare Tunnel)

set -euo pipefail

PUBLIC_MODE=false
for arg in "$@"; do
  if [ "$arg" = "--public" ] || [ "$arg" = "-p" ]; then
    PUBLIC_MODE=true
  fi
done

echo "=========================================="
echo "   GrowVault V3.7 Server Launcher (Termux)"
echo "   https://github.com/litedirt67/GrowVault"
echo "=========================================="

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

# Aktifkan wake-lock otomatis di Termux agar server tidak tidur saat layar mati
if command -v termux-wake-lock >/dev/null 2>&1; then
  termux-wake-lock || true
  echo "[+] termux-wake-lock aktif (server tetap hidup saat layar mati)."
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
  echo "[+] .env dibuat (permission 600). Klaim password Owner di menu Keamanan [K] atau isi OWNER_PASSWORD di .env."
fi

if [ ! -d "node_modules" ]; then
  echo "[*] Menginstal dependensi npm..."
  npm install
fi

echo "[*] Membangun bundle produksi (dist/)..."
npm run build

PORT_VAL=$(grep -E '^PORT=' .env | head -n1 | cut -d'=' -f2 || echo "3000")
PORT_VAL=${PORT_VAL:-3000}

# Deteksi IP LAN Wi-Fi / Hotspot otomatis (tanpa gagal jika interface tidak ada)
LAN_IP=$(node -e "
const os = require('node:os');
const nets = os.networkInterfaces();
for (const name of Object.keys(nets)) {
  for (const n of nets[name] || []) {
    if (n.family === 'IPv4' && !n.internal) {
      console.log(n.address);
      process.exit(0);
    }
  }
}
" 2>/dev/null || true)

echo ""
echo "[+] GrowVault V3.7 siap dijalankan (HOST=0.0.0.0)!"
echo "    - Lokal (HP ini)          : http://localhost:${PORT_VAL}"
if [ -n "${LAN_IP}" ]; then
  echo "    - Open World Wi-Fi / LAN  : http://${LAN_IP}:${PORT_VAL}"
else
  echo "    - Open World Wi-Fi / LAN  : jalankan 'ifconfig' / cek IP Wi-Fi di Pengaturan HP (port ${PORT_VAL})"
fi

if [ "$PUBLIC_MODE" = true ]; then
  if ! command -v cloudflared >/dev/null 2>&1; then
    echo "[!] 'cloudflared' belum terpasang."
    if command -v pkg >/dev/null 2>&1; then
      echo "[*] Menginstal cloudflared..."
      pkg install -y cloudflared
    else
      echo "    Instal cloudflared terlebih dahulu, atau jalankan tanpa --public."
      exit 1
    fi
  fi
  echo "    - Open World Publik       : membuka Cloudflare Quick Tunnel..."
  echo "      (Tunggu beberapa detik hingga muncul link https://xxxx.trycloudflare.com)"
  echo ""
  NODE_ENV=production npx tsx server.ts &
  SERVER_PID=$!
  trap 'kill $SERVER_PID 2>/dev/null || true' EXIT INT TERM
  sleep 2
  cloudflared tunnel --url "http://localhost:${PORT_VAL}"
else
  echo "    - Mau Open World PUBLIK?  : bash termux-start.sh --public"
  echo "      (Atau di tab baru: pkg install cloudflared && cloudflared tunnel --url http://localhost:${PORT_VAL})"
  echo ""
  NODE_ENV=production exec npx tsx server.ts
fi
