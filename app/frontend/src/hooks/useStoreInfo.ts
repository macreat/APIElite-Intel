import { useEffect, useState } from "react";
import { getStoreInfo } from "../api/store";
import type { StoreInfo } from "../api/types";

let cached: Promise<StoreInfo | null> | null = null;

/** Shop details (location, hours, transfer account, "Conócenos"), fetched once per page load. */
export function useStoreInfo(): StoreInfo | null {
  const [info, setInfo] = useState<StoreInfo | null>(null);
  useEffect(() => {
    let active = true;
    cached ??= getStoreInfo().catch(() => {
      cached = null;
      return null;
    });
    cached.then((value) => active && setInfo(value));
    return () => {
      active = false;
    };
  }, []);
  return info;
}

/** Forget the cached details, after the console changes them. */
export function invalidateStoreInfo(): void {
  cached = null;
}

export function mapsDirectionsUrl(query: string): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`;
}
