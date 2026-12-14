export type DeviceRole = "phone" | "mac";

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
}