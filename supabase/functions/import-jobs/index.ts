import { createClient } from "npm:@supabase/supabase-js@2";
import { json } from "../_shared/http.ts";

type NormalizedJob = {
  source: "InfoJobs" | "Adzuna" | "Empresa";
  external_id: string;
  company: string;
  title: string;
  summary: string;
  description: string;
  location: string;
  work_mode: "Remoto" | "Híbrido" | "Presencial";
  salary_min: number | null;
  salary_max: number | null;
  contract_type: string | null;
  seniority: string | null;
  industry: string | null;
  apply_mode: "direct" | "questions" | "external";
  status: "active";
  published_at: string | null;
  metadata: Record<string, unknown>;
  target: {
    mode: "infojobs" | "browser" | "external";
    apply_url: string | null;
    provider: "infojobs" | "greenhouse" | "lever" | null;
    metadata: Record<string, unknown>;
  };
};

const greenhouseBoards = [
  { token: "celonis", company: "Celonis" },
  { token: "cabify", company: "Cabify" },
  { token: "aircallioinc", company: "Aircall" },
  { token: "neoris", company: "NEORIS" },
  { token: "soficonv", company: "Sofico" },
  { token: "speechify", company: "Speechify" },
  { token: "workato", company: "Workato" },
  { token: "banyansoftware", company: "Banyan Software" },
  { token: "vonage", company: "Vonage" },
] as const;

const required = (name: string) => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Falta el secreto ${name}`);
  return value;
};

const dictionaryValue = (value: unknown) => {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "value" in value) {
    return String((value as { value: unknown }).value);
  }
  return null;
};

const numericValue = (value: unknown) => {
  const parsed = Number(
    String(dictionaryValue(value) ?? value ?? "").replace(/[^0-9]/g, ""),
  );
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

const inferMode = (value: unknown): NormalizedJob["work_mode"] => {
  const label = String(dictionaryValue(value) ?? value ?? "").toLowerCase();
  if (label.includes("solo") && label.includes("tele")) return "Remoto";
  if (label.includes("tele") || label.includes("híbr")) return "Híbrido";
  return "Presencial";
};

function plainText(value: string) {
  return value
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replaceAll("&nbsp;", " ")
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replace(/\s+/g, " ")
    .trim();
}

async function greenhouseJobs(): Promise<NormalizedJob[]> {
  const results = await Promise.allSettled(greenhouseBoards.map(async (board) => {
    const response = await fetch(
      `https://boards-api.greenhouse.io/v1/boards/${board.token}/jobs?content=true`,
      { headers: { Accept: "application/json" } },
    );
    if (!response.ok) {
      throw new Error(`Greenhouse ${board.token} respondió ${response.status}`);
    }
    const payload = await response.json() as {
      jobs?: Array<{
        id: number;
        title: string;
        updated_at?: string;
        absolute_url: string;
        content?: string;
        location?: { name?: string };
        departments?: Array<{ name?: string }>;
      }>;
    };
    return (payload.jobs ?? []).filter((job) =>
      /spain|madrid|barcelona|málaga|malaga|valencia/i.test(
        job.location?.name ?? "",
      )
    ).map((job): NormalizedJob => {
      const description = plainText(job.content ?? "");
      const location = job.location?.name || "España";
      const provider = browserProvider(job.absolute_url);
      const workMode = /remote|remoto/i.test(`${job.title} ${location} ${description}`)
        ? "Remoto"
        : /hybrid|híbrido|hibrido/i.test(`${job.title} ${location} ${description}`)
        ? "Híbrido"
        : "Presencial";
      return {
        source: "Empresa",
        external_id: `greenhouse:${board.token}:${job.id}`,
        company: board.company,
        title: job.title,
        summary: description.slice(0, 500),
        description,
        location,
        work_mode: workMode,
        salary_min: null,
        salary_max: null,
        contract_type: "Jornada completa",
        seniority: null,
        industry: job.departments?.[0]?.name ?? null,
        apply_mode: provider ? "direct" : "external",
        status: "active",
        published_at: job.updated_at ?? null,
        metadata: {
          source_url: job.absolute_url,
          canonical_apply_url: job.absolute_url,
          requirements: [],
          nice_to_have: [],
          logo_color: "#245C40",
          easy_apply: Boolean(provider),
          apply_provider: provider ?? "external",
          verified_source: "greenhouse_public_job_board",
        },
        target: {
          mode: provider ? "browser" : "external",
          apply_url: job.absolute_url,
          provider,
          metadata: { board_token: board.token },
        },
      };
    });
  }));
  return results.flatMap((result) => result.status === "fulfilled" ? result.value : []);
}

function browserProvider(value: string | null) {
  if (!value) return null;
  try {
    const hostname = new URL(value).hostname.toLowerCase();
    if (hostname === "greenhouse.io" || hostname.endsWith(".greenhouse.io") || hostname === "greenhouse.com" || hostname.endsWith(".greenhouse.com")) return "greenhouse" as const;
    if (hostname === "lever.co" || hostname.endsWith(".lever.co")) return "lever" as const;
  } catch {
    return null;
  }
  return null;
}

async function resolveApplicationUrl(value: string | null) {
  if (!value || browserProvider(value)) return value;
  try {
    const response = await fetch(value, {
      redirect: "follow",
      signal: AbortSignal.timeout(8_000),
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/126 Safari/537.36",
      },
    });
    if (browserProvider(response.url)) {
      await response.body?.cancel();
      return response.url;
    }
    const contentType = response.headers.get("content-type") ?? "";
    if (contentType.includes("text/html")) {
      const html = await response.text();
      for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
        const tag = match[0];
        if (!/\brel=["']preconnect["']/i.test(tag)) continue;
        const href = tag.match(/\bhref=["']([^"']+)["']/i)?.[1]
          ?.replaceAll("&amp;", "&");
        if (!href) continue;
        const candidate = new URL(href, response.url);
        if (!candidate.hostname.endsWith("adzuna.es")) return candidate.href;
      }
    } else {
      await response.body?.cancel();
    }
    return response.url || value;
  } catch {
    return value;
  }
}

async function infoJobsJobs(): Promise<NormalizedJob[]> {
  const clientId = required("INFOJOBS_CLIENT_ID");
  const clientSecret = required("INFOJOBS_CLIENT_SECRET");
  const authorization = `Basic ${btoa(`${clientId}:${clientSecret}`)}`;
  const response = await fetch(
    "https://api.infojobs.net/api/9/offer?country=espana&sinceDate=_7_DAYS&order=updated-desc&maxResults=30",
    { headers: { Authorization: authorization, Accept: "application/json" } },
  );
  if (!response.ok) throw new Error(`InfoJobs respondió ${response.status}`);
  const payload = await response.json() as {
    offers?: Array<Record<string, unknown>>;
  };

  return Promise.all((payload.offers ?? []).map(async (offer) => {
    const id = String(offer.id);
    const detailResponse = await fetch(
      `https://api.infojobs.net/api/7/offer/${encodeURIComponent(id)}`,
      { headers: { Authorization: authorization, Accept: "application/json" } },
    );
    const detail = detailResponse.ok
      ? await detailResponse.json() as Record<string, unknown>
      : offer;
    const author = (detail.author ?? offer.author ?? {}) as Record<
      string,
      unknown
    >;
    const externalUrl =
      typeof detail.externalUrlForm === "string" && detail.externalUrlForm
        ? detail.externalUrlForm
        : null;
    const link = typeof detail.link === "string"
      ? detail.link
      : typeof offer.link === "string"
      ? offer.link
      : null;
    const city = String(detail.city ?? offer.city ?? "España");
    const province = dictionaryValue(detail.province ?? offer.province);
    const description = String(
      detail.description ?? detail.minRequirements ?? offer.title ?? "",
    );
    const applicationQuestions: Array<Record<string, unknown>> = [];
    if (detail.hasKillerQuestions) {
      const questionsResponse = await fetch(
        `https://api.infojobs.net/api/1/offer/${
          encodeURIComponent(id)
        }/killerquestion`,
        {
          headers: { Authorization: authorization, Accept: "application/json" },
        },
      );
      if (questionsResponse.ok) {
        const rawQuestions = await questionsResponse.json() as
          | Array<{
            id: number;
            question: string;
            answers?: Array<{ id: number; answer: string }>;
          }>
          | {
            killerQuestions?: Array<{
              id: number;
              question: string;
              answers?: Array<{ id: number; answer: string }>;
            }>;
          };
        const questions = Array.isArray(rawQuestions)
          ? rawQuestions
          : rawQuestions.killerQuestions ?? [];
        for (const question of questions) {
          applicationQuestions.push({
            id: String(question.id),
            label: question.question,
            kind: "choice",
            options: (question.answers ?? []).map((answer) => ({
              id: String(answer.id),
              label: answer.answer,
            })),
          });
        }
      }
    }
    if (detail.hasOpenQuestions) {
      const questionsResponse = await fetch(
        `https://api.infojobs.net/api/1/offer/${
          encodeURIComponent(id)
        }/openquestion`,
        {
          headers: { Authorization: authorization, Accept: "application/json" },
        },
      );
      if (questionsResponse.ok) {
        const rawQuestions = await questionsResponse.json() as
          | Array<{ id: number; question: string }>
          | { openQuestions?: Array<{ id: number; question: string }> };
        const questions = Array.isArray(rawQuestions)
          ? rawQuestions
          : rawQuestions.openQuestions ?? [];
        for (const question of questions) {
          applicationQuestions.push({
            id: String(question.id),
            label: question.question,
            kind: "text",
          });
        }
      }
    }

    return {
      source: "InfoJobs",
      external_id: id,
      company: String(author.name ?? author.value ?? "Empresa en InfoJobs"),
      title: String(detail.title ?? offer.title ?? "Oferta de empleo"),
      summary: description.slice(0, 500),
      description,
      location: province && !city.includes(province)
        ? `${city}, ${province}`
        : city,
      work_mode: inferMode(detail.teleworking ?? offer.teleworking),
      salary_min: numericValue(detail.salaryMin ?? offer.salaryMin),
      salary_max: numericValue(detail.salaryMax ?? offer.salaryMax),
      contract_type: dictionaryValue(detail.contractType ?? offer.contractType),
      seniority: dictionaryValue(detail.experienceMin ?? offer.experienceMin),
      industry: dictionaryValue(detail.category ?? offer.category),
      apply_mode: externalUrl
        ? "external"
        : applicationQuestions.length
        ? "questions"
        : "direct",
      status: "active",
      published_at:
        String(detail.creationDate ?? offer.published ?? offer.updated ?? "") ||
        null,
      metadata: {
        applicants: Number(detail.applications ?? offer.applications ?? 0),
        source_url: link,
        requirements: [],
        nice_to_have: [],
        application_questions: applicationQuestions,
        logo_color: "#EF4136",
        easy_apply: !externalUrl,
        apply_provider: externalUrl ? "external" : "infojobs",
      },
      target: {
        mode: externalUrl ? "external" : "infojobs",
        apply_url: externalUrl ?? link,
        provider: externalUrl ? null : "infojobs",
        metadata: {},
      },
    };
  }));
}

async function adzunaJobs(): Promise<NormalizedJob[]> {
  const appId = required("ADZUNA_APP_ID");
  const appKey = required("ADZUNA_APP_KEY");
  const url = new URL("https://api.adzuna.com/v1/api/jobs/es/search/1");
  url.searchParams.set("app_id", appId);
  url.searchParams.set("app_key", appKey);
  url.searchParams.set("results_per_page", "50");
  url.searchParams.set("sort_by", "date");
  url.searchParams.set("content-type", "application/json");
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`Adzuna respondió ${response.status}`);
  const payload = await response.json() as {
    results?: Array<Record<string, unknown>>;
  };

  return await Promise.all((payload.results ?? []).map(async (offer) => {
    const company = (offer.company ?? {}) as Record<string, unknown>;
    const location = (offer.location ?? {}) as Record<string, unknown>;
    const category = (offer.category ?? {}) as Record<string, unknown>;
    const description = String(offer.description ?? "");
    const sourceUrl = typeof offer.redirect_url === "string"
      ? offer.redirect_url
      : null;
    const applyUrl = await resolveApplicationUrl(sourceUrl);
    const provider = browserProvider(applyUrl);
    return {
      source: "Adzuna",
      external_id: String(offer.id),
      company: String(company.display_name ?? "Empresa"),
      title: String(offer.title ?? "Oferta de empleo"),
      summary: description.slice(0, 500),
      description,
      location: String(location.display_name ?? "España"),
      work_mode:
        /remote|remoto|teletrabajo/i.test(`${offer.title} ${description}`)
          ? "Remoto"
          : "Presencial",
      salary_min: typeof offer.salary_min === "number"
        ? offer.salary_min
        : null,
      salary_max: typeof offer.salary_max === "number"
        ? offer.salary_max
        : null,
      contract_type: typeof offer.contract_type === "string"
        ? offer.contract_type
        : null,
      seniority: null,
      industry: typeof category.label === "string" ? category.label : null,
      apply_mode: provider ? "direct" : "external",
      status: "active",
      published_at: typeof offer.created === "string" ? offer.created : null,
      metadata: {
        source_url: sourceUrl,
        canonical_apply_url: applyUrl,
        requirements: [],
        nice_to_have: [],
        logo_color: "#1778F2",
        easy_apply: Boolean(provider),
        apply_provider: provider ?? "external",
      },
      target: {
        mode: provider ? "browser" : "external",
        apply_url: applyUrl,
        provider,
        metadata: { source_url: sourceUrl },
      },
    };
  }));
}

async function saveJobs(supabase: any, jobs: NormalizedJob[]) {
  if (!jobs.length) return 0;
  const rows = jobs.map(({ target: _target, ...job }) => job);
  const { data, error } = await supabase.from("jobs").upsert(rows, {
    onConflict: "source,external_id",
  }).select("id,source,external_id");
  if (error) throw error;
  const ids = new Map(
    (data ?? []).map((
      row: { id: string; source: string; external_id: string },
    ) => [`${row.source}:${row.external_id}`, row.id]),
  );
  const targets = jobs.flatMap((job) => {
    const jobId = ids.get(`${job.source}:${job.external_id}`);
    return jobId ? [{ job_id: jobId, ...job.target }] : [];
  });
  if (targets.length) {
    const { error: targetError } = await supabase.from(
      "job_application_targets",
    ).upsert(targets, { onConflict: "job_id" });
    if (targetError) throw targetError;
  }
  return data?.length ?? 0;
}

Deno.serve(async (request) => {
  try {
    if (request.method !== "POST") {
      return json({ error: "Método no permitido" }, 405);
    }
    const importSecret = required("IMPORT_JOBS_SECRET");
    if (request.headers.get("x-import-secret") !== importSecret) {
      return json({ error: "No autorizado" }, 401);
    }

    const supabase = createClient(
      required("SUPABASE_URL"),
      required("SUPABASE_SERVICE_ROLE_KEY"),
    );
    const sourceTasks = [
      { name: "InfoJobs", promise: infoJobsJobs() },
      { name: "Adzuna", promise: adzunaJobs() },
      { name: "Greenhouse", promise: greenhouseJobs() },
    ];
    const sources = await Promise.allSettled(sourceTasks.map((source) => source.promise));
    const imported: Record<string, number> = {};
    const errors: string[] = [];
    for (const [index, result] of sources.entries()) {
      const source = sourceTasks[index].name;
      if (result.status === "fulfilled") {
        imported[source] = await saveJobs(supabase, result.value);
      } else {errors.push(`${source}: ${
          result.reason instanceof Error
            ? result.reason.message
            : String(result.reason)
        }`);}
    }
    return json({ imported, errors });
  } catch (error) {
    return json({
      error: error instanceof Error ? error.message : String(error),
    }, 500);
  }
});
