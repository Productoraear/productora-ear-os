-- Spector Editorial Pro · Bloque 1 (Aditivo: 0 DROP, 0 alteraciones destructivas)

CREATE TABLE IF NOT EXISTS "editorial_case_studies" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "clientName" TEXT NOT NULL,
  "sector" TEXT NOT NULL,
  "headline" TEXT NOT NULL,
  "problemTitle" TEXT NOT NULL,
  "problemBody" TEXT NOT NULL,
  "solutionTitle" TEXT NOT NULL,
  "solutionBody" TEXT NOT NULL,
  "metricsJson" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "ceoQuote" TEXT NOT NULL,
  "ceoName" TEXT NOT NULL,
  "ceoRole" TEXT NOT NULL,
  "published" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "editorial_case_studies_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "editorial_case_studies_slug_key"
  ON "editorial_case_studies"("slug");
CREATE INDEX IF NOT EXISTS "idx_editorial_case_published"
  ON "editorial_case_studies"("published", "updatedAt");

CREATE TABLE IF NOT EXISTS "editorial_team_members" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "roleLabel" TEXT NOT NULL,
  "bio" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "isFeaturedContact" BOOLEAN NOT NULL DEFAULT false,
  "published" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "editorial_team_members_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "idx_editorial_team_published_order"
  ON "editorial_team_members"("published", "sortOrder");

CREATE TABLE IF NOT EXISTS "editorial_metric_bindings" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "suffix" TEXT NOT NULL DEFAULT '',
  "sourceMode" TEXT NOT NULL DEFAULT 'COMPUTED_DB',
  "queryKey" TEXT NOT NULL,
  "manualValue" INTEGER,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "published" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "editorial_metric_bindings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "editorial_metric_bindings_key_key"
  ON "editorial_metric_bindings"("key");
CREATE INDEX IF NOT EXISTS "idx_editorial_metric_published_order"
  ON "editorial_metric_bindings"("published", "sortOrder");

CREATE TABLE IF NOT EXISTS "newsletter_subscribers" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "sourceRoute" TEXT NOT NULL,
  "rgpdAccepted" BOOLEAN NOT NULL DEFAULT true,
  "rgpdAcceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "newsletter_subscribers_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "newsletter_subscribers_email_key"
  ON "newsletter_subscribers"("email");
CREATE INDEX IF NOT EXISTS "idx_newsletter_active_created"
  ON "newsletter_subscribers"("active", "createdAt");
