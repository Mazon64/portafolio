"use client";

import { PlusIcon, SaveIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";

import { DeleteForm } from "@/components/admin/delete-form";
import { EmptyState, fieldClassName, FormStatus, statusTone } from "@/components/admin/ui";
import { SocialIcon } from "@/components/portfolio/social-icon";
import { keepValues } from "@/components/admin/keep-form-values";
import { Button } from "@/components/ui/button";
import type { AdminSocialLink } from "@/data/admin/social-links";
import type { AdminCopy } from "@/i18n/admin";
import { socialIconKeys } from "@/lib/site/social";
import { deleteSocialLinkAction, saveSocialLinkAction, type SocialLinkActionState } from "./social-actions";

type SocialCopy = AdminCopy["socialLinks"];
const emptyLink: AdminSocialLink = { id: "", updatedAt: "", slug: "", label: "", detail: "", url: "", iconKey: "", showOnPortfolio: true, order: 0 };

export function SocialLinksEditor({ links, copy, enabled }: { links: AdminSocialLink[]; copy: SocialCopy; enabled: boolean }) {
  const [adding, setAdding] = useState(false);
  // A new link's form unmounts once saved, so its result is shown here.
  const [notice, setNotice] = useState<"success" | "cache-error" | null>(null);
  const nextOrder = links.reduce((max, link) => Math.max(max, link.order + 1), 0);

  return (
    <div className="space-y-4">
      {links.length === 0 && !adding ? <EmptyState title={copy.empty} /> : null}
      {links.map((link) => (
        <SocialLinkForm key={link.id} link={link} copy={copy} enabled={enabled} />
      ))}
      {adding ? (
        <SocialLinkForm link={{ ...emptyLink, order: nextOrder }} copy={copy} enabled={enabled} onSaved={(status) => { setAdding(false); setNotice(status); }} />
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" disabled={!enabled} onClick={() => { setNotice(null); setAdding(true); }}>
            <PlusIcon />
            {copy.create}
          </Button>
          {notice ? <FormStatus tone={statusTone(notice)}>{copy.status[notice]}</FormStatus> : null}
        </div>
      )}
    </div>
  );
}

function SocialLinkForm({ link, copy, enabled, onSaved }: { link: AdminSocialLink; copy: SocialCopy; enabled: boolean; onSaved?: (status: "success" | "cache-error") => void }) {
  const router = useRouter();
  const [state, action, pending] = useActionState<SocialLinkActionState, FormData>(saveSocialLinkAction, { status: "idle", id: link.id || undefined, updatedAt: link.updatedAt || undefined });
  const [iconKey, setIconKey] = useState(link.iconKey);
  const handled = useRef(state);

  useEffect(() => {
    if (handled.current === state) return;
    handled.current = state;
    if (state.status === "success" || state.status === "cache-error") {
      router.refresh();
      onSaved?.(state.status);
    }
  }, [router, state, onSaved]);

  const fieldId = (name: string) => `${link.id || "new"}-${name}`;
  const message = state.status === "idle" ? null : copy.status[state.status];

  return (
    <div className="rounded-xl border border-border bg-background p-5">
      <form action={action} {...keepValues(state.status)} className="grid gap-4 md:grid-cols-[auto_minmax(0,1fr)]">
        <input type="hidden" name="id" value={state.id ?? ""} />
        <input type="hidden" name="updatedAt" value={state.updatedAt ?? ""} />
        <div className="hidden pt-7 text-muted-foreground md:block [&_svg]:size-6" aria-hidden="true">
          <SocialIcon iconKey={iconKey || null} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)]">
          <label className="block text-sm font-medium" htmlFor={fieldId("label")}>
            {copy.label}
            <input id={fieldId("label")} name="label" defaultValue={link.label} required maxLength={60} disabled={!enabled} className={fieldClassName} />
          </label>
          <label className="block text-sm font-medium" htmlFor={fieldId("url")}>
            {copy.url}
            <input id={fieldId("url")} name="url" type="url" defaultValue={link.url} required maxLength={500} placeholder="https://" disabled={!enabled} className={fieldClassName} />
          </label>
          <label className="block text-sm font-medium" htmlFor={fieldId("detail")}>
            {copy.detail}
            <input id={fieldId("detail")} name="detail" defaultValue={link.detail} maxLength={120} disabled={!enabled} className={fieldClassName} />
          </label>
          <label className="block text-sm font-medium" htmlFor={fieldId("iconKey")}>
            {copy.icon}
            <select id={fieldId("iconKey")} name="iconKey" value={iconKey} onChange={(event) => setIconKey(event.target.value)} disabled={!enabled} className={fieldClassName}>
              <option value="">{copy.iconNone}</option>
              {socialIconKeys.map((key) => (
                <option key={key} value={key}>{key}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium" htmlFor={fieldId("order")}>
            {copy.order}
            <input id={fieldId("order")} name="order" type="number" min={0} max={999} defaultValue={link.order} disabled={!enabled} className={fieldClassName} />
          </label>
          <label className="flex items-center gap-3 self-end pb-3 text-sm font-medium">
            <input type="checkbox" name="showOnPortfolio" defaultChecked={link.showOnPortfolio} disabled={!enabled} className="size-4 accent-foreground" />
            {copy.visible}
          </label>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2 xl:col-span-3">
            <Button type="submit" disabled={!enabled || pending}>
              <SaveIcon />
              {pending ? copy.saving : copy.save}
            </Button>
            {message ? <FormStatus tone={statusTone(state.status)}>{message}</FormStatus> : null}
          </div>
        </div>
      </form>
      {state.id && state.updatedAt ? (
        <DeleteForm action={deleteSocialLinkAction} id={state.id} updatedAt={state.updatedAt} label={copy.remove} confirmText={copy.confirmDelete} messages={copy.deleteStatus} />
      ) : null}
    </div>
  );
}
