export interface DatabaseConfig {
  url: string;
  poolMin: number;
  poolMax: number;
}

export const databaseConfig: DatabaseConfig = {
  url: process.env.DATABASE_URL ?? "postgres://ceo_agent:changeme@localhost:5432/ceo_agent",
  poolMin: Number(process.env.DATABASE_POOL_MIN ?? 2),
  poolMax: Number(process.env.DATABASE_POOL_MAX ?? 10),
};
