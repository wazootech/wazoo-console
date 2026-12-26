"use client";

import { useEffect, useRef, useState } from "react";
import { useGT } from "gt-next";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EMBEDDING_PROVIDERS, listEmbeddingKeys } from "@/lib/embedding-keys";
import { useApiQuery } from "@/lib/use-api-query";
import { focusIsFree } from "./focus-is-free";
import { KeyProblem } from "./key-problem";
import { ProviderKey } from "./provider-key";

/** EmbeddingKeysCard lets a person manage their own embedding keys. */
export function EmbeddingKeysCard() {
  const gt = useGT();
  const title = useRef<HTMLDivElement>(null);
  // A 401 does not sign the person out here: the plan on this page does that
  // when the session has ended, and a problem with only this call must not.
  const { data, loading, reload } = useApiQuery(listEmbeddingKeys);
  // A new object each time, so that the same text is a new notice.
  const [notice, setNotice] = useState<{ text: string | null } | null>(null);
  const failed = !loading && !data?.data;

  // The button or field that had the focus is gone after a change.
  useEffect(() => {
    if (notice && focusIsFree()) title.current?.focus();
  }, [notice]);

  return (
    <Card
      id="embedding-keys"
      className="scroll-mt-20"
      aria-labelledby="embedding-keys-title"
    >
      <CardHeader>
        <div
          ref={title}
          tabIndex={-1}
          className="scroll-mt-24 focus:outline-none"
        >
          <CardTitle id="embedding-keys-title" className="text-sm">
            {gt("Embedding keys")}
          </CardTitle>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <p className="text-sm text-muted-foreground">
            {gt(
              "Search by meaning needs your own key from OpenAI or OpenRouter, who bill you for its use. Wazoo stores the key encrypted. Each world also needs an embedding model and a reindex.",
            )}{" "}
            <a
              href="https://docs.wazoo.dev/guides/byok-embeddings"
              target="_blank"
              rel="noopener noreferrer"
              className="text-foreground underline underline-offset-4"
            >
              {gt("How to set up search by meaning (new tab)")}
            </a>
          </p>
          {/* Always there, so that screen readers notice a new text in it. */}
          <div role="status">
            {notice?.text ? (
              <p className="mt-4 text-sm">{notice.text}</p>
            ) : null}
          </div>
        </div>
        {failed ? (
          <>
            <KeyProblem
              code={data?.code ?? ""}
              text={gt(
                "Wazoo can't check your keys now. Try again in a minute.",
              )}
            />
            <Button variant="outline" onClick={reload}>
              {gt("Check again")}
            </Button>
          </>
        ) : null}
        {EMBEDDING_PROVIDERS.map((provider) => (
          <ProviderKey
            key={provider.id}
            provider={provider}
            credential={data?.data?.find((one) => one.provider === provider.id)}
            checking={loading}
            unknown={failed}
            onChanged={(text) => {
              setNotice({ text });
              reload();
            }}
            onCancelled={() => setNotice({ text: null })}
          />
        ))}
      </CardContent>
    </Card>
  );
}
