import { create } from 'zustand';

export type LookPreset =
  | 'chrome'
  | 'mercury'
  | 'liquid-metal'
  | 'halftone-dither'
  | 'matte-noir';

export type ColorPresetId = 'monochrome' | 'electric-blue' | 'obsidian' | 'custom';

export interface SceneColors {
  background: string;
  ink: string;
  liquid: string;
  effectAccent: string;
}

export interface MotionConfig {
  turn: boolean;
  float: boolean;
  pulse: boolean;
  followPointer: boolean;
  speed: number;
}

export type MotionToggleKey = 'turn' | 'float' | 'pulse' | 'followPointer';

export interface TouchConfig {
  enabled: boolean;
  intensity: number;
  radius: number;
}

export interface ColorPresetDefinition {
  id: Exclude<ColorPresetId, 'custom'>;
  label: string;
  colors: SceneColors;
}

export interface LookPresetDefinition {
  id: LookPreset;
  label: string;
  shortLabel: string;
}

export const LOOK_PRESETS: readonly LookPresetDefinition[] = [
  { id: 'chrome', label: 'Chrome', shortLabel: 'Chrome' },
  { id: 'mercury', label: 'Mercury', shortLabel: 'Mercury' },
  { id: 'liquid-metal', label: 'Liquid Metal', shortLabel: 'Liquid' },
  { id: 'halftone-dither', label: 'Halftone Dither', shortLabel: 'Dither' },
  { id: 'matte-noir', label: 'Matte Noir', shortLabel: 'Noir' },
] as const;

export const DEFAULT_COLORS: Readonly<SceneColors> = {
  background: '#F5F4F0',
  ink: '#0B0B0D',
  liquid: '#0B0B0D',
  effectAccent: '#111111',
};

export const COLOR_PRESETS: readonly ColorPresetDefinition[] = [
  {
    id: 'monochrome',
    label: 'Monochrome B&W',
    colors: { ...DEFAULT_COLORS },
  },
  {
    id: 'electric-blue',
    label: 'Electric Blue',
    colors: {
      background: '#F1F4FC',
      ink: '#0A1329',
      liquid: '#1447E6',
      effectAccent: '#1E5BFF',
    },
  },
  {
    id: 'obsidian',
    label: 'Obsidian Dark',
    colors: {
      background: '#0B0B0D',
      ink: '#F4F3EF',
      liquid: '#3B3B45',
      effectAccent: '#EAE8E1',
    },
  },
] as const;

export const DEFAULT_LOOK: LookPreset = 'chrome';

export const DEFAULT_MOTION: Readonly<MotionConfig> = {
  turn: true,
  float: true,
  pulse: false,
  followPointer: true,
  speed: 1,
};

export const DEFAULT_TOUCH: Readonly<TouchConfig> = {
  enabled: true,
  intensity: 1,
  radius: 0.45,
};

export interface SceneState {
  look: LookPreset;
  colorPreset: ColorPresetId;
  colors: SceneColors;
  motion: MotionConfig;
  touch: TouchConfig;
  sidebarOpen: boolean;

  setLook: (look: LookPreset) => void;
  applyColorPreset: (presetId: Exclude<ColorPresetId, 'custom'>) => void;
  setColor: <K extends keyof SceneColors>(key: K, value: SceneColors[K]) => void;
  setMotionToggle: (key: MotionToggleKey, value: boolean) => void;
  setMotionSpeed: (speed: number) => void;
  setTouchEnabled: (enabled: boolean) => void;
  setTouchIntensity: (intensity: number) => void;
  setTouchRadius: (radius: number) => void;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  resetDefaults: () => void;
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

function getContrastingInk(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return DEFAULT_COLORS.ink;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const toLinear = (c: number): number =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  const luminance = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return luminance > 0.42 ? '#0B0B0D' : '#F4F3EF';
}

export const useSceneStore = create<SceneState>((set) => ({
  look: DEFAULT_LOOK,
  colorPreset: 'monochrome',
  colors: { ...DEFAULT_COLORS },
  motion: { ...DEFAULT_MOTION },
  touch: { ...DEFAULT_TOUCH },
  sidebarOpen: false,

  setLook: (look) => set({ look }),

  applyColorPreset: (presetId) => {
    const preset = COLOR_PRESETS.find((item) => item.id === presetId);
    if (!preset) return;
    set({
      colorPreset: preset.id,
      colors: { ...preset.colors },
    });
  },

  setColor: (key, value) =>
    set((state) => ({
      colorPreset: 'custom',
      colors: {
        ...state.colors,
        [key]: value,
        // Keep UI copy & controls legible when user picks a custom light/dark canvas color
        ...(key === 'background' ? { ink: getContrastingInk(value) } : {}),
      },
    })),

  setMotionToggle: (key, value) =>
    set((state) => ({
      motion: {
        ...state.motion,
        [key]: value,
      },
    })),

  setMotionSpeed: (speed) =>
    set((state) => ({
      motion: {
        ...state.motion,
        speed: clamp(speed, 0, 3),
      },
    })),

  setTouchEnabled: (enabled) =>
    set((state) => ({
      touch: {
        ...state.touch,
        enabled,
      },
    })),

  setTouchIntensity: (intensity) =>
    set((state) => ({
      touch: {
        ...state.touch,
        intensity: clamp(intensity, 0, 2),
      },
    })),

  setTouchRadius: (radius) =>
    set((state) => ({
      touch: {
        ...state.touch,
        radius: clamp(radius, 0.15, 1.2),
      },
    })),

  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),

  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),

  resetDefaults: () =>
    set({
      look: DEFAULT_LOOK,
      colorPreset: 'monochrome',
      colors: { ...DEFAULT_COLORS },
      motion: { ...DEFAULT_MOTION },
      touch: { ...DEFAULT_TOUCH },
    }),
}));
