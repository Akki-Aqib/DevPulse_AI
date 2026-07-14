ALTER TABLE "query_messages" ADD COLUMN "prompt_tokens" integer DEFAULT 0 NOT NULL;
ALTER TABLE "query_messages" ADD COLUMN "completion_tokens" integer DEFAULT 0 NOT NULL;
ALTER TABLE "query_messages" ADD COLUMN "model" varchar(50);
ALTER TABLE "query_messages" ADD COLUMN "cost_usd" real DEFAULT 0 NOT NULL;
