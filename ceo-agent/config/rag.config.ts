export interface RagConfig {
  vectorDbUrl: string;
  collection: string;
  topK: number;
  similarityThreshold: number;
  hybridSearchEnabled: boolean;
}

export const ragConfig: RagConfig = {
  vectorDbUrl: process.env.VECTOR_DB_URL ?? "http://localhost:6333",
  collection: process.env.VECTOR_DB_COLLECTION ?? "ceo_agent_knowledge",
  topK: 8,
  similarityThreshold: 0.75,
  hybridSearchEnabled: true,
};
