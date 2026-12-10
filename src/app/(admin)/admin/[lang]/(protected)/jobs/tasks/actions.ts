"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  AgentTargetNotFoundError,
  agentEngines,
  agentTaskKinds,
  cancelAgentTask,
  deleteAgentTask,
  queueAgentTask,
  retryAgentTask,
} from "@/data/agent-tasks";
import { JobSearchUnavailableError } from "@/data/jobs";
import { hasLocale, type Locale } from "@/i18n/config";
import { requireAdmin } from "@/lib/auth/authorization";
import { isJobSearchEnabled, isMcpEnabled } from "@/lib/platform/features";

// Tasks for Claude Code or Codex on the owner's computer. Queuing needs the job
// search module (CMS writes, never Preview) and the assistants module, because the
// runner reaches the queue through the MCP endpoint.

export type AgentTaskActionState = { status: "idle" | "queued" | "existing" | "done" | "invalid" | "disabled" | "assistants-off" | "not-found" | "unavailable" | "error"; taskId?: string };

async function allowed() {
  try {
    await requireAdmin();
    return isJobSearchEnabled();
  } catch {
    return false;
  }
}

function localeOf(formData: FormData): Locale {
  const value = formData.get("lang");
  return typeof value === "string" && hasLocale(value) ? value : "es";
}

function refresh(locale: Locale, formData: FormData) {
  revalidatePath(`/admin/${locale}/jobs`, "layout");
  const opportunityId = formData.get("opportunityId");
  const applicationId = formData.get("applicationId");
  if (typeof opportunityId === "string" && opportunityId) revalidatePath(`/admin/${locale}/jobs/opportunities/${opportunityId}`);
  if (typeof applicationId === "string" && applicationId) revalidatePath(`/admin/${locale}/jobs/applications/${applicationId}`);
}

function failure(error: unknown): AgentTaskActionState {
  if (error instanceof AgentTargetNotFoundError) return { status: "not-found" };
  if (error instanceof JobSearchUnavailableError) return { status: "unavailable" };
  console.error("Agent task action failed", error);
  return { status: "error" };
}

const optionalId = z.union([z.literal(""), z.uuid()]).transform((value) => value || null);

export async function queueAgentTaskAction(_state: AgentTaskActionState, formData: FormData): Promise<AgentTaskActionState> {
  if (!(await allowed())) return { status: "disabled" };
  if (!(await isMcpEnabled())) return { status: "assistants-off" };
  const input = z.object({
    kind: z.enum(agentTaskKinds),
    engine: z.enum(agentEngines),
    opportunityId: optionalId,
    applicationId: optionalId,
    instructions: z.string().trim().max(2_000),
  }).safeParse({
    kind: formData.get("kind"),
    engine: formData.get("engine"),
    opportunityId: formData.get("opportunityId") ?? "",
    applicationId: formData.get("applicationId") ?? "",
    instructions: formData.get("instructions") ?? "",
  });
  if (!input.success || (!input.data.opportunityId && !input.data.applicationId)) return { status: "invalid" };
  try {
    const { task, created } = await queueAgentTask(input.data);
    refresh(localeOf(formData), formData);
    return { status: created ? "queued" : "existing", taskId: task.id };
  } catch (error) {
    return failure(error);
  }
}

async function taskOperation(formData: FormData, operation: (id: string, engine?: (typeof agentEngines)[number]) => Promise<unknown>): Promise<AgentTaskActionState> {
  if (!(await allowed())) return { status: "disabled" };
  const id = z.uuid().safeParse(formData.get("id"));
  const engine = z.enum(agentEngines).optional().safeParse(formData.get("engine") || undefined);
  if (!id.success || !engine.success) return { status: "invalid" };
  try {
    const result = await operation(id.data, engine.data);
    refresh(localeOf(formData), formData);
    return { status: result ? "done" : "not-found" };
  } catch (error) {
    return failure(error);
  }
}

export async function cancelAgentTaskAction(_state: AgentTaskActionState, formData: FormData) {
  return taskOperation(formData, (id) => cancelAgentTask(id));
}

export async function retryAgentTaskAction(_state: AgentTaskActionState, formData: FormData) {
  if (!(await allowed())) return { status: "disabled" } satisfies AgentTaskActionState;
  if (!(await isMcpEnabled())) return { status: "assistants-off" } satisfies AgentTaskActionState;
  return taskOperation(formData, (id, engine) => retryAgentTask(id, engine));
}

export async function deleteAgentTaskAction(_state: AgentTaskActionState, formData: FormData) {
  return taskOperation(formData, (id) => deleteAgentTask(id));
}
