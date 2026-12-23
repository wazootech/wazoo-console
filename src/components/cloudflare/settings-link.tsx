"use client";

import Link from "next/link";
import { useGT } from "gt-next";

/** SettingsLink leads to the Cloudflare card in the settings. */
export function SettingsLink() {
  const gt = useGT();
  return (
    <Link
      href="/settings/#cloudflare"
      className="text-sm underline underline-offset-4"
    >
      {gt("Cloudflare settings")}
    </Link>
  );
}
