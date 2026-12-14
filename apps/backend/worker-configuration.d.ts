import type { Env } from "./src/env.js";

declare namespace Cloudflare {
  interface Env extends import("./src/env.js").Env {}
}

interface Env extends Cloudflare.Env {}