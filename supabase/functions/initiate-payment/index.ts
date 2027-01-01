// Everything happens in handler.ts, which the tests run too.
import { world } from "../_shared/http.ts";
import { handler } from "./handler.ts";

(globalThis as any).Deno.serve(handler(world()));
