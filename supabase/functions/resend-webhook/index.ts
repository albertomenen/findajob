import { createClient } from "npm:@supabase/supabase-js@2";
import { json } from "../_shared/http.ts";
import { sendApplicationPush } from "../_shared/push.ts";

type ResendEvent = {
  type: string;
  created_at?: string;
  data?: {
    email_id?: string;
    to?: string[];
    bounce?: { message?: string; type?: string; subType?: string };
  };
};

const required = (name: string) => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Falta el secreto ${name}`);
  return value;
};

function decodeBase64(value: string) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
}

function encodeBase64(value: ArrayBuffer) {
  const bytes = new Uint8Array(value);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 1) {
    binary += String.fromCharCode(bytes[index]);
  }
  return btoa(binary);
}

function constantTimeEqual(left: string, right: string) {
  const leftBytes = new TextEncoder().encode(left);
  const rightBytes = new TextEncoder().encode(right);
  if (leftBytes.length !== rightBytes.length) return false;
  let difference = 0;
  for (let index = 0; index < leftBytes.length; index += 1) {
    difference |= leftBytes[index] ^ rightBytes[index];
  }
  return difference === 0;
}

async function verifySignature(
  payload: string,
  id: string,
  timestamp: string,
  signatureHeader: string,
) {
  const timestampNumber = Number(timestamp);
  if (
    !Number.isFinite(timestampNumber) ||
    Math.abs(Date.now() / 1000 - timestampNumber) > 5 * 60
  ) return false;

  const secret = required("RESEND_WEBHOOK_SECRET").replace(/^whsec_/, "");
  const key = await crypto.subtle.importKey(
    "raw",
    decodeBase64(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signed = new TextEncoder().encode(`${id}.${timestamp}.${payload}`);
  const expected = encodeBase64(await crypto.subtle.sign("HMAC", key, signed));
  return signatureHeader.split(/\s+/).some((item) => {
    const [version, signature] = item.split(",", 2);
    return version === "v1" && Boolean(signature) &&
      constantTimeEqual(signature, expected);
  });
}

function normalizeEmail(value: unknown) {
  const email = String(value ?? "").trim().toLowerCase();
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) ? email : null;
}

const trackedEvents = new Set([
  "email.sent",
  "email.delivered",
  "email.delivery_delayed",
  "email.bounced",
  "email.complained",
  "email.failed",
  "email.suppressed",
]);

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return json({ ok: false, message: "Método no permitido." }, 405);
  }

  const payload = await request.text();
  const webhookId = request.headers.get("svix-id");
  const timestamp = request.headers.get("svix-timestamp");
  const signature = request.headers.get("svix-signature");
  if (!webhookId || !timestamp || !signature) {
    return json({ ok: false, message: "Faltan cabeceras de firma." }, 400);
  }

  try {
    if (!await verifySignature(payload, webhookId, timestamp, signature)) {
      return json({ ok: false, message: "Firma no válida." }, 401);
    }
    const event = JSON.parse(payload) as ResendEvent;
    const externalReference = String(event.data?.email_id ?? "");
    if (!trackedEvents.has(event.type) || !externalReference) {
      return json({ ok: true, ignored: true });
    }

    const admin = createClient(
      required("SUPABASE_URL"),
      required("SUPABASE_SERVICE_ROLE_KEY"),
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { data: application } = await admin.from("applications").select(
      "id,user_id,status",
    ).eq("external_reference", externalReference).maybeSingle();
    // El webhook puede compartir cuenta con otros productos: no guardamos sus eventos.
    if (!application) return json({ ok: true, ignored: true });

    const occurredAt =
      event.created_at && !Number.isNaN(Date.parse(event.created_at))
        ? new Date(event.created_at).toISOString()
        : new Date().toISOString();
    const { data: inserted, error: insertError } = await admin.from(
      "resend_webhook_events",
    ).insert({
      id: webhookId,
      application_id: application.id,
      event_type: event.type,
      external_reference: externalReference,
      occurred_at: occurredAt,
    }).select("id").maybeSingle();
    if (insertError && insertError.code !== "23505") throw insertError;
    if (!inserted) {
      const { data: previous } = await admin.from("resend_webhook_events")
        .select("processed_at").eq("id", webhookId).maybeSingle();
      if (previous?.processed_at) return json({ ok: true, duplicate: true });
    }

    const deliveryStatusByType: Record<string, string> = {
      "email.sent": "sent",
      "email.delivered": "delivered",
      "email.delivery_delayed": "delayed",
      "email.bounced": "bounced",
      "email.complained": "complained",
      "email.failed": "failed",
      "email.suppressed": "suppressed",
    };
    const deliveryStatus = deliveryStatusByType[event.type];
    const updates: Record<string, unknown> = {
      delivery_status: deliveryStatus,
      updated_at: new Date().toISOString(),
    };
    if (event.type === "email.delivered") updates.delivered_at = occurredAt;
    if (
      ["email.bounced", "email.failed", "email.suppressed"].includes(event.type)
    ) {
      updates.status = "failed";
      updates.error_message = event.data?.bounce?.message ??
        `Resend notificó ${deliveryStatus}.`;
    }
    if (event.type === "email.bounced") updates.bounced_at = occurredAt;
    if (event.type === "email.complained") {
      updates.error_message = "La empresa marcó el correo como spam.";
    }

    const { error: updateError } = await admin.from("applications").update(
      updates,
    ).eq("id", application.id);
    if (updateError) throw updateError;

    const recipient = normalizeEmail(event.data?.to?.[0]);
    if (
      recipient &&
      ["email.bounced", "email.complained", "email.suppressed"].includes(
        event.type,
      )
    ) {
      const { error: suppressionError } = await admin.from(
        "email_suppressions",
      ).upsert({
        recipient_email: recipient,
        reason: deliveryStatus,
        external_reference: externalReference,
        details: event.data?.bounce?.message ?? null,
        updated_at: new Date().toISOString(),
      }, { onConflict: "recipient_email" });
      if (suppressionError) throw suppressionError;
    }

    const applicationEventType = `resend_${deliveryStatus}`;
    const applicationEventMessage = deliveryStatus === "delivered"
      ? "Tu CV se entregó correctamente a la empresa."
      : deliveryStatus === "delayed"
      ? "La entrega del CV está tardando más de lo habitual."
      : deliveryStatus === "bounced"
      ? "La empresa rechazó el correo. Completa la candidatura en su web."
      : `Resend notificó: ${deliveryStatus}.`;
    const { error: applicationEventError } = await admin.from(
      "application_events",
    ).insert({
      application_id: application.id,
      user_id: application.user_id,
      event_type: applicationEventType,
      external_event_id: webhookId,
      message: applicationEventMessage,
      metadata: { externalReference },
    });
    if (applicationEventError && applicationEventError.code !== "23505") {
      throw applicationEventError;
    }
    if (!applicationEventError) {
      await sendApplicationPush(
        admin,
        application.user_id,
        applicationEventType,
        applicationEventMessage,
        { applicationId: application.id },
      );
    }

    await admin.from("resend_webhook_events").update({
      processed_at: new Date().toISOString(),
      processing_error: null,
    }).eq("id", webhookId);
    return json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const admin = createClient(
      required("SUPABASE_URL"),
      required("SUPABASE_SERVICE_ROLE_KEY"),
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    try {
      await admin.from("resend_webhook_events").update({
        processing_error: message,
      }).eq("id", webhookId);
    } catch {
      // El error original se devuelve para que Resend pueda reintentar.
    }
    return json({ ok: false, message }, 500);
  }
});
