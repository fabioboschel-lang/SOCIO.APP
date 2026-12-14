import { webhook } from "../_shared/webhook.ts";

Deno.serve(webhook("pro"));
