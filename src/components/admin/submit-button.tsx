"use client";

import { LoaderCircleIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";

// Submit button for forms without their own state: it shows the work in progress and
// cannot be pressed twice. A card can dim itself with `has-data-pending:`.
export function SubmitButton({ icon, children, disabled, ...props }: Omit<ComponentProps<typeof Button>, "type"> & { icon?: ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending || disabled} aria-busy={pending || undefined} data-pending={pending || undefined} {...props}>
      {pending ? <LoaderCircleIcon className="animate-spin" /> : icon}
      {children}
    </Button>
  );
}
