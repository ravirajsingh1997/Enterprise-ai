export interface MemoryConfig {
  shortTermRetentionDays: number;
  longTermRetentionDays: number;
  entityMemoryEnabled: boolean;
  maxContextItems: number;
}

export const memoryConfig: MemoryConfig = {
  shortTermRetentionDays: 7,
  longTermRetentionDays: 3650,
  entityMemoryEnabled: true,
  maxContextItems: 50,
};
