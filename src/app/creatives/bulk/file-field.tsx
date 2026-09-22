"use client";

import { useId, useState } from "react";
import { UploadCloud } from "lucide-react";
import { useFormStatus } from "react-dom";

/**
 * Multi-file picker for a batch.
 *
 * The shared FileUploadField is single-file, and a batch needs the selected
 * count visible before submitting: a team dropping a folder should see how
 * many creatives they are about to spend analysis on.
 */
export function BulkFileField() {
  const inputId = useId();
  const { pending } = useFormStatus();
  const [selected, setSelected] = useState<string[]>([]);

  return (
    <div className="mt-5">
      <label className="text-sm font-medium" htmlFor={inputId}>
        Creative files
      </label>
      <div className="mt-2 rounded-md border border-dashed border-border bg-background p-4">
        <div className="flex items-start gap-3">
          <UploadCloud className="mt-1 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <input
              id={inputId}
              name="files"
              type="file"
              multiple
              required
              disabled={pending}
              accept="image/*,.pdf,video/*,audio/*"
              onChange={(event) =>
                setSelected(Array.from(event.currentTarget.files ?? []).map((file) => file.name))
              }
              className="w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-surface-strong file:px-3 file:py-2 file:text-sm file:font-medium"
            />
            <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">
              {pending
                ? `Analyzing ${selected.length} file(s)...`
                : selected.length > 0
                  ? `${selected.length} file(s) selected`
                  : "Select up to 25 files. Images, PDFs, audio, and video."}
            </p>
          </div>
        </div>

        {selected.length > 0 && !pending ? (
          <ul className="mt-3 max-h-40 space-y-1 overflow-y-auto border-t border-border pt-3 text-xs text-muted-foreground">
            {selected.map((name) => (
              <li key={name} className="truncate">
                {name}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
