import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders, json } from "../_shared/http.ts";

const required = (name: string) => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Falta el secreto ${name}`);
  return value;
};

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  const size = 32_768;
  for (let index = 0; index < bytes.length; index += size) {
    binary += String.fromCharCode(...bytes.subarray(index, index + size));
  }
  return btoa(binary);
}

function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

async function setStatus(
  admin: any,
  applicationId: string,
  status: string,
  values: Record<string, unknown> = {},
) {
  await admin.from("applications").update({
    status,
    updated_at: new Date().toISOString(),
    ...values,
  }).eq("id", applicationId);
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return json({ status: "failed", message: "Método no permitido." }, 405);
  }

  try {
    const authorization = request.headers.get("Authorization");
    if (!authorization) {
      return json({ status: "failed", message: "Sesión no válida." }, 401);
    }

    const url = required("SUPABASE_URL");
    const anonKey = required("SUPABASE_ANON_KEY");
    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: authorization } },
    });
    const admin = createClient(url, required("SUPABASE_SERVICE_ROLE_KEY"));
    const { data: userData, error: userError } = await userClient.auth
      .getUser();
    if (userError || !userData.user) {
      return json({ status: "failed", message: "Sesión no válida." }, 401);
    }

    const body = await request.json() as {
      jobId?: string;
      answers?: Record<string, unknown>;
    };
    if (!body.jobId) {
      return json({ status: "failed", message: "Falta la oferta." }, 400);
    }

    const [{ data: profile }, { data: job }, { data: target }] = await Promise
      .all([
        admin.from("profiles").select("*").eq("id", userData.user.id).single(),
        admin.from("jobs").select("*").eq("id", body.jobId).eq(
          "status",
          "active",
        ).single(),
        admin.from("job_application_targets").select("*").eq(
          "job_id",
          body.jobId,
        ).single(),
      ]);
    if (!profile) {
      return json({
        status: "failed",
        message: "Completa tu perfil antes de aplicar.",
      }, 422);
    }
    if (!job || !target) {
      return json({
        status: "failed",
        message: "La oferta ya no está disponible.",
      }, 404);
    }
    if (!profile.cv_path && (target.mode === "email" || target.mode === "browser")) {
      return json(
        { status: "failed", message: "Sube un CV antes de aplicar." },
        422,
      );
    }

    const { data: existing } = await admin.from("applications").select("*").eq(
      "user_id",
      userData.user.id,
    ).eq("job_id", job.id).maybeSingle();
    if (existing?.status === "sent") {
      return json({
        status: "sent",
        message: "Esta candidatura ya estaba enviada.",
        externalReference: existing.external_reference,
      });
    }
    if (existing?.status === "action_required" && target.mode === "external") {
      return json({
        status: "action_required",
        message:
          "Esta candidatura está pendiente de terminar en la web oficial.",
        actionUrl: target.apply_url,
      });
    }

    const { data: application, error: applicationError } = await admin.from(
      "applications",
    ).upsert({
      user_id: userData.user.id,
      job_id: job.id,
      status: "queued",
      cv_path: profile.cv_path ?? "infojobs:primary",
      answers: body.answers ?? {},
      action_url: target.apply_url,
      required_fields: [],
      error_message: null,
      next_attempt_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id,job_id" }).select().single();
    if (applicationError) throw applicationError;

    if (target.mode === "external") {
      await setStatus(admin, application.id, "action_required");
      return json({
        status: "action_required",
        message: "Termina la candidatura en la web oficial de la empresa.",
        actionUrl: target.apply_url,
      });
    }

    if (target.mode === "browser") {
      if (!target.apply_url || !["greenhouse", "lever"].includes(target.provider)) {
        await setStatus(admin, application.id, "action_required", {
          error_message: "Este formulario todavía no es compatible con Easy Apply.",
        });
        return json({
          status: "action_required",
          message: "Este formulario todavía necesita completarse en la web oficial.",
          actionUrl: target.apply_url,
        });
      }
      await admin.from("application_events").insert({
        application_id: application.id,
        user_id: userData.user.id,
        event_type: "queued",
        message: `Easy Apply preparado para ${target.provider}.`,
        metadata: { provider: target.provider },
      });
      return json({
        status: "queued",
        message: "Tu CV está en la cola de Easy Apply. Te avisaremos cuando se envíe.",
        externalReference: application.id,
      });
    }

    if (target.mode === "email") {
      if (!target.apply_email) {
        throw new Error(
          "La empresa no tiene un email de candidatura configurado.",
        );
      }
      const { data: cv, error: cvError } = await admin.storage.from("cvs")
        .download(profile.cv_path);
      if (cvError || !cv) {
        throw cvError ?? new Error("No se pudo recuperar el CV.");
      }
      const cvBase64 = bytesToBase64(new Uint8Array(await cv.arrayBuffer()));
      const resendResponse = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${required("RESEND_API_KEY")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: required("RESEND_FROM_EMAIL"),
          to: [target.apply_email],
          reply_to: profile.email,
          subject: `Candidatura: ${job.title} — ${profile.full_name}`,
          html: `<p>Hola,</p><p>${
            escapeHtml(profile.full_name)
          } presenta su candidatura para <strong>${
            escapeHtml(job.title)
          }</strong>.</p><p>Email: ${escapeHtml(profile.email)}<br>Teléfono: ${
            escapeHtml(profile.phone)
          }</p><p>CV adjunto.</p>`,
          attachments: [{
            filename: profile.cv_path.split("/").pop() || "CV.pdf",
            content: cvBase64,
          }],
        }),
      });
      const resend = await resendResponse.json() as {
        id?: string;
        message?: string;
      };
      if (!resendResponse.ok) {
        throw new Error(
          resend.message || `Resend respondió ${resendResponse.status}`,
        );
      }
      await setStatus(admin, application.id, "sent", {
        external_reference: resend.id,
      });
      return json({
        status: "sent",
        message: "CV enviado correctamente a la empresa.",
        externalReference: resend.id,
      });
    }

    const { data: integration } = await admin.from("user_integrations").select(
      "*",
    ).eq("user_id", userData.user.id).eq("provider", "infojobs").single();
    if (!integration) {
      await setStatus(admin, application.id, "action_required");
      return json({
        status: "action_required",
        message:
          "Conecta tu cuenta de InfoJobs para terminar esta candidatura.",
      });
    }

    const clientId = required("INFOJOBS_CLIENT_ID");
    const clientSecret = required("INFOJOBS_CLIENT_SECRET");
    let accessToken = integration.access_token as string;
    if (
      integration.expires_at &&
      new Date(integration.expires_at).getTime() < Date.now() + 60_000 &&
      integration.refresh_token
    ) {
      const refreshResponse = await fetch(
        "https://www.infojobs.net/oauth/authorize",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Accept: "application/json",
          },
          body: new URLSearchParams({
            grant_type: "refresh_token",
            client_id: clientId,
            client_secret: clientSecret,
            refresh_token: integration.refresh_token,
          }),
        },
      );
      const refreshed = await refreshResponse.json() as {
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
      };
      if (!refreshResponse.ok || !refreshed.access_token) {
        throw new Error("Vuelve a conectar tu cuenta de InfoJobs.");
      }
      accessToken = refreshed.access_token;
      await admin.from("user_integrations").update({
        access_token: accessToken,
        refresh_token: refreshed.refresh_token ?? integration.refresh_token,
        expires_at: refreshed.expires_in
          ? new Date(Date.now() + refreshed.expires_in * 1000).toISOString()
          : null,
        updated_at: new Date().toISOString(),
      }).eq("user_id", userData.user.id).eq("provider", "infojobs");
    }
    const infoJobsAuth = `Basic ${
      btoa(`${clientId}:${clientSecret}`)
    },Bearer ${accessToken}`;
    const questions = Array.isArray(job.metadata?.application_questions)
      ? job.metadata.application_questions as Array<
        { id: string; kind: "choice" | "text"; label: string }
      >
      : [];
    const infoJobsPayload = {
      offerKillerQuestions: questions.filter((question) =>
        question.kind === "choice"
      ).map((question) => ({
        id: Number(question.id),
        answerId: Number(body.answers?.[`question:${question.id}`]),
      })),
      offerOpenQuestions: questions.filter((question) =>
        question.kind === "text"
      ).map((question) => ({
        id: Number(question.id),
        answer: String(body.answers?.[`question:${question.id}`] ?? ""),
      })),
    };
    const applyResponse = await fetch(
      `https://api.infojobs.net/api/4/offer/${
        encodeURIComponent(job.external_id)
      }/application`,
      {
        method: "POST",
        headers: {
          Authorization: infoJobsAuth,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(infoJobsPayload),
      },
    );
    const result = await applyResponse.json().catch(() => ({})) as {
      code?: string;
      error?: string;
      error_description?: string;
    };
    if (!applyResponse.ok) {
      await setStatus(admin, application.id, "action_required", {
        error_message: result.error_description ?? result.error ??
          "InfoJobs requiere información adicional.",
      });
      return json({
        status: "action_required",
        message: result.error_description ??
          "InfoJobs requiere responder preguntas antes de enviar.",
      });
    }

    await setStatus(admin, application.id, "sent", {
      external_reference: result.code,
    });
    return json({
      status: "sent",
      message: "Candidatura enviada mediante InfoJobs.",
      externalReference: result.code,
    });
  } catch (error) {
    return json({
      status: "failed",
      message: error instanceof Error ? error.message : String(error),
    }, 500);
  }
});
