"use client";

import { T, useGT } from "gt-next";
import { PolicyLink } from "@/components/policy-link";
import { Label } from "@/components/ui/label";
import type { SignupCountry } from "@/lib/signup-countries";

const selfHostUrl = "https://docs.wazoo.dev/contribute/self-host";

/**
 * CountryField asks a new person for their country, with no default choice.
 * Everyone sees the note, whatever country they seem to be in. The platform
 * decides which countries are left out (`signup-countries.ts` in wazoo-api);
 * they are more than the EEA, so the note must not name only those.
 */
export function CountryField({
  countries,
  value,
  onChange,
}: {
  countries: SignupCountry[];
  value: string;
  onChange: (code: string) => void;
}) {
  const gt = useGT();
  return (
    <div className="space-y-2">
      <Label htmlFor="country">{gt("Country (for a new account)")}</Label>
      <select
        id="country"
        required
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-describedby="country-note"
        className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <option value="" disabled>
          {gt("Choose your country")}
        </option>
        {countries.map(({ code, name }) => (
          <option key={code} value={code}>
            {name}
          </option>
        ))}
      </select>
      <details className="text-xs text-muted-foreground">
        <summary
          id="country-note"
          className="cursor-pointer rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {gt("Not available in every country yet")}
        </summary>
        <T>
          <p className="mt-1">
            New accounts aren&apos;t open yet in the EU, Norway, Iceland and
            Liechtenstein, where you can still{" "}
            <PolicyLink href={selfHostUrl}>self-host</PolicyLink>, or in a few
            other countries.
          </p>
        </T>
      </details>
    </div>
  );
}
