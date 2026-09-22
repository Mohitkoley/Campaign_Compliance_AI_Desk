"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Loader2 } from "lucide-react";

import {
  labelTextOptions,
  planLabel,
  type LabelPosition,
  type LabelText,
} from "@/lib/media/label-spec";

/**
 * Renders a compliant AI/synthetic label onto an image and hands back a
 * publish-ready file.
 *
 * Compositing happens in the browser on purpose: the original image is
 * already downloaded to show a preview, canvas gives an exact live view of
 * what the label will look like, and nothing has to be re-encoded server-side
 * for a preview the team may adjust several times before saving.
 */
export function LabelEditor({
  imageUrl,
  fileName,
  onSave,
}: {
  imageUrl: string;
  fileName: string;
  onSave: (payload: {
    dataUrl: string;
    labelText: string;
    position: LabelPosition;
    disclosure: string;
    coveragePercent: number;
    width: number;
    height: number;
  }) => Promise<void>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);

  const [labelText, setLabelText] = useState<LabelText>("AI-Generated");
  const [position, setPosition] = useState<LabelPosition>("bottom");
  const [disclosure, setDisclosure] = useState("");
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);
  const [coverage, setCoverage] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const image = imageRef.current;

    if (!canvas || !image) return;

    const width = image.naturalWidth;
    const height = image.naturalHeight;

    canvas.width = width;
    canvas.height = height;

    const graphics = canvas.getContext("2d");
    if (!graphics) return;

    graphics.drawImage(image, 0, 0, width, height);

    const hasDisclosure = disclosure.trim().length > 0;
    const plan = planLabel({ width, height, hasDisclosure });
    const bandTop = position === "top" ? 0 : height - plan.bandHeight;

    graphics.fillStyle = "rgba(0, 0, 0, 0.82)";
    graphics.fillRect(0, bandTop, width, plan.bandHeight);

    graphics.fillStyle = "#ffffff";
    graphics.textBaseline = "middle";
    graphics.textAlign = "left";

    if (hasDisclosure) {
      graphics.font = `700 ${plan.fontSize}px system-ui, sans-serif`;
      graphics.fillText(labelText, plan.paddingX, bandTop + plan.bandHeight * 0.36);

      graphics.font = `400 ${plan.disclosureFontSize}px system-ui, sans-serif`;
      graphics.fillText(disclosure.trim(), plan.paddingX, bandTop + plan.bandHeight * 0.72);
    } else {
      graphics.font = `700 ${plan.fontSize}px system-ui, sans-serif`;
      graphics.fillText(labelText, plan.paddingX, bandTop + plan.bandHeight / 2);
    }

    setDimensions({ width, height });
    setCoverage(plan.coverageRatio * 100);
  }, [disclosure, labelText, position]);

  useEffect(() => {
    const image = new Image();
    // The signed storage URL is cross-origin; without this the canvas is
    // tainted and toDataURL throws.
    image.crossOrigin = "anonymous";
    image.onload = () => {
      imageRef.current = image;
      draw();
    };
    image.onerror = () =>
      setLoadError("The image could not be loaded for editing. Try reloading the page.");
    image.src = imageUrl;

    return () => {
      image.onload = null;
      image.onerror = null;
    };
  }, [imageUrl, draw]);

  useEffect(() => {
    if (imageRef.current) draw();
  }, [draw]);

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const link = document.createElement("a");
    link.download = `labelled-${fileName}`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const handleSave = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !dimensions) return;

    setSaving(true);
    setSaveError(null);

    try {
      await onSave({
        dataUrl: canvas.toDataURL("image/png"),
        labelText,
        position,
        disclosure: disclosure.trim(),
        coveragePercent: Number(coverage.toFixed(2)),
        width: dimensions.width,
        height: dimensions.height,
      });
      setSaved(true);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "The labelled file could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  if (loadError) {
    return (
      <p className="rounded-md border border-border bg-surface-strong p-4 text-sm text-muted-foreground">
        {loadError}
      </p>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
      <div className="space-y-4">
        <label className="block">
          <span className="text-sm font-medium">Label text</span>
          <select
            value={labelText}
            onChange={(event) => setLabelText(event.target.value as LabelText)}
            className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
          >
            {labelTextOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="text-sm font-medium">Position</span>
          <select
            value={position}
            onChange={(event) => setPosition(event.target.value as LabelPosition)}
            className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
          >
            <option value="bottom">Bottom</option>
            <option value="top">Top</option>
          </select>
        </label>

        <label className="block">
          <span className="text-sm font-medium">Responsible entity</span>
          <input
            value={disclosure}
            onChange={(event) => setDisclosure(event.target.value)}
            placeholder="Generated by [party media cell]"
            className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
          />
          <span className="mt-1 block text-xs text-muted-foreground">
            Shown under the label. It may also be carried in the caption or
            metadata instead.
          </span>
        </label>

        <div className="rounded-md border border-border bg-surface-strong p-3 text-sm">
          <p>
            Band covers{" "}
            <span className="font-semibold">{coverage.toFixed(1)}%</span> of the
            image height.
          </p>
          {dimensions ? (
            <p className="mt-1 text-xs text-muted-foreground">
              {dimensions.width} × {dimensions.height} px
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground disabled:opacity-70"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            {saving ? "Saving..." : "Save labelled version"}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-2 rounded-md border border-border px-4 py-2 text-sm font-medium"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Download
          </button>
        </div>

        {saveError ? <p className="text-sm text-danger">{saveError}</p> : null}
        {saved ? (
          <p className="text-sm text-muted-foreground">
            Saved to the evidence vault alongside the original.
          </p>
        ) : null}

        <p className="text-xs text-muted-foreground">
          Applying a label is not a compliance decision. A human reviewer still
          confirms whether this creative needs one and whether the wording fits.
        </p>
      </div>

      <div className="rounded-lg border border-border bg-background p-3">
        <canvas ref={canvasRef} className="h-auto w-full rounded-md" />
      </div>
    </div>
  );
}
