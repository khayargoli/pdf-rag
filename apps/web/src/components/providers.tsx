"use client";

import type { ReactNode } from "react";

import { AlertsProvider } from "@/components/ui/alerts";

export function Providers({ children }: { children: ReactNode }) {
  return <AlertsProvider>{children}</AlertsProvider>;
}
