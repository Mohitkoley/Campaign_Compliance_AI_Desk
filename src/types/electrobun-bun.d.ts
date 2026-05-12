declare module "electrobun/bun" {
  export type ApplicationMenuItemConfig = {
    label?: string;
    role?: string;
    type?: "separator";
    submenu?: ApplicationMenuItemConfig[];
  } & Record<string, unknown>;

  export const ApplicationMenu: {
    setApplicationMenu(menu: ApplicationMenuItemConfig[]): void;
  };

  export type BrowserWindowOptions = {
    title?: string;
    url?: string;
    frame?: {
      width?: number;
      height?: number;
      x?: number;
      y?: number;
    };
  } & Record<string, unknown>;

  export class BrowserWindow {
    constructor(options: BrowserWindowOptions);
  }
}
