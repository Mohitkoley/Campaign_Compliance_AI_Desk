declare module "electrobun" {
  export type ElectrobunConfig = {
    app?: {
      name?: string;
      identifier?: string;
      version?: string;
    };
    build?: {
      bun?: {
        entrypoint?: string;
      };
    };
  };
}
