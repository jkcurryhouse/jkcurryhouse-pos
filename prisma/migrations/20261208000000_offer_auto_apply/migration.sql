-- Spend-more nudge + automatic discount for collection orders (website and POS)
ALTER TABLE "Offer" ADD COLUMN "autoApply" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Offer" ADD COLUMN "nudgeAt" DOUBLE PRECISION;

-- Counting a customer's previous orders (POS shows "Priya Shah · 8 previous orders")
CREATE INDEX "Order_customerId_idx" ON "Order"("customerId");
