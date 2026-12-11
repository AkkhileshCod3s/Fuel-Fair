import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient, isSupabaseConfigured } from "./supabase/client";

export { createClient, isSupabaseConfigured };

export const supabase: SupabaseClient | null =
  typeof window !== "undefined" ? createClient() : null;

export function getSupabaseClient(): SupabaseClient | null {
  return createClient();
}
