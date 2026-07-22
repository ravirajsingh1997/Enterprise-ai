/**
 * Minimal structured logger for the Business Framework Library.
 *
 * No external logging dependency is introduced here — the rest of the
 * codebase has no logging library installed yet, so this wraps console
 * output in a consistent structured-JSON shape. Swap the transport for a
 * shared logger once one exists at the application level; call sites should
 * not need to change (see docs/libraries/framework-library.md).
 *
 * Never pass raw enterprise data (KPI values, financials, customer data) as
 * `fields` — only identifiers, decisions, and reasons.
 */

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogFields {
  readonly [key: string]: string | number | boolean | readonly string[] | undefined;
}

function write(level: LogLevel, event: string, fields: LogFields = {}): void {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    component: "framework-library",
    event,
    ...fields,
  };
  const line = JSON.stringify(entry);
  if (level === "error") {
    // eslint-disable-next-line no-console
    console.error(line);
  } else if (level === "warn") {
    // eslint-disable-next-line no-console
    console.warn(line);
  } else {
    // eslint-disable-next-line no-console
    console.log(line);
  }
}

export const frameworkLibraryLogger = {
  debug: (event: string, fields?: LogFields) => write("debug", event, fields),
  info: (event: string, fields?: LogFields) => write("info", event, fields),
  warn: (event: string, fields?: LogFields) => write("warn", event, fields),
  error: (event: string, fields?: LogFields) => write("error", event, fields),
};
