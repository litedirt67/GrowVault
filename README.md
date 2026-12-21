# GrowVault

Game sandbox 2D bergaya **Growtopia** dengan struktur folder aset blok terorganisir, manajemen **Inventory & Vault Storage**, integrasi **Firebase Firestore & Google Auth** real-time, **enkripsi password `scrypt`**, **proteksi brute force progresif**, **API rate limiting**, serta sistem **Role (RBAC) & Slash Command**. Siap di-push ke **GitHub** dan dijalankan di **Termux (Android)**.

## Struktur Folder Utama

```text
├── server.ts                          # Express + Vite full-stack server (Termux & Cloud ready)
├── firebase-applet-config.json        # Konfigurasi Firebase
├── firebase-blueprint.json            # Blueprint skema koleksi Firestore
├── firestore.rules                    # Security Rules Firestore (Eight Pillars)
├── security_spec.md                   # Spesifikasi keamanan & daftar uji Dirty Dozen
├── .env.example                       # Template environment variable server
└── src/
    ├── assets/
    │   ├── blocks/
    │   │   ├── index.ts               # Registry O(1), manifest folder, & resep Splice
    │   │   ├── terrain/               # Dirt, Grass, Cave Rock, Bedrock, Sand, Snow, Obsidian, Mud
    │   │   ├── buildings/             # Wood, Brick, Castle Stone, Glass, Checker, Steel, Doors, Sign, Display Box
    │   │   ├── locks/                 # Small Lock, Big Lock, Huge Lock, World Lock, Diamond Lock
    │   │   ├── nature/                # Platform, Leaves, Gem Sapling, Mushroom, Lava, Crystal Ore, Water, Bumper
    │   │   └── backgrounds/           # Cave BG, Cedar Wall, Brick Wall, Cloud Wallpaper, Castle Wall, Starry Wall
    │   ├── sprites/blockSpriteCache.ts # Offscreen pixel-art sprite cache 16×16
    │   └── audio/soundEngine.ts       # Web Audio API sound effects
    ├── server/
    │   ├── security/
    │   │   ├── crypto.ts              # Hashing password scrypt + HMAC-SHA256 bearer token
    │   │   ├── bruteForce.ts          # Lockout progresif per akun & IP
    │   │   └── rateLimiter.ts         # Sliding-window API rate limiter (X-RateLimit-*)
    │   ├── store/accountStore.ts      # Penyimpanan hash akun terenkripsi & path-confined
    │   └── routes/apiRouter.ts        # Endpoint /api/auth/*, /api/security/*, /api/roles/*
    ├── game/                          # Physics, RLE World Generator, Inventory, RBAC, Commands, Engine
    ├── firebase/                      # SDK init, structured error handler, debounced sync service
    └── components/                    # TitleOverlay, HudOverlay, Inventory, AssetExplorer, Worlds, AuthSecurity
```

## Push ke GitHub

Pastikan `.env` dan folder `data/` **tidak** ter-commit (sudah tercantum di `.gitignore`):

```bash
git init
git add .
git commit -m "GrowVault V3.7 sandbox with wearables, action menu & Termux open world"
git branch -M main
git remote add origin https://github.com/litedirt67/GrowVault.git
git push -u origin main
```

**Official GitHub Repository**: `https://github.com/litedirt67/GrowVault`

## Pembaruan V3.7

- **41 Item Gear & Wearables (7 Slot Growtopia)**: Pakai langsung **Fishing Rod** (*Wooden, Golden, Mythic Astral*), **Senjata & Tool** (*Diamond Pickaxe, GrowSaber Emerald, Flame Katana, Thunder Wand, Celestial Scythe*), **Pakaian / Armor** (*Classic Tunic, Emerald Robe, Shadow Ninja Gi, Royal Golden Armor, Cosmic Nebula Coat*), **Sepatu** (*Leather Boots, Air Robinsons, Cyan Runners, Flame Greaves, Angelic Slippers*), **Topi / Helm** (*Straw Hat, Viking Helm, Wizard Hat, Cyber Visor, Devil Horns, Royal Crown*), **Rambut** (*Spiky, Messy Anime, Sakura Bob, Frost Punk, Flowing Gold, Inferno*), **Wing / Sayap** (*Angel, Golden, Emerald Halo, Demon Bat, Phoenix Flame, Crystal Dragon, Rainbow*), dan **Ances** (*Seed of Life, Totem of Wisdom, Lens of Riches, Tesseract*).
- **Efek Dramatis Gear & Mancing**: Pilar cahaya vertikal saat mengenakan gear, shockwave ring bertingkat, screen flash, fanfare Web Audio per rarity, busur tebasan senjata saat memukul blok, jejak partikel sayap/sepatu/ances/rambut api, serta bonus stat nyata (*Fishing Luck, Break Power, +% Gems, Jump, Speed, HP Regen*).
- **Growtopia Action Menu (`[ESC]` / `[P]`)**: Dialog sky-blue dengan tombol lengkap **Respawn**, **Options / Settings** (Suara, Minimap, Kontrol Sentuh `Auto/Aktif/Mati`, Efek Dramatis `Ringan/Normal/Maksimal`, Zoom Kamera), **Get a GrowID (Create GrowID)**, **Exit World**, dan **Back to Game (Close)** + pintasan *Simpan, Gear, Termux,* dan *Title*.
- **Tab `Gear` di Inventory Tarik + Slash Command**: Ganti gear langsung dari tas tarik `[I]` → tab **Gear**, buka Wardrobe lengkap via `/gear` (`/wardrobe`), dan Dev/Admin dapat membuka semua item via `/givegear all`.
- **Mode Open World Termux (LAN & Publik)**: `termux-start.sh` kini otomatis mengaktifkan `termux-wake-lock`, menampilkan IP LAN Wi-Fi/Hotspot, dan mendukung flag `--public` (Cloudflare Tunnel gratis).

## Pembaruan V3.6

- **Display Box & Mannequin Showcase**: Pajang, tukar, atau ambil item dari tas ke Display Box (`#19`) dan Mannequin (`#96`, `#145`) menggunakan Wrench `[E]`. Item melayang berkilau sesuai rarity di atas blok dan otomatis jatuh aman saat kotak dihancurkan.
- **Sistem Mancing + Efek Dramatis per Rarity**: Aktifkan pancingan `[R]` (atau `/fish` / Tackle Box `#143`), lempar ke blok Air (`#36`), lalu tarik saat muncul `! TARIK !`. Fanfare audio, screen flash, shockwave ring, partikel, hitstop, dan banner tangkapan meningkat dramatis dari *Common → Uncommon → Rare → Epic → Legendary → Mythic*.
- **Sistem HP, Mati & Respawn**: Pemain memiliki 100 HP (3 hati) yang berkurang saat terkena Lava (`#34`), Death Spikes (`#116`), atau jatuh ke jurang (juga tersedia `/kill`). Saat 0 HP, muncul efek kematian & hitung mundur respawn otomatis ke Main Door dengan perisai singkat.
- **Inventory Tarik Bergaya Growtopia**: Pegangan tas `▲ Tas` mendukung geser/drag vertikal (setengah layar, layar penuh, atau tutup) dan 2× ketuk untuk langsung pakai item, lengkap dengan border & cahaya rarity.
- **290 Blok & Seed + Proteksi Lock**: Seluruh 140 blok non-lock memiliki seed masing-masing, hanya Dev (`owner`/`admin`) & Mod yang bisa menghancurkan Bedrock/Main Door, dan hanya Dev yang bisa memasang banyak World Lock di satu world.

## Pembaruan V2

- **45 Blok Pixel-Art (5 Folder)**: Tambahan *Vending Machine, Chandelier (farmable), Treasure Chest, Torch Sconce, Golden Trophy, Blue Gem Lock (BGL), Weather Machine,* dan *Warp Portal* + resep Splice baru (termasuk `DL → BGL`).
- **World Preset Baru**: `BUYWL` (pasar trade sunset) dan `CAVE` (tambang kristal malam), ditambah `START` yang diperkaya.
- **Farming, Toko Gem & Kosmetik**: Pertumbuhan live *Gem Sapling* (18 detik `benih → tunas → matang`), combo break bonus gem, **Toko Gem** (`/shop`), konverter instan `WL ↔ DL ↔ BGL` (`/dl`, `/bgl`), serta warna baju & sayap/halo avatar.
- **Minimap & Backup RLE**: Minimap live sudut kanan (`[N]` / `/map`), Wrench interaktif (`[E]`), dan ekspor/impor backup `.gvworld.json` tervalidasi ketat.
- **Keamanan V2**: Persistent **IP Ban/Unban** (anti self-lockout), cabut semua sesi darurat (`/kickall` & tombol panel `[K]`), meteran kekuatan password live, serta filter log audit.

## Menjalankan Server di Termux (Android) — Open World

### A. Mode Lokal & Open World Wi-Fi / Hotspot (LAN)

```bash
pkg update && pkg upgrade -y
pkg install nodejs-lts git -y

git clone https://github.com/litedirt67/GrowVault.git
cd GrowVault
termux-wake-lock
bash termux-start.sh
```

Server otomatis berjalan pada **`0.0.0.0:3000`**. Script `termux-start.sh` membuat `.env` aman (`chmod 600` + `SESSION_SECRET` acak), memasang dependensi, build produksi, dan mencetak dua alamat:
- **HP sendiri**: `http://localhost:3000`
- **Teman satu Wi-Fi / Hotspot**: `http://192.168.x.x:3000` (langsung tampil di terminal Termux!)

### B. Mode Open World Publik Internet (Cloudflare Tunnel — Gratis, Tanpa Port-Forwarding)

Agar teman di luar Wi-Fi / beda kota bisa ikut masuk:

```bash
pkg install cloudflared tmux -y

# Cara 1: Otomatis dalam 1 perintah
bash termux-start.sh --public

# Cara 2: Pakai tmux di background agar tetap online saat Termux diminimize
tmux new -s growvault "bash termux-start.sh"
# Tekan Ctrl+B lalu D, kemudian jalankan:
cloudflared tunnel --url http://localhost:3000
```

Salin link **`https://xxxx.trycloudflare.com`** yang muncul dan bagikan ke temanmu!
- Semua world yang disimpan ke **Firebase Firestore** otomatis tersinkron real-time.
- Untuk akun lintas jaringan langsung tanpa setting tambahan, gunakan **Create GrowID** (menu `[ESC]` → *Get a GrowID*). Jika ingin memakai **Login Google** pada domain tunnel baru, tambahkan domainnya di *Firebase Console → Authentication → Settings → Authorized domains*.
- Kontrol sentuh D-Pad muncul otomatis di layar ponsel (bisa diubah di `[ESC]` → *Options / Settings*).

## Keamanan & Firebase Rules

- **Akun Owner Eksklusif**: Saat pertama dijalankan (jika `OWNER_PASSWORD` belum diisi di `.env`), buka menu **Keamanan `[K]`** lalu klaim akun Owner sekali saja. Setelah diklaim, orang lain tidak dapat mengklaim ulang atau login tanpa password.
- **Sesi Tunggal**: Fitur *Kunci Sesi Tunggal* langsung membatalkan token lama ketika ada login baru.
- **Brute Force & Rate Limiting**: 5x salah password mengunci percobaan secara progresif (60 detik → 30 menit). Seluruh route `/api/*` dilindungi rate limiter bertingkat (`global-api`, `auth-strict`, `write-protected`).
- **Firestore**: Login Google (`signInWithPopup`) sudah aktif otomatis. Jika ingin menambahkan Email/Password bawaan Firebase, aktifkan *Email/Password* di *Firebase Console → Authentication → Sign-in method*. Tinjau kembali `firestore.rules` sebelum membagikan aplikasi ke publik luas.

## Pengujian Otomatis

```bash
npm test            # Menjalankan unit test crypto, brute-force, rate limiter, RLE, inventory, RBAC, physics
npm run lint        # Cek tipe TypeScript
npm run lint:rules  # Audit ESLint untuk firestore.rules
```
