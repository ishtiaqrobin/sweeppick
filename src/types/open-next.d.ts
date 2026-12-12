/**
 * Ambient declaration for the OpenNext worker bundle.
 *
 * `@opennextjs/cloudflare build` emits `.open-next/worker.js` at build time.
 * Declaring it here keeps `tsc --noEmit` (and `next build`'s type check) clean
 * whether or not the bundle has been generated yet.
 */
declare module "@open-next/worker" {
  const handler: {
    fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response>;
  };
  export default handler;
}
