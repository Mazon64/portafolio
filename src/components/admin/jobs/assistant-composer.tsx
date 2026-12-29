"use client";

import { ImagePlusIcon, LoaderCircleIcon, SendIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";

import { FormStatus, fieldClassName } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { sendAssistantMessageAction, type AssistantState } from "@/app/(admin)/admin/[lang]/(protected)/jobs/assistant/actions";
import { jobsCopy } from "@/i18n/admin/jobs";
import type { Locale } from "@/i18n/config";

const maxImages = 4;
const maxInputBytes = 4 * 1024 * 1024;

// Screenshots are scaled down in the browser so a message stays within the
// Server Action body limit; the server normalizes them again.
async function shrink(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  return blob ? new File([blob], file.name.replace(/\.\w+$/, ".jpg"), { type: "image/jpeg" }) : file;
}

type Attachment = { id: string; file: File };

// Thumbnails are painted on a canvas: no object URL to create, revoke or leak.
function Thumbnail({ file }: { file: File }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let cancelled = false;
    createImageBitmap(file).then((bitmap) => {
      const target = canvas.current;
      if (!cancelled && target) {
        const size = 160;
        const scale = Math.max(size / bitmap.width, size / bitmap.height);
        const width = bitmap.width * scale;
        const height = bitmap.height * scale;
        target.width = size;
        target.height = size;
        target.getContext("2d")?.drawImage(bitmap, (size - width) / 2, (size - height) / 2, width, height);
      }
      bitmap.close();
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [file]);
  return <canvas ref={canvas} aria-hidden="true" className="size-20 rounded-lg border border-border bg-muted" />;
}

export function AssistantComposer({ locale, threadId, applicationId, opportunityId }: { locale: Locale; threadId: string | null; applicationId: string | null; opportunityId: string | null }) {
  const copy = jobsCopy[locale].jobs;
  const [text, setText] = useState("");
  const [images, setImages] = useState<Attachment[]>([]);
  const [state, action, pending] = useActionState<AssistantState, FormData>(async (previous, formData) => {
    const result = await sendAssistantMessageAction(previous, formData);
    if (result.status === "success") {
      setText("");
      setImages([]);
    }
    return result;
  }, { status: "idle" });
  const [imageError, setImageError] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const a = copy.assistant;

  useEffect(() => {
    if (state.status !== "success") return;
    if (state.threadId && state.threadId !== threadId) router.replace(`/admin/${locale}/jobs/assistant?thread=${state.threadId}`, { scroll: false });
    else router.refresh();
  }, [locale, router, state, threadId]);

  async function addFiles(list: FileList | null) {
    if (!list) return;
    setImageError(false);
    const accepted = [...list].filter((file) => file.type.startsWith("image/") && file.size <= maxInputBytes);
    if (accepted.length !== list.length) setImageError(true);
    const shrunk = await Promise.all(accepted.slice(0, maxImages - images.length).map((file) => shrink(file).catch(() => file)));
    setImages((current) => [...current, ...shrunk.map((file) => ({ id: crypto.randomUUID(), file }))].slice(0, maxImages));
  }

  function submit() {
    const formData = new FormData();
    formData.set("lang", locale);
    formData.set("threadId", threadId ?? "");
    formData.set("applicationId", applicationId ?? "");
    formData.set("opportunityId", opportunityId ?? "");
    formData.set("text", text);
    images.forEach(({ file }) => formData.append("images", file));
    startTransition(() => action(formData));
  }

  const status = state.status === "idle" || state.status === "success" ? null : state.status in a.status ? a.status[state.status as keyof typeof a.status] : copy.status[state.status as keyof typeof copy.status];

  return (
    <form
      className="space-y-3 rounded-2xl border border-border bg-card p-4"
      onSubmit={(event) => { event.preventDefault(); submit(); }}
      onPaste={(event) => { if (event.clipboardData.files.length) { event.preventDefault(); void addFiles(event.clipboardData.files); } }}
    >
      <label className="block text-sm font-medium">
        <span className="sr-only">{a.placeholder}</span>
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) { event.preventDefault(); submit(); } }}
          rows={4}
          maxLength={20_000}
          placeholder={a.placeholder}
          disabled={pending}
          className={`${fieldClassName} mt-0!`}
        />
      </label>
      {images.length ? (
        <ul className="flex flex-wrap gap-2">
          {images.map((image) => (
            <li key={image.id} className="relative">
              <Thumbnail file={image.file} />
              <button type="button" onClick={() => setImages(images.filter((item) => item.id !== image.id))} className="absolute -top-2 -right-2 rounded-full border border-border bg-background p-0.5" aria-label={`${copy.detail.discard} ${image.file.name}`}>
                <XIcon className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <input ref={fileInput} type="file" accept="image/*" multiple hidden onChange={(event) => { void addFiles(event.target.files); event.target.value = ""; }} />
          <Button type="button" variant="outline" size="sm" disabled={pending || images.length >= maxImages} onClick={() => fileInput.current?.click()}>
            <ImagePlusIcon />
            {a.images}
          </Button>
          <span className="text-xs text-muted-foreground">{a.imagesHint}</span>
        </div>
        <Button type="submit" disabled={pending || (!text.trim() && !images.length)}>
          {pending ? <LoaderCircleIcon className="animate-spin" /> : <SendIcon />}
          {pending ? a.thinking : a.send}
        </Button>
      </div>
      {status ? <FormStatus tone="error">{status}</FormStatus> : null}
      {imageError ? <FormStatus tone="warning">{a.status["image-error"]}</FormStatus> : null}
    </form>
  );
}
