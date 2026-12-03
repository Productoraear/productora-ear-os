-- CreateTable
CREATE TABLE "home_acts" (
    "id" TEXT NOT NULL,
    "orderIndex" INTEGER NOT NULL DEFAULT 0,
    "verticalKey" TEXT NOT NULL DEFAULT 'musica',
    "title" TEXT NOT NULL,
    "subtitle" TEXT NOT NULL,
    "badgeText" TEXT,
    "imageUrl" TEXT NOT NULL,
    "destinationUrl" TEXT NOT NULL,
    "kpiMetrics" JSONB NOT NULL DEFAULT '[]',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "home_acts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_home_act_order" ON "home_acts"("orderIndex");
