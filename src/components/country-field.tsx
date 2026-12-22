"use client";

import { useGT } from "gt-next";
import { Label } from "@/components/ui/label";
import type { SignupCountry } from "@/lib/signup-countries";

/** CountryField asks a new person for their country, with no default choice. */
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
      <p id="country-note" className="text-xs text-muted-foreground">
        {gt("Wazoo is not available in every country yet.")}
      </p>
    </div>
  );
}
