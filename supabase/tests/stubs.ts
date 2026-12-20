export let handler: (request: Request) => Promise<Response>;
export function serve(fn: typeof handler) {
  handler = fn;
}

export const rows: Record<string, unknown>[] = [];
export function createClient(_url: string, _key: string) {
  return {
    from(table: string) {
      if (table !== "raw_papers") throw new Error("Unexpected table");
      return {
        upsert(row: Record<string, unknown>, options: { onConflict: string }) {
          if (options.onConflict !== "tweet_id") throw new Error("Unexpected conflict key");
          rows.push(row);
          return { select: () => ({ single: () => ({ data: row, error: null }) }) };
        },
      };
    },
  };
}
