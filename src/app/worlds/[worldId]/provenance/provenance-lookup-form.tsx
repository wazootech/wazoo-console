import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useGT } from "gt-next";

interface ProvenanceLookupFormProps {
  subject: string;
  setSubject: (v: string) => void;
  predicate: string;
  setPredicate: (v: string) => void;
  loading: boolean;
  onSubmit: (e: React.FormEvent) => void;
}

const inputClass = "bg-zinc-900 border-zinc-800 text-white font-mono text-xs";

export function ProvenanceLookupForm(p: ProvenanceLookupFormProps) {
  const gt = useGT();
  return (
    <form
      onSubmit={p.onSubmit}
      className="flex flex-col sm:flex-row sm:items-end gap-4"
    >
      <div className="space-y-1.5 flex-1">
        <Label htmlFor="provenance-subject" className="text-zinc-400 text-xs">
          {gt("Subject")}
        </Label>
        <Input
          id="provenance-subject"
          required
          placeholder="https://example.org/user/alice"
          value={p.subject}
          onChange={(e) => p.setSubject(e.target.value)}
          className={inputClass}
        />
      </div>
      <div className="space-y-1.5 flex-1">
        <Label htmlFor="provenance-predicate" className="text-zinc-400 text-xs">
          {gt("Predicate (optional)")}
        </Label>
        <Input
          id="provenance-predicate"
          placeholder="https://schema.org/givenName"
          value={p.predicate}
          onChange={(e) => p.setPredicate(e.target.value)}
          className={inputClass}
        />
      </div>
      <Button type="submit" disabled={p.loading}>
        {p.loading && <Loader2 className="animate-spin" />}
        {gt("Look up")}
      </Button>
    </form>
  );
}
