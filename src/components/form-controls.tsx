"use client";

import { useId, useState } from "react";
import { Loader2, UploadCloud } from "lucide-react";
import { useFormStatus } from "react-dom";

import { cn } from "@/lib/utils";

type SubmitButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  pendingLabel?: string;
};

export function SubmitButton({
  children,
  pendingLabel = "Working...",
  className,
  disabled,
  ...props
}: SubmitButtonProps) {
  const { pending } = useFormStatus();
  const isDisabled = disabled || pending;

  return (
    <button
      {...props}
      disabled={isDisabled}
      aria-disabled={isDisabled}
      className={cn(
        "inline-flex items-center justify-center gap-2 transition-opacity disabled:cursor-not-allowed disabled:opacity-70",
        className,
      )}
    >
      {pending ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          <span>{pendingLabel}</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}

type FileUploadFieldProps = {
  name: string;
  label: string;
  accept?: string;
  helpText?: string;
  className?: string;
};

export function FileUploadField({
  name,
  label,
  accept,
  helpText = "Choose a file to attach.",
  className,
}: FileUploadFieldProps) {
  const inputId = useId();
  const { pending } = useFormStatus();
  const [fileName, setFileName] = useState("");

  return (
    <div className={className}>
      <label className="text-sm font-medium" htmlFor={inputId}>
        {label}
      </label>
      <div className="mt-2 flex items-center gap-3 rounded-md border border-dashed border-border bg-background p-4">
        <UploadCloud className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <input
            id={inputId}
            name={name}
            type="file"
            accept={accept}
            disabled={pending}
            onChange={(event) => {
              setFileName(event.currentTarget.files?.[0]?.name ?? "");
            }}
            className="w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-surface-strong file:px-3 file:py-2 file:text-sm file:font-medium"
          />
          <p className="mt-2 truncate text-xs text-muted-foreground" aria-live="polite">
            {pending
              ? "Uploading with the form..."
              : fileName
                ? `Selected: ${fileName}`
                : helpText}
          </p>
        </div>
      </div>
    </div>
  );
}
