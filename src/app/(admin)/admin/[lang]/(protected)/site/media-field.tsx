"use client";

import { ImageIcon, Trash2Icon, UploadIcon } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useId, useRef, useState } from "react";

import { FormStatus, statusTone } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import type { AdminSiteMedia } from "@/data/admin/site";
import type { AdminCopy } from "@/i18n/admin";
import { cn } from "@/lib/utils";
import { removeSiteMediaAction, uploadSiteMediaAction } from "./actions";
import { initialMediaState, type MediaActionState } from "./site-form-state";

type MediaCopy = AdminCopy["media"];
const UPLOAD_LIMIT = 3.5 * 1024 * 1024;
const MAX_EDGE = 2560;

// Large photos straight from a phone exceed request limits: downsize them in the
// browser first. The server still validates and normalizes every upload.
async function prepareUpload(file: File): Promise<Blob> {
  if (file.type === "image/svg+xml" || file.size <= UPLOAD_LIMIT || typeof createImageBitmap !== "function") return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.9));
  return blob ?? file;
}

export function MediaField({
  kind,
  title,
  description,
  image,
  copy,
  enabled,
  shape = "square",
}: {
  kind: "photo" | "hero" | "logo";
  title: string;
  description?: string;
  image: AdminSiteMedia;
  copy: MediaCopy;
  enabled: boolean;
  shape?: "square" | "portrait" | "landscape";
}) {
  const router = useRouter();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploadState, upload, uploading] = useActionState(uploadSiteMediaAction, initialMediaState);
  const [removeState, remove, removing] = useActionState(removeSiteMediaAction, initialMediaState);
  const [lastAction, setLastAction] = useState<"upload" | "remove">("upload");
  const latest: MediaActionState = lastAction === "remove" ? removeState : uploadState;

  useEffect(() => {
    if (["success", "removed", "cache-error"].includes(uploadState.status) || ["removed", "cache-error"].includes(removeState.status)) router.refresh();
  }, [router, uploadState, removeState]);

  async function onFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.set("kind", kind);
    formData.set("file", await prepareUpload(file), file.name);
    setLastAction("upload");
    startTransition(() => upload(formData));
    event.target.value = "";
  }

  const busy = uploading || removing;
  const message = latest.status === "idle" ? null : copy.status[latest.status];

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-sm font-medium">{title}</p>
        {description ? <p className="mt-1 text-sm leading-6 text-muted-foreground">{description}</p> : null}
      </div>
      <div
        className={cn(
          "relative grid place-items-center overflow-hidden rounded-xl border border-border bg-muted/40",
          shape === "portrait" ? "aspect-[4/5] max-w-56" : shape === "landscape" ? "aspect-[16/7]" : "aspect-square max-w-40",
          kind === "logo" && "bg-[conic-gradient(var(--muted)_25%,transparent_0_50%,var(--muted)_0_75%,transparent_0)] bg-[length:16px_16px]",
        )}
      >
        {image ? (
          <Image
            src={image.url}
            alt=""
            width={image.width}
            height={image.height}
            unoptimized
            className={cn("size-full", kind === "logo" ? "object-contain p-4" : "object-cover")}
          />
        ) : (
          <span className="flex flex-col items-center gap-2 text-xs text-muted-foreground">
            <ImageIcon className="size-6" aria-hidden="true" />
            {copy.none}
          </span>
        )}
      </div>
      <p className="text-xs leading-5 text-muted-foreground">{kind === "logo" ? copy.logoFormats : copy.formats}</p>
      <div className="flex flex-wrap gap-2">
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          className="sr-only"
          accept={kind === "logo" ? "image/svg+xml,image/png,image/jpeg,image/webp" : "image/png,image/jpeg,image/webp"}
          onChange={onFileChange}
          disabled={!enabled || busy}
          aria-label={`${image ? copy.replace : copy.upload}: ${title}`}
        />
        <Button type="button" variant="outline" size="sm" disabled={!enabled || busy} onClick={() => inputRef.current?.click()}>
          <UploadIcon />
          {uploading ? copy.uploading : image ? copy.replace : copy.upload}
        </Button>
        {image ? (
          <form action={(formData) => { setLastAction("remove"); remove(formData); }}>
            <input type="hidden" name="kind" value={kind} />
            <Button type="submit" variant="ghost" size="sm" disabled={!enabled || busy}>
              <Trash2Icon />
              {removing ? copy.removing : copy.remove}
            </Button>
          </form>
        ) : null}
      </div>
      {message ? <FormStatus tone={statusTone(latest.status)}>{message}</FormStatus> : null}
    </div>
  );
}
