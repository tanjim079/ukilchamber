// Settings of the payment functions. There is no default for anything that decides where money
// goes: a missing or contradictory value stops the payment instead of guessing.
export type Env = (name: string) => string | undefined;
export type Mode = "mock" | "sandbox" | "live";
export type Config = {
  mode: Mode; gatewayUrl: string; storeId: string; storePassword: string; storeRef: string;
  frontendUrl: string; callbackUrl: string; supabaseUrl: string; serviceKey: string;
};

export class ConfigError extends Error {}

const GATEWAYS = { sandbox: "https://sandbox.sslcommerz.com", live: "https://securepay.sslcommerz.com" };

const origin = (name: string, value: string, plainAllowed: boolean) => {
  let url;
  try { url = new URL(value); } catch { throw new ConfigError(`${name} is not an address`); }
  if (url.protocol !== "https:" && !(plainAllowed && url.protocol === "http:")) throw new ConfigError(`${name} must use https`);
  return url.origin;
};

export async function readConfig(env: Env): Promise<Config> {
  const need = (name: string) => {
    const value = env(name)?.trim();
    if (!value) throw new ConfigError(`${name} is missing`);
    return value;
  };
  const mode = need("PAYMENT_GATEWAY") as Mode;
  if (!["mock", "sandbox", "live"].includes(mode)) throw new ConfigError("PAYMENT_GATEWAY must be mock, sandbox or live");
  // The older switch may still be set. Two answers to "is this real money" are one too many.
  const older = env("SSL_IS_LIVE")?.trim();
  if (older && !["true", "false"].includes(older)) throw new ConfigError("SSL_IS_LIVE must be true or false, or absent"); // "1" or "TRUE" could mean either
  if (older && (older === "true") !== (mode === "live")) throw new ConfigError("SSL_IS_LIVE contradicts PAYMENT_GATEWAY");

  const supabaseUrl = need("SUPABASE_URL");
  // A hosted project always has an https address, so the mock can only run on a local stack.
  if (mode === "mock" && !supabaseUrl.startsWith("http://")) throw new ConfigError("the mock gateway only works on a local stack");
  const local = mode === "mock";
  const storeId = need("SSL_STORE_ID");
  return {
    mode, storeId, storePassword: need("SSL_STORE_PASSWORD"),
    gatewayUrl: local ? origin("MOCK_GATEWAY_URL", need("MOCK_GATEWAY_URL"), true) : GATEWAYS[mode as "sandbox" | "live"],
    storeRef: (await sha256(`${mode}:${storeId}`)).slice(0, 16),
    frontendUrl: origin("FRONTEND_URL", need("FRONTEND_URL"), local),
    callbackUrl: origin("PAYMENT_CALLBACK_URL", env("PAYMENT_CALLBACK_URL")?.trim() || supabaseUrl, local),
    supabaseUrl: supabaseUrl.replace(/\/$/, ""), serviceKey: need("SUPABASE_SERVICE_ROLE_KEY"),
  };
}

// For a function that has nothing to do with money. The fields about the gateway stay empty.
export async function readSite(env: Env): Promise<Config> {
  const need = (name: string) => {
    const value = env(name)?.trim();
    if (!value) throw new ConfigError(`${name} is missing`);
    return value;
  };
  const supabaseUrl = need("SUPABASE_URL").replace(/\/$/, "");
  return {
    mode: "mock", gatewayUrl: "", storeId: "", storePassword: "", storeRef: "", callbackUrl: "",
    frontendUrl: origin("FRONTEND_URL", need("FRONTEND_URL"), supabaseUrl.startsWith("http://")), supabaseUrl, serviceKey: need("SUPABASE_SERVICE_ROLE_KEY"),
  };
}

export async function sha256(text: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}
