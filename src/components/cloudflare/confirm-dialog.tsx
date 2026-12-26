"use client";

import { useId, useState, type ReactNode } from "react";
import type { Client } from "@wazootech/client";
import { Loader2 } from "lucide-react";
import { useGT } from "gt-next";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/lib/auth";
import type {
  CloudflareProblem,
  CloudflareResult,
} from "@/lib/cloudflare/connection";
import { isUnauthorizedError } from "@/lib/quota-error";
import { ProblemNotice } from "./problem-notice";

/** ConfirmDialog asks before a step that can't be undone by a click. */
export function ConfirmDialog<T>({
  open,
  onOpenChange,
  title,
  confirmLabel,
  action,
  reload,
  remedy,
  problemNotice,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  confirmLabel: string;
  action: (client: Client) => Promise<CloudflareResult<T>>;
  /**
   * reload runs after every answer: a refusal means that something changed.
   * It gets the answer.
   */
  reload: (result: CloudflareResult<T>) => void;
  /** remedy is a way out of a refusal, by its code. */
  remedy?: Record<string, ReactNode>;
  /** problemNotice replaces the notice about a problem with Cloudflare. */
  problemNotice?: (problem: CloudflareProblem) => ReactNode;
  children: ReactNode;
}) {
  const gt = useGT();
  const titleId = useId();
  const { client, logout } = useAuth();
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState<CloudflareProblem | null>(null);

  function change(next: boolean) {
    if (working) return;
    setProblem(null);
    onOpenChange(next);
  }

  async function confirm() {
    if (!client) return;
    setWorking(true);
    setProblem(null);
    const result = await action(client);
    setWorking(false);
    if (isUnauthorizedError(result.error)) {
      logout();
      return;
    }
    if (result.code === undefined) onOpenChange(false);
    else setProblem(result);
    reload(result);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={change}
      labelledBy={titleId}
      locked={working}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle id={titleId}>{title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {children}
          {problem
            ? (problemNotice?.(problem) ?? <ProblemNotice problem={problem} />)
            : null}
          {problem ? remedy?.[problem.code] : null}
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => change(false)}
              disabled={working}
            >
              {gt("Cancel")}
            </Button>
            <Button
              variant="destructive"
              className="bg-red-700 hover:bg-red-800"
              onClick={confirm}
              disabled={working}
            >
              {working ? <Loader2 className="size-4 animate-spin" /> : null}
              {confirmLabel}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
