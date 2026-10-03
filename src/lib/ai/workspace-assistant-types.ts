export type AssistantAction = {
  label: string;
  href: string;
  style?: "primary" | "secondary";
};

export type AssistantUi =
  | {
      type: "metric_grid";
      title?: string;
      items: Array<{ label: string; value: string; detail?: string }>;
    }
  | {
      type: "record_list";
      title?: string;
      items: Array<{
        title: string;
        subtitle?: string;
        badge?: string;
        href?: string;
      }>;
    }
  | {
      type: "alert";
      title: string;
      detail: string;
      tone?: "info" | "warning" | "danger" | "success";
    }
  | {
      type: "action_grid";
      title?: string;
      items: AssistantAction[];
    };

export type AssistantReply = {
  message: string;
  ui?: AssistantUi;
  actions?: AssistantAction[];
  suggestedPrompts?: string[];
};

