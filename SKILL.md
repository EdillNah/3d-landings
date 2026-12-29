---
name: 3d-landings
description: Blueprint and engineering rules for a locked 100svh 1-page interactive 3D editorial landing page built with Vite, React, TypeScript (strict), Tailwind CSS, Three.js, React Three Fiber, custom WebGL2 GLSL shaders, Zustand, GSAP, and Playwright QA.
version: 0.1.0
---

# Interactive 3D Editorial Landing — Project Skill Blueprint

Authoritative specification for building, styling, animating, and verifying this 1-page interactive 3D editorial experience. Follow every lock below without exception.

> **Current Phase Gate:** Blueprint only. Do **not** scaffold Vite/React source code or install packages until the user approves `SKILL.md` and `README.md`.

---

## 1. Workflow Discipline

Execute all phases strictly in order:

```
spec  ->  plan  ->  implement  ->  verify
```

1. **Spec:** Confirm design tokens, typography, GLSL shader contracts, Zustand store shape, and model fallback strategy against this file.
2. **Plan:** Define exact file list, shader uniforms, and disposal ownership before writing code.
3. **Implement:** Build strictly inside the locked tech stack with zero per-frame React state updates.
4. **Verify:** Run `tsc --noEmit`, `npm run build`, and Playwright QA (`webapp-testing`) with zero console/page errors before finishing.

---

## 2. Integrated Global Skills & Tool Mapping

Reference and apply the installed global skills at each stage:

| Domain | Required Skill(s) | Applied Rules |
| :--- | :--- | :--- |
| **Visual & Taste** | Craftwork Design reference *(no `craftwork` MCP/skill is currently mounted in this environment)* mapped to `frontend-design`, `antislop`, `antislop-ui`, `antislop-human`, `antislop-layoutmobile`, `antislop-copywriting`, `antislop-code`, `ui-ux-pro-max` | Editorial minimalism, deliberate serif/sans hierarchy, generous whitespace, WCAG AA contrast, zero generic AI-slop chrome (no gratuitous eyebrow pills, fake metrics, or cluttered SaaS cards). Verify actual MCP availability before calling any external design tool. |
| **3D Engine & Shaders** | `threejs-react-three-fiber`, `threejs-shaders`, `threejs-loaders`, `threejs-materials`, `threejs-interaction`, `threejs-performance`, `threejs-fundamentals` | Single WebGL2 `<Canvas>`, R3F ref-driven `useFrame`, GLSL ES 3.00 `ShaderMaterial`, Draco-ready `useGLTF` with procedural fallback, CPU raycast pointer uniforms, `dpr={[1, 1.5]}`, strict GPU `dispose()`, mobile degradation. |
| **UI Motion** | `gsap-react`, `gsap-core`, `gsap-timeline`, `gsap-performance` | `gsap.registerPlugin(useGSAP)`, scoped `useGSAP` + `contextSafe`, `gsap.matchMedia()` for responsive + `prefers-reduced-motion`, strict cleanup/revert on unmount. |
| **QA & Verification** | `webapp-testing` | Headless Python Playwright (`scripts/with_server.py`), `wait_for_load_state('networkidle')`, console/page error assertions, interactive state checks, desktop + mobile screenshots. |

---

## 3. Locked Tech Stack & Hard Prohibitions

| Layer | Locked Choice | Hard Prohibition |
| :--- | :--- | :--- |
| **Core** | Vite + React + TypeScript (`"strict": true`) | **No `any`**, no `@ts-ignore` / `@ts-expect-error` shortcuts. |
| **Styling** | Tailwind CSS (utility-first, CSS custom properties & base tokens in `src/index.css`) | No bloated component CSS frameworks or unrequested UI kits. |
| **3D Engine** | `three`, `@react-three/fiber`, `@react-three/drei` | **WebGL2 + Custom GLSL Shaders ONLY.** Do **not** mix raw GLSL with `WebGPURenderer`, TSL, or WGSL. |
| **State** | `zustand` | Do **not** drive 60fps Canvas animations via React `useState` / context re-renders. Read non-reactive state via `useSceneStore.getState()` inside `useFrame` or subscribe with targeted selectors. |
| **UI Motion** | `gsap` + `@gsap/react` | Do **not** install `framer-motion` or `lenis` (this phase is locked `100svh` with zero scrolling). |
| **Icons** | `lucide-react` | Do **not** hand-roll sprawling icon SVGs or pull extra icon packs. |

---

## 4. Visual Direction & 1-Page Editorial Layout

Viewport is strictly locked: `h-svh w-full overflow-hidden` (no vertical or horizontal page scroll).

### 4.1 Default Theme (Monochrome Editorial)
- **Background:** `#F5F4F0` (warm off-white; `#FFFFFF` optional pure-white stop)
- **Primary Ink / Text:** `#0B0B0D`
- **Liquid Ribbon Default:** `#0B0B0D` (organic ink floating behind headline and centerpiece head)
- **Subtle Borders / Surfaces:** derived from ink/background opacity tokens so theme switching remains legible.
- **Built-in Live Color Presets (editable in real time via Zustand):**
  - `Monochrome B&W` *(default)*
  - `Electric Blue`
  - `Obsidian Dark`
  - `Custom` *(free color pickers for Effect / Accent, Background, and Liquid Tint)*

### 4.2 Typography & Editorial Copy
- **Display Serif:** `Instrument Serif` *(fallback: `Playfair Display`, Georgia, serif)*
- **UI & Body Sans:** `Plus Jakarta Sans` *(fallback: system-ui, sans-serif)*
- **Primary Headline:** *"Every big idea starts as an inkling."*
- **Supporting Copy:** One concise sentence communicating interactive craft (keep line measure well under 80 characters).
- **Primary CTA:** Single clean pill button in the hero block.
- **Header / Navbar:** Minimal single row — thin text wordmark on the left, concise nav links in the center, single pill action button on the right.

### 4.3 Spatial Composition
```
+-----------------------------------------------------------------------+
|  Wordmark                 [Links]                   (Action Pill)     |
|                                                                       |
|              "Every big idea starts as an inkling."                   |
|                 Concise editorial subtitle + (CTA)                    |
|                                                                       |
|            ~~~ Animated GLSL Organic Liquid Ribbon ~~~                |
|                       [ Interactive 3D Head ]                         |
|                                                                       |
|              (Preset 1) (Preset 2) ... (Customize Pill)               |
+-----------------------------------------------------------------------+
                                                  [ Right Inspector ]
                                                  [ Hidden by default ]
```

### 4.4 Floating Bottom Pills & Collapsible Inspector Sidebar
- **Bottom-Center Floating Pills:** Compact floating bar for instant preset switching plus one dedicated **Customize / Settings** pill to toggle the right inspector.
- **Right-Side Inspector Sidebar (hidden on load, GSAP slide-in/out):**
  1. **Look / Material Presets:** `Chrome`, `Mercury`, `Liquid Metal`, `Halftone Dither`, `Matte Noir`.
  2. **Editable Colors:** Color pickers and quick swatches for `Effect / Accent Color`, `Background Color`, and `Liquid Tint`.
  3. **Motion Controls:** Independent toggles and speed sliders for `Turn`, `Float`, `Pulse`, and `Follow Pointer`.
  4. **Touch / Hover Effect:** Toggle and intensity slider for cursor-driven shader disturbance on the 3D surface.
  5. **Reset Button:** Restores all store values to the default `Monochrome B&W` preset.

---

## 5. Single-Canvas 3D & GLSL Shader Architecture

### 5.1 One Active WebGL2 `<Canvas>`
Render **both** the background fluid liquid ribbon and the centerpiece 3D head inside **one** `<Canvas>` to minimize GPU contexts, draw calls, and memory overhead.

Recommended baseline Canvas configuration:
- `dpr={[1, 1.5]}`
- `gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}`
- `camera={{ position: [0, 0.25, 4.4], fov: 36, near: 0.1, far: 40 }}`
- Respect R3F default ACES Filmic tone mapping (`flat` unset) unless explicitly overridden per look.
- Attach `webglcontextlost` / `webglcontextrestored` listeners on `gl.domElement` with a clean DOM fallback state.

### 5.2 GLSL ES 3.00 Rules (`threejs-shaders`)
- Use `THREE.ShaderMaterial` and leave `glslVersion` **unset** (Three.js r186 prepends `#version 300 es` and keeps `varying` / `attribute` / `gl_FragColor` aliases intact).
- Do not include raw `#extension` directives or declare a variable named `texture`.
- End color-outputting custom fragment shaders with:
  ```glsl
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  ```
- Convert hex colors through `THREE.Color` before uploading to uniforms (so sRGB -> linear conversion matches Three.js color management).

### 5.3 Background Organic Liquid Shader
- Full-frustum quad rendered behind the centerpiece (`renderOrder` / negative Z depth, `depthWrite: false`).
- Fragment shader computes smooth flowing organic ink ribbons using layered simplex/value noise or domain-warped FBM.
- **Required uniforms:** `uTime`, `uResolution`, `uBgColor`, `uLiquidColor`, `uAccentColor`, `uPointer`, `uReducedMotion`, `uQuality` (`1.0` desktop, reduced octave cost on mobile).
- Reacts in real time when Background, Liquid Tint, or Accent changes in Zustand.

### 5.4 Centerpiece 3D Human Head (GLB + Procedural Fallback)
- **Primary Asset Path:** `public/models/head.glb` loaded via `useGLTF` (Draco-ready; expose `useGLTF.setDecoderPath(...)` with local or pinned decoder path documented clearly).
- **Graceful Fallback:** Probe/guard availability cleanly (non-crashing ErrorBoundary + asset check). When `public/models/head.glb` is absent or fails to load, render an intentional, sculpted **procedural 3D head mesh** (composed smooth anatomical cranium/jaw/brow silhouette built with displaced `BufferGeometry` / lathe-and-sculpt volumes, never a bare raw sphere or box).
- **Centering & Scale:** Normalize loaded GLB or procedural mesh bounding box to a deterministic world height and pivot so motion modes behave identically.

### 5.5 Real-Time Motion Modes (`useFrame` + Refs Only)
Read current store config inside `useFrame` via `useSceneStore.getState()` and apply smoothly using exponential damping (`THREE.MathUtils.damp`):
- **Turn:** Gentle continuous Y-axis rotation.
- **Float:** Subtle vertical sine bobbing.
- **Pulse:** Micro organic scale/breathing oscillation.
- **Follow Pointer:** Soft yaw/pitch head tracking toward normalized pointer coordinates (clamped angles; disabled on touch-only mobile without pointer hover).

When `prefers-reduced-motion: reduce` is active, freeze or severely dampen continuous motion (`Turn`, `Float`, `Pulse`, liquid flow speed) while keeping direct user interactions responsive.

### 5.6 Interactive Hover / Touch Shader Effect
- Use R3F pointer handlers (`onPointerMove`, `onPointerEnter`, `onPointerLeave`) on the centerpiece mesh.
- Write CPU raycast hit `event.point` directly into mutable refs/uniforms (never `setState`):
  - `uTouchPoint` (`vec3`, local or world space — match shader space explicitly)
  - `uTouchStrength` (`float`, smoothly damped `0.0 -> 1.0` on hover, decaying on leave)
  - `uTouchIntensity` (`float`, from inspector slider)
- Displace vertices or perturb normals/dither pattern locally around `uTouchPoint` for a tactile ripple / magnetic pull / halftone disturbance.

### 5.7 Look / Material Presets Contract
| Preset | Rendering Strategy |
| :--- | :--- |
| `Chrome` | High-metalness, ultra-low roughness reflective surface driven by procedural `<Environment>` lightformers (no external HDR network dependency required). |
| `Mercury` | Liquid-specular silver with subtle organic micro-displacement and Fresnel tint driven by `accentColor`. |
| `Liquid Metal` | Custom GLSL/patched shader with animated domain-warped normal distortion, crisp specular rim, and touch ripple. |
| `Halftone Dither` | Custom GLSL editorial dot-matrix/Bayer halftone shader reacting to scene lighting, `bgColor`, `liquidTint`, `accentColor`, and `uTouchPoint` disturbance. |
| `Matte Noir` | Low-reflectance sculptural matte finish with crisp rim light and subtle tactile grain. |

---

## 6. Zustand Store Contract (Blueprint)

Define a strictly typed store in `src/store/useSceneStore.ts`:

- `lookPreset`: `'chrome' | 'mercury' | 'liquid-metal' | 'halftone-dither' | 'matte-noir'`
- `colorPreset`: `'monochrome' | 'electric-blue' | 'obsidian' | 'custom'`
- `colors`: `{ background: string; accent: string; liquidTint: string }`
- `motion`:
  - `turn: { enabled: boolean; speed: number }`
  - `float: { enabled: boolean; speed: number }`
  - `pulse: { enabled: boolean; speed: number }`
  - `followPointer: { enabled: boolean; speed: number }`
- `touch`: `{ enabled: boolean; intensity: number }`
- `isSidebarOpen: boolean`
- Actions: `setLookPreset`, `applyColorPreset`, `setColor`, `setMotionToggle`, `setMotionSpeed`, `setTouchEnabled`, `setTouchIntensity`, `setSidebarOpen`, `toggleSidebar`, `reset`

---

## 7. GSAP UI Motion & Accessibility Rules

- Call `gsap.registerPlugin(useGSAP)` once at module entry.
- Wrap entrance typography, bottom floating pills transition, and right inspector slide-in/out inside `useGSAP(() => ..., { scope })`.
- Wrap click/keyboard-triggered tweens in `contextSafe`.
- Use `gsap.matchMedia()` to handle:
  - `(prefers-reduced-motion: reduce)` -> instant opacity/transform states or minimal fades.
  - Responsive mobile drawer sizing vs. desktop side inspector.
- Sidebar accessibility: `aria-expanded` on trigger pill, `aria-label` on controls, `Escape` key closes sidebar, visible focus rings on all interactive controls, WCAG AA contrast across presets (auto-compute contrasting UI ink color when background switches to dark presets like `Obsidian Dark`).

---

## 8. Performance, Disposal & Mobile Guardrails

1. **Single `<Canvas>`:** Never mount a second WebGL context for background or preview thumbnails.
2. **Zero Per-Frame React Re-renders:** Keep `uTime`, `uTouchPoint`, `uTouchStrength`, damped rotations, and pointer vectors in `useRef` or module-scoped reusable `THREE.Vector3` / `THREE.Color` instances (no heap allocations inside `useFrame`).
3. **Strict Disposal:** Dispose every manually constructed `BufferGeometry`, `ShaderMaterial` / `Material`, `Texture`, and `WebGLRenderTarget` on unmount or preset teardown. Remember R3F does **not** auto-dispose `<primitive object={...} />` trees; manage external GLTF clones explicitly.
4. **DPR & Quality Caps:** Lock `dpr={[1, 1.5]}`. Detect coarse pointer / narrow viewport (`< 768px`) to reduce FBM shader octaves, soften displacement vertex cost, and turn off hover-only pointer tracking cleanly.
5. **Memory Monitoring:** During development/QA, inspect `renderer.info.render` (`calls`, `triangles`) and `renderer.info.memory` (`geometries`, `textures`) to confirm no leaks when switching material presets repeatedly.

---

## 9. Planned Project Structure

```
3D-landings/
├── public/
│   └── models/
│       └── .gitkeep            # Optional Draco-compressed head.glb drop-in
├── src/
│   ├── components/
│   │   ├── canvas/
│   │   │   ├── SceneCanvas.tsx       # Single WebGL2 <Canvas>, lighting, ErrorBoundary, context-loss UI
│   │   │   ├── LiquidBackground.tsx  # Fullscreen GLSL organic ink ribbon plane
│   │   │   ├── HeadCenterpiece.tsx   # Draco GLB loader + procedural sculptural fallback + useFrame
│   │   │   ├── proceduralHead.ts     # Pure Three.js sculpted fallback geometry + disposal helper
│   │   │   └── shaders/
│   │   │       ├── liquid.glsl.ts
│   │   │       └── headEffects.glsl.ts
│   │   └── ui/
│   │       ├── Header.tsx            # Minimal navbar
│   │       ├── HeroOverlay.tsx       # Editorial headline, subtitle, CTA
│   │       ├── FloatingPills.tsx     # Bottom-center preset pills + Customize toggle
│   │       └── InspectorSidebar.tsx  # Right-side collapsible GSAP settings drawer
│   ├── store/
│   │   └── useSceneStore.ts          # Zustand state, presets, defaults, reset
│   ├── hooks/
│   │   └── usePrefersReducedMotion.ts
│   ├── index.css                     # Tailwind directives + editorial font/token base
│   ├── App.tsx                       # Locked h-svh shell + GSAP entrance scope
│   └── main.tsx
├── tests/
│   └── qa_landing.py                 # Playwright verification script (webapp-testing)
├── SKILL.md
└── README.md
```

---

## 10. Verification Gate (`webapp-testing` / Playwright)

Before declaring implementation complete, verify every item:

1. `npx tsc --noEmit` passes with zero errors (`strict: true`, zero `any`).
2. `npm run build` succeeds cleanly.
3. Run Playwright script via `webapp-testing` (`scripts/with_server.py` against `vite preview` or `npm run dev`):
   - **Zero** `console.error`, uncaught `pageerror`, or WebGL shader compile errors.
   - Exactly **1** `<canvas>` element in the DOM; bounding box fills viewport (`100svh`, no page scrollbar: `scrollHeight <= innerHeight`).
   - Desktop screenshot (`1440×900`): default Monochrome B&W closed-sidebar state, sidebar open state, and at least one alternate preset (e.g., `Halftone Dither` + `Electric Blue`).
   - Mobile screenshot (`390×844`): clean layout with no horizontal overflow, accessible floating pills, working drawer toggle.
   - Functional check: switching look presets, editing color swatches, toggling motion controls, adjusting touch slider, opening/closing sidebar via click + `Escape`, and clicking **Reset** restores default state.
   - Reduced-motion emulation check (`reduced_motion="reduce"`).
