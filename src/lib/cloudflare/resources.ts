/** CloudflareResources is what Wazoo created in a Cloudflare account. */
export interface CloudflareResources {
  databaseName: string | null;
  /** What restoring a deleted database needs. Missing in older answers. */
  databaseId?: string | null;
  /** Empty databases that Wazoo made while the real one was gone. */
  unusedDatabaseNames?: string[];
  workerNames: string[];
  indexName: string | null;
}

/** DatabaseCopy is a copy that Wazoo never uses. It can be all that is left. */
export interface DatabaseCopy {
  id: string;
  name: string;
}
