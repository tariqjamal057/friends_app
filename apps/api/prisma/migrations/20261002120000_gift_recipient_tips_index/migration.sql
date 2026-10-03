-- Serves the public "recent tips" feed on a creator's profile: one creator's
-- tips, newest first. The existing indexes cover room, conversation and sender
-- scoping only, so this read had no index behind it.
CREATE INDEX "gifts_recipientId_createdAt_idx" ON "gifts"("recipientId", "createdAt");
