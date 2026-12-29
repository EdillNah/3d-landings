# Interactive 3D Editorial Landing Page

Landing page editorial interaktif **1 halaman** dengan viewport terkunci (`100svh`, tanpa scroll), memadukan tipografi editorial minimalis, *animated organic liquid shader* berbasis **WebGL2/GLSL**, dan centerpiece **3D human head** interaktif yang dapat dikustomisasi secara real-time.

> **Status Proyek:** Tahap **Blueprint** — `SKILL.md` dan `README.md` telah disiapkan sebagai acuan utama. Inisialisasi kode React/Vite **belum dijalankan** dan menunggu persetujuan review blueprint.

---

## Arsitektur & Tech Stack (Terkunci)

| Layer | Teknologi | Catatan & Batasan Tegas |
| :--- | :--- | :--- |
| **Core** | Vite + React + TypeScript | `"strict": true`, **dilarang** menggunakan `any` |
| **Styling** | Tailwind CSS | Utility-first dengan base design tokens di `src/index.css` |
| **3D Engine & Shaders** | `three`, `@react-three/fiber`, `@react-three/drei` | **WebGL2 + Custom GLSL Shaders saja** — dilarang mencampur raw GLSL dengan `WebGPURenderer` (TSL/WGSL) |
| **State Management** | `zustand` | Mengatur preset, warna, motion, dan sidebar tanpa memicu re-render React berat pada loop 60fps Canvas |
| **UI Motion** | `gsap` + `@gsap/react` | Menggunakan `useGSAP` dengan strict cleanup; **dilarang** menginstall `framer-motion` atau `lenis` |
| **Icons** | `lucide-react` | Set ikon ringan dan konsisten |
| **QA** | Playwright (`webapp-testing`) | Verifikasi visual desktop/mobile & zero console error |

---

## Konsep Visual & Fitur Utama

### 1. Estetika Editorial 1-Halaman (`h-svh overflow-hidden`)
- **Tema Default (Monochrome B&W):** Latar off-white bersih (`#F5F4F0`) dengan tinta hitam pekat (`#0B0B0D`) dan kontras yang tetap terjaga saat beralih ke tema gelap.
- **Tipografi Editorial:** Pasangan serif `Instrument Serif` *(fallback `Playfair Display`)* dengan sans `Plus Jakarta Sans`.
- **Konten Hero:** Header minimalis satu baris, headline **"Every big idea starts as an inkling."**, sub-teks ringkas, dan satu tombol pill CTA.
- **Liquid Background (GLSL Shader):** Pita fluida organik yang mengalir halus di GPU tepat di belakang tipografi dan kepala 3D, terhubung langsung dengan warna di store `zustand`.

### 2. Centerpiece 3D Interaktif
- **Loader Draco-Ready + Procedural Fallback:** Mendukung model terkompresi `public/models/head.glb` melalui `useGLTF` + Draco, sekaligus memiliki *fallback procedural 3D sculptural mesh* agar tampilan tetap estetik jika file `.glb` belum tersedia.
- **Mode Animasi Real-Time (`useFrame`):** `Turn`, `Float`, `Pulse`, dan `Follow Pointer` dengan transisi damping halus.
- **Interactive Hover / Touch Effect:** Raycasting mengirimkan `uTouchPoint` dan `uTouchStrength` langsung ke shader untuk menciptakan efek riak/distorsi taktil tepat di titik sentuhan kursor.

### 3. Floating Bottom Pills & Collapsible Inspector Sidebar
- **Bottom-Center Floating Pills:** Akses cepat pergantian preset tampilan 3D + tombol **Customize / Settings**.
- **Right-Side Inspector Sidebar** *(tersembunyi secara default, slide-in via GSAP)*:
  1. **Look / Material Presets:** `Chrome`, `Mercury`, `Liquid Metal`, `Halftone Dither`, `Matte Noir`.
  2. **Editable Colors:** Color picker & quick swatches (`Monochrome B&W`, `Electric Blue`, `Obsidian Dark`, `Custom`) untuk *Effect / Accent Color*, *Background Color*, dan *Liquid Tint*.
  3. **Motion Controls:** Toggle & slider kecepatan untuk `Turn`, `Float`, `Pulse`, dan `Follow Pointer`.
  4. **Touch / Hover Effect:** Toggle & slider intensitas interaksi sentuhan pada permukaan 3D.
  5. **Reset Button:** Mengembalikan seluruh pengaturan ke tema default Hitam-Putih.

---

## Alur Kerja & Integrasi Global Skills

Pengembangan mengikuti disiplin alur **`spec -> plan -> implement -> verify`**:

| Aspek | Skill / Acuan Terintegrasi | Peran dalam Proyek |
| :--- | :--- | :--- |
| **Visual & Taste** | Acuan **Craftwork Design** *(catatan: MCP/skill `craftwork` belum terpasang di environment ini)* dipetakan ke `frontend-design`, `antislop` suite, & `ui-ux-pro-max` | Menjaga kesederhanaan editorial, tipografi tajam, whitespace lega, kontras AA, dan bebas elemen dekoratif generik |
| **3D & Shaders** | `threejs-react-three-fiber`, `threejs-shaders`, `threejs-loaders`, `threejs-materials`, `threejs-interaction`, `threejs-performance` | Arsitektur single WebGL2 `<Canvas>`, optimasi shader GLSL ES 3.00, loader Draco, `dpr={[1, 1.5]}`, strict `dispose()`, fallback mobile |
| **Motion & UI** | `gsap-react`, `gsap-core`, `gsap-timeline`, `gsap-performance` | `useGSAP` scoped + `contextSafe`, `gsap.matchMedia()` untuk responsivitas dan `prefers-reduced-motion` |
| **QA** | `webapp-testing` | Otomasi Playwright untuk tangkapan layar desktop/mobile, cek interaksi, dan audit zero console error |

---

## Guardrails Performa & Aksesibilitas

- Wajib hanya **1 `<Canvas>` WebGL2 aktif** (liquid background dan kepala 3D berada di scene yang sama).
- Seluruh animasi dan update uniform per-frame dijalankan melalui `useFrame` + `useRef` tanpa `setState` React di dalam loop.
- Wajib pemanggilan `dispose()` eksplisit untuk geometri, material, tekstur, atau render target yang dibuat manual (serta resource `<primitive>`).
- Resolusi dibatasi dengan `dpr={[1, 1.5]}`, penurunan kompleksitas shader otomatis pada perangkat mobile, dan penanganan `webglcontextlost`.
- Mendukung `prefers-reduced-motion`, navigasi keyboard (`Escape` menutup sidebar), fokus terlihat, serta label ARIA pada setiap kontrol.

---

## Rencana Struktur Direktori

```text
3D-landings/
├── public/models/                 # Opsional: letakkan head.glb terkompresi Draco
├── src/
│   ├── components/
│   │   ├── canvas/                # SceneCanvas, LiquidBackground, HeadCenterpiece, proceduralHead, shaders/
│   │   └── ui/                    # Header, HeroOverlay, FloatingPills, InspectorSidebar
│   ├── hooks/                     # usePrefersReducedMotion
│   ├── store/                     # useSceneStore.ts (Zustand)
│   ├── App.tsx                    # Locked h-svh layout + GSAP scope
│   ├── index.css                  # Tailwind + design tokens
│   └── main.tsx
├── tests/qa_landing.py            # Script QA Playwright
├── SKILL.md                       # Blueprint teknis & guardrails agen
└── README.md
```

---

## Daftar Cek Verifikasi (`webapp-testing`)

1. `npx tsc --noEmit` lulus tanpa error (`strict: true`, nol penggunaan `any`).
2. `npm run build` selesai tanpa error build.
3. Audit Playwright headless:
   - Nol `console.error`, `pageerror`, dan error kompilasi shader WebGL.
   - Tepat 1 elemen `<canvas>` memenuhi viewport terkunci (`scrollHeight <= innerHeight`).
   - Pengujian pergantian 5 preset material, color swatches/picker, toggle/slider motion, slider touch, buka-tutup sidebar (`click` & `Escape`), serta tombol **Reset**.
   - Verifikasi visual desktop (`1440×900`), mobile (`390×844` tanpa overflow horizontal), dan mode `prefers-reduced-motion`.

---

## Langkah Berikutnya

Silakan tinjau [SKILL.md](SKILL.md) dan blueprint ini. Jika susunan arsitektur, kontrak shader/store, serta guardrails sudah sesuai, beri konfirmasi untuk lanjut ke tahap **implement** (inisialisasi project Vite + React + TypeScript).
