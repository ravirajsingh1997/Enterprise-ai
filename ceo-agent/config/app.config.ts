export interface AppConfig {
  name: string;
  env: "development" | "staging" | "production";
  port: number;
  logLevel: "debug" | "info" | "warn" | "error";
}

export const appConfig: AppConfig = {
  name: "ceo-agent",
  env: (process.env.NODE_ENV as AppConfig["env"]) ?? "development",
  port: Number(process.env.PORT ?? 4000),
  logLevel: (process.env.LOG_LEVEL as AppConfig["logLevel"]) ?? "info",
};
