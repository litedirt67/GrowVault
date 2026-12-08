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
git commit -m "Initial GrowVault sandbox with Firebase and API security"
git branch -M main
git remote add origin https://github.com/USERNAME/growvault.git
git push -u origin main
```

## Pembaruan V2

- **45 Blok Pixel-Art (5 Folder)**: Tambahan *Vending Machine, Chandelier (farmable), Treasure Chest, Torch Sconce, Golden Trophy, Blue Gem Lock (BGL), Weather Machine,* dan *Warp Portal* + resep Splice baru (termasuk `DL → BGL`).
- **World Preset Baru**: `BUYWL` (pasar trade sunset) dan `CAVE` (tambang kristal malam), ditambah `START` yang diperkaya.
- **Farming, Toko Gem & Kosmetik**: Pertumbuhan live *Gem Sapling* (18 detik `benih → tunas → matang`), combo break bonus gem, **Toko Gem** (`/shop`), konverter instan `WL ↔ DL ↔ BGL` (`/dl`, `/bgl`), serta warna baju & sayap/halo avatar.
- **Minimap & Backup RLE**: Minimap live sudut kanan (`[N]` / `/map`), Wrench interaktif (`[E]`), dan ekspor/impor backup `.gvworld.json` tervalidasi ketat.
- **Keamanan V2**: Persistent **IP Ban/Unban** (anti self-lockout), cabut semua sesi darurat (`/kickall` & tombol panel `[K]`), meteran kekuatan password live, serta filter log audit.

## Menjalankan di Termux (Android)

```bash
pkg update && pkg upgrade -y
pkg install nodejs-lts git -y

git clone https://github.com/USERNAME/growvault.git
cd growvault
bash termux-start.sh
```

Script `termux-start.sh` otomatis membuat `.env` aman (`chmod 600` + `SESSION_SECRET` acak), memasang dependensi, build produksi, dan menjalankan server di `http://localhost:3000`. Kontrol sentuh D-Pad muncul otomatis di layar ponsel.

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
