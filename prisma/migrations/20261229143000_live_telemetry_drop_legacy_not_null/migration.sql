-- Non-destructive fix: allow Prisma `lat`/`lng` writes when legacy `latitude`/`longitude` columns exist
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'LiveTelemetryPing' AND column_name = 'latitude'
  ) THEN
    ALTER TABLE "LiveTelemetryPing" ALTER COLUMN "latitude" DROP NOT NULL;
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'LiveTelemetryPing' AND column_name = 'longitude'
  ) THEN
    ALTER TABLE "LiveTelemetryPing" ALTER COLUMN "longitude" DROP NOT NULL;
  END IF;
END $$;
