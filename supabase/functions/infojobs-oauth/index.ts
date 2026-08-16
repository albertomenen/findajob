import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders, json } from "../_shared/http.ts";

const required = (name: string) => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Falta el secreto ${name}`);
  return value;
};

const mobileRedirect = (success: boolean, message?: string) => {
  const url = new URL("sproutes://infojobs-connected");
  url.searchParams.set("success", success ? "1" : "0");
  if (message) url.searchParams.set("message", message);
  return Response.redirect(url, 302);
};

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  const supabaseUrl = required("SUPABASE_URL");
  const admin = createClient(
    supabaseUrl,
    required("SUPABASE_SERVICE_ROLE_KEY"),
  );
  const callbackUrl = `${supabaseUrl}/functions/v1/infojobs-oauth`;

  try {
    if (request.method === "POST") {
      const authorization = request.headers.get("Authorization");
      if (!authorization) return json({ error: "Sesión no válida." }, 401);
      const userClient = createClient(
        supabaseUrl,
        required("SUPABASE_ANON_KEY"),
        { global: { headers: { Authorization: authorization } } },
      );
      const { data, error } = await userClient.auth.getUser();
      if (error || !data.user) return json({ error: "Sesión no válida." }, 401);

      const { data: oauthState, error: stateError } = await admin.from(
        "oauth_states",
      ).insert({ user_id: data.user.id, provider: "infojobs" }).select("state")
        .single();
      if (stateError) throw stateError;
      const authUrl = new URL(
        "https://www.infojobs.net/api/oauth/user-authorize/index.xhtml",
      );
      authUrl.searchParams.set("scope", "MY_APPLICATIONS");
      authUrl.searchParams.set("client_id", required("INFOJOBS_CLIENT_ID"));
      authUrl.searchParams.set("redirect_uri", callbackUrl);
      authUrl.searchParams.set("response_type", "code");
      authUrl.searchParams.set("state", oauthState.state);
      return json({ authorizationUrl: authUrl.toString(), callbackUrl });
    }

    if (request.method === "GET") {
      const requestUrl = new URL(request.url);
      const code = requestUrl.searchParams.get("code");
      const state = requestUrl.searchParams.get("state");
      if (!code || !state) {
        return mobileRedirect(false, "InfoJobs no devolvió la autorización.");
      }

      const { data: oauthState } = await admin.from("oauth_states").select("*")
        .eq("state", state).eq("provider", "infojobs").gt(
          "expires_at",
          new Date().toISOString(),
        ).single();
      if (!oauthState) {
        return mobileRedirect(false, "La autorización ha caducado.");
      }

      const form = new URLSearchParams({
        grant_type: "authorization_code",
        client_id: required("INFOJOBS_CLIENT_ID"),
        client_secret: required("INFOJOBS_CLIENT_SECRET"),
        code,
        redirect_uri: callbackUrl,
      });
      const tokenResponse = await fetch(
        "https://www.infojobs.net/oauth/authorize",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Accept: "application/json",
          },
          body: form,
        },
      );
      const token = await tokenResponse.json() as {
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
        error?: string;
      };
      if (!tokenResponse.ok || !token.access_token) {
        return mobileRedirect(
          false,
          token.error || "InfoJobs rechazó la autorización.",
        );
      }

      await admin.from("user_integrations").upsert({
        user_id: oauthState.user_id,
        provider: "infojobs",
        access_token: token.access_token,
        refresh_token: token.refresh_token,
        expires_at: token.expires_in
          ? new Date(Date.now() + token.expires_in * 1000).toISOString()
          : null,
        updated_at: new Date().toISOString(),
      }, { onConflict: "user_id,provider" });
      await admin.from("oauth_states").delete().eq("state", state);
      return mobileRedirect(true);
    }

    return json({ error: "Método no permitido." }, 405);
  } catch (error) {
    if (request.method === "GET") {
      return mobileRedirect(
        false,
        error instanceof Error ? error.message : "Error inesperado.",
      );
    }
    return json({
      error: error instanceof Error ? error.message : String(error),
    }, 500);
  }
});
