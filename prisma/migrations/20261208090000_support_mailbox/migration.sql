ALTER TABLE "SupportConversation" ADD COLUMN "mailbox" TEXT;
CREATE INDEX "SupportConversation_mailbox_lastMessageAt_idx" ON "SupportConversation"("mailbox", "lastMessageAt");
