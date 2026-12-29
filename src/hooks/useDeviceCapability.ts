import { useEffect, useState } from 'react';

export interface DeviceCapability {
  isMobile: boolean;
  isCoarsePointer: boolean;
  prefersReducedMotion: boolean;
  maxDpr: 1 | 1.5;
  shaderQuality: number;
}

const MOBILE_QUERY = '(max-width: 767px)';
const COARSE_POINTER_QUERY = '(pointer: coarse)';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

const readMatch = (query: string): boolean => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(query).matches;
};

const getCapabilitySnapshot = (): DeviceCapability => {
  const isMobile = readMatch(MOBILE_QUERY);
  const isCoarsePointer = readMatch(COARSE_POINTER_QUERY);
  const prefersReducedMotion = readMatch(REDUCED_MOTION_QUERY);
  const constrained = isMobile || isCoarsePointer;

  return {
    isMobile,
    isCoarsePointer,
    prefersReducedMotion,
    maxDpr: isMobile ? 1 : 1.5,
    shaderQuality: constrained ? 0.65 : 1,
  };
};

export function useDeviceCapability(): DeviceCapability {
  const [capability, setCapability] = useState<DeviceCapability>(getCapabilitySnapshot);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }

    const mobileMql = window.matchMedia(MOBILE_QUERY);
    const coarseMql = window.matchMedia(COARSE_POINTER_QUERY);
    const reducedMql = window.matchMedia(REDUCED_MOTION_QUERY);

    const handleChange = (): void => {
      setCapability(getCapabilitySnapshot());
    };

    mobileMql.addEventListener('change', handleChange);
    coarseMql.addEventListener('change', handleChange);
    reducedMql.addEventListener('change', handleChange);

    return () => {
      mobileMql.removeEventListener('change', handleChange);
      coarseMql.removeEventListener('change', handleChange);
      reducedMql.removeEventListener('change', handleChange);
    };
  }, []);

  return capability;
}
