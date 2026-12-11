import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import { getActiveDbTarget } from "$lib/server/dbTarget";
import { runKickagentCatalogCommand } from "$lib/server/kickagentCliRun";
import { resolveOpsDatabase } from "$lib/server/opsDatasets";

type RunBody = {
  command?: unknown;
  args?: unknown;
  db?: unknown;
};

type ParsedRun = {
  command: string;
  args: string[];
  db: unknown;
  flags: string[];
  files: File[];
};

const MAX_UPLOAD_BYTES = 32 * 1024 * 1024;

class FileStageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FileStageError";
  }
}

function parseArgs(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") return null;
    out.push(item);
  }
  return out;
}

function parseDb(raw: unknown): "dev" | "staging" | "prod" | undefined {
  if (raw === undefined || raw === null || raw === "") return undefined;
  if (raw === "dev" || raw === "staging" || raw === "prod") return raw;
  return undefined;
}

function parseFileFlags(raw: FormDataEntryValue | null): string[] | null {
  if (raw == null || raw === "") return [];
  if (typeof raw !== "string") return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed)) return null;
  const out: string[] = [];
  for (const item of parsed) {
    if (typeof item !== "string" || !/^--[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(item)) return null;
    out.push(item);
  }
  return out;
}

function uploadExtension(name: string): string {
  const base = name.split(/[/\\]/).pop() ?? "";
  const dot = base.lastIndexOf(".");
  if (dot <= 0 || dot === base.length - 1) return "";
  const ext = base.slice(dot + 1).toLowerCase();
  return /^[a-z0-9]{1,8}$/.test(ext) ? `.${ext}` : "";
}

async function readRunRequest(request: Request): Promise<ParsedRun | Response> {
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("multipart/form-data")) {
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return json({ message: "Invalid form" }, { status: 400 });
    }
    const commandRaw = form.get("command");
    const command = typeof commandRaw === "string" ? commandRaw.trim() : "";
    const argsRaw = form.get("args");
    let argsParsed: unknown = [];
    if (typeof argsRaw === "string" && argsRaw.trim() !== "") {
      try {
        argsParsed = JSON.parse(argsRaw);
      } catch {
        return json({ message: "args must be a string array" }, { status: 400 });
      }
    } else if (argsRaw != null && typeof argsRaw !== "string") {
      return json({ message: "args must be a string array" }, { status: 400 });
    }
    const args = parseArgs(argsParsed);
    if (args === null) return json({ message: "args must be a string array" }, { status: 400 });
    const flags = parseFileFlags(form.get("fileFlags"));
    if (flags === null) return json({ message: "Invalid file flags" }, { status: 400 });
    const files: File[] = [];
    for (let i = 0; i < flags.length; i++) {
      const item = form.get(`file${i}`);
      if (!(item instanceof File)) return json({ message: "Missing file." }, { status: 400 });
      files.push(item);
    }
    const dbRaw = form.get("db");
    return { command, args, db: typeof dbRaw === "string" ? dbRaw : undefined, flags, files };
  }

  let body: RunBody;
  try {
    body = (await request.json()) as RunBody;
  } catch {
    return json({ message: "Invalid JSON" }, { status: 400 });
  }
  const command = typeof body.command === "string" ? body.command.trim() : "";
  const args = parseArgs(body.args);
  if (args === null) return json({ message: "args must be a string array" }, { status: 400 });
  return { command, args, db: body.db, flags: [], files: [] };
}

/** Write each upload under a private temp dir. The returned args are `--flag <absolute path>`. */
async function stageCommandFiles(flags: string[], files: File[], dirs: string[]): Promise<string[]> {
  const extra: string[] = [];
  for (let i = 0; i < flags.length; i++) {
    const file = files[i];
    if (!file) throw new FileStageError("Missing file.");
    if (file.size <= 0) throw new FileStageError("Empty file.");
    if (file.size > MAX_UPLOAD_BYTES) throw new FileStageError("File is too large.");
    const dir = await mkdtemp(join(tmpdir(), "kickstaff-cmd-"));
    dirs.push(dir);
    const path = join(dir, `${randomUUID()}${uploadExtension(file.name)}`);
    await writeFile(path, new Uint8Array(await file.arrayBuffer()), { mode: 0o600 });
    extra.push(flags[i]!, path);
  }
  return extra;
}

export const POST: RequestHandler = async ({ request, locals }) => {
  if (!locals.user) {
    return json({ message: "Unauthorized" }, { status: 401 });
  }
  if (locals.user.role !== "admin") {
    return json({ message: "Forbidden" }, { status: 403 });
  }

  const parsed = await readRunRequest(request);
  if (parsed instanceof Response) return parsed;

  const command = parsed.command;
  if (!command || !/^[a-z][a-z0-9-]*$/.test(command)) {
    return json({ message: "Invalid command name" }, { status: 400 });
  }

  const dbOverride = parseDb(parsed.db);
  if (parsed.db !== undefined && parsed.db !== null && parsed.db !== "" && !dbOverride) {
    return json({ message: "db must be dev, staging, or prod" }, { status: 400 });
  }
  const db = dbOverride ?? getActiveDbTarget();

  const stagedDirs: string[] = [];
  try {
    const fileArgs = await stageCommandFiles(parsed.flags, parsed.files, stagedDirs);
    const args = [...parsed.args, ...fileArgs];

    let opsDatabase;
    try {
      opsDatabase = await resolveOpsDatabase({
        user: locals.user,
        datasetName: db,
      });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      return json({ message }, { status: 403 });
    }

    const outcome = await runKickagentCatalogCommand({
      command,
      args,
      userId: locals.user.id,
      userEmail: locals.user.email,
      db,
      opsDatabase,
    });
    return json({ outcome });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (!(e instanceof FileStageError)) {
      console.error("[kickagent/run]", command, e);
    }
    return json({ message }, { status: e instanceof FileStageError ? 400 : 500 });
  } finally {
    await Promise.all(stagedDirs.map((dir) => rm(dir, { recursive: true, force: true })));
  }
};
