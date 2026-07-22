export interface SecurityConfig {
  jwtSecret: string;
  sessionSecret: string;
  allowedRoles: string[];
  auditLogEnabled: boolean;
}

export const securityConfig: SecurityConfig = {
  jwtSecret: process.env.JWT_SECRET ?? "changeme",
  sessionSecret: process.env.SESSION_SECRET ?? "changeme",
  allowedRoles: ["ceo", "board-member", "admin"],
  auditLogEnabled: true,
};
