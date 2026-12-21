-- General feedback from the in-app prompt: where it came from and what to improve first.
ALTER TABLE "ProductFeedback" ADD COLUMN "source" TEXT NOT NULL DEFAULT 'session';
ALTER TABLE "ProductFeedback" ADD COLUMN "area" TEXT;
