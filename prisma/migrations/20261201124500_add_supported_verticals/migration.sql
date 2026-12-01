-- AlterTable: Add polymorphic N-verticals support to providerProfile (Directiva Omega)
ALTER TABLE "providerProfile"
ADD COLUMN IF NOT EXISTS "supportedVerticals" TEXT[] DEFAULT ARRAY['bodas']::TEXT[];
