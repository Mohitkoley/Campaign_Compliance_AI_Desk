"use client";

import { LabelEditor } from "./label-editor";
import { saveLabelledCreative } from "./actions";

/**
 * Binds the canvas editor to the save action.
 *
 * The editor is a pure client component so it can be reasoned about on its
 * own; this wrapper is what knows which creative is being labelled.
 */
export function LabelEditorPanel({
  creativeId,
  imageUrl,
  fileName,
}: {
  creativeId: string;
  imageUrl: string;
  fileName: string;
}) {
  return (
    <LabelEditor
      imageUrl={imageUrl}
      fileName={fileName}
      onSave={async (payload) => {
        await saveLabelledCreative({ creativeId, ...payload });
      }}
    />
  );
}
