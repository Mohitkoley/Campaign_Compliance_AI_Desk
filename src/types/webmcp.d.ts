type WebMcpInputSchema = {
  type: "object";
  properties?: Record<string, unknown>;
  required?: string[];
  additionalProperties?: boolean;
};

type WebMcpTool = {
  name: string;
  title?: string;
  description: string;
  inputSchema: WebMcpInputSchema;
  annotations?: {
    readOnlyHint?: boolean;
    untrustedContentHint?: boolean;
    consequentialHint?: boolean;
    debugging?: boolean;
  };
  execute: (
    input: Record<string, unknown>,
    context: { signal: AbortSignal },
  ) => unknown | Promise<unknown>;
};

type WebMcpRegistrationOptions = {
  signal?: AbortSignal;
};

interface Document {
  /** Experimental WebMCP API, available only in supporting browsers. */
  modelContext?: {
    registerTool(
      tool: WebMcpTool,
      options?: WebMcpRegistrationOptions,
    ): Promise<void>;
  };
}
