"use client";

import type { ReactNode } from "react";
import { useStoreContactSettings } from "@/hooks/useStoreContactSettings";
import { getWhatsAppHref } from "@/lib/store-contact";

interface StoreWhatsAppLinkProps {
  children: ReactNode;
  className?: string;
  message?: string;
}

export default function StoreWhatsAppLink({
  children,
  className,
  message,
}: StoreWhatsAppLinkProps) {
  const settings = useStoreContactSettings();
  const href = getWhatsAppHref(settings?.whatsappNumber, message);

  if (!href) return null;

  return (
    <a href={href} target="_blank" rel="noreferrer" className={className}>
      {children}
    </a>
  );
}
