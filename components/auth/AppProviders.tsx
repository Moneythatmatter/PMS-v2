"use client";

import { useEffect } from "react";
import { AuthProvider } from "./AuthProvider";
import { AuthGuard } from "./AuthGuard";
import { PropertyProvider } from "@/components/platform/PropertyProvider";
import { ToastProvider } from "@/components/ui/toast";
import { clearNonAuthStorage } from "@/lib/clear-non-auth-storage";
import { FormEnterNavigation } from "@/components/FormEnterNavigation";

export function AppProviders({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    clearNonAuthStorage();
  }, []);

  return (
    <AuthProvider>
      <PropertyProvider>
        <ToastProvider>
          <FormEnterNavigation />
          <AuthGuard>{children}</AuthGuard>
        </ToastProvider>
      </PropertyProvider>
    </AuthProvider>
  );
}
