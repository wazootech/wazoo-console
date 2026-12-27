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
 * they are more than the EEA, so the note must not name only the EU.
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
          {gt("Unavailable in the EU/EEA and others")}
        </summary>
        <T>
          <p className="mt-1">
            You can&apos;t open an account yet from the EU, Norway, Iceland,
            Liechtenstein and a few other countries. If yours is not in the
            list, you can still{" "}
            <PolicyLink href={selfHostUrl}>self-host</PolicyLink>.
          </p>
        </T>
      </details>
    </div>
  );
}
