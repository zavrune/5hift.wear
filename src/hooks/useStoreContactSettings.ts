"use client";

import { useEffect, useState } from "react";

export interface StoreContactSettings {
  phone: string;
  whatsappNumber: string;
  instagramUrl: string;
}

type SettingsResponse = {
  settings?: {
    phone?: unknown;
    whatsappNumber?: unknown;
    instagramUrl?: unknown;
  };
};

export function useStoreContactSettings(): StoreContactSettings | null {
  const [settings, setSettings] = useState<StoreContactSettings | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadSettings() {
      try {
        const response = await fetch("/api/settings", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) return;

        const data = (await response.json()) as SettingsResponse;
        if (!data.settings) return;

        setSettings({
          phone: typeof data.settings.phone === "string" ? data.settings.phone : "",
          whatsappNumber:
            typeof data.settings.whatsappNumber === "string"
              ? data.settings.whatsappNumber
              : "",
          instagramUrl:
            typeof data.settings.instagramUrl === "string"
              ? data.settings.instagramUrl
              : "",
        });
      } catch {
        // Contact actions stay hidden when current settings cannot be loaded.
      }
    }

    void loadSettings();
    return () => controller.abort();
  }, []);

  return settings;
}
