"use client";

import { Loader2 } from "lucide-react";
import { T, useGT } from "gt-next";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ProblemNotice } from "./problem-notice";
import { useCloudflareSignIn } from "./use-cloudflare-sign-in";

/**
 * ConnectDialog says what Wazoo does in the Cloudflare account, then leaves for
 * Cloudflare's page. Connecting, repairing, updating and reconnecting all start
 * here, because all of them give Wazoo access again.
 */
export function ConnectDialog({
  open,
  onOpenChange,
  replaceKey,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  replaceKey?: boolean;
}) {
  const gt = useGT();
  const { leave, leaving, problem } = useCloudflareSignIn();

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      labelledBy="connect-cloudflare-title"
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle id="connect-cloudflare-title">
            {gt("Before you go to Cloudflare")}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <T>
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="font-medium">What Wazoo creates</dt>
                <dd className="text-muted-foreground">
                  A D1 database for your worlds, a small Worker that passes data
                  to and from it, and a Vectorize index for search by meaning,
                  if you allow it.
                </dd>
              </div>
              <div>
                <dt className="font-medium">What Wazoo can access</dt>
                <dd className="text-muted-foreground">
                  During the setup, what you allow on Cloudflare&apos;s page.
                  That access ends with the setup. After that, Wazoo keeps only
                  the key of the small Worker, to use your worlds.
                </dd>
              </div>
              <div>
                <dt className="font-medium">What it can cost</dt>
                <dd className="text-muted-foreground">
                  Cloudflare may charge you for use beyond its free plan. Wazoo
                  doesn&apos;t pay that bill.
                </dd>
              </div>
            </dl>
          </T>
          {problem ? <ProblemNotice problem={problem} /> : null}
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={leaving}
            >
              {gt("Cancel")}
            </Button>
            <Button onClick={() => leave({ replaceKey })} disabled={leaving}>
              {leaving ? <Loader2 className="size-4 animate-spin" /> : null}
              {gt("Continue to Cloudflare")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
