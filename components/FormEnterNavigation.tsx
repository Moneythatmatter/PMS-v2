"use client";

import { useEffect } from "react";
import { handleDocumentEnterKeydown } from "@/lib/form-enter-navigation";

/** Enables Enter to move focus to the next field across PMS forms. */
export function FormEnterNavigation() {
  useEffect(() => {
    document.addEventListener("keydown", handleDocumentEnterKeydown);
    return () => document.removeEventListener("keydown", handleDocumentEnterKeydown);
  }, []);

  return null;
}