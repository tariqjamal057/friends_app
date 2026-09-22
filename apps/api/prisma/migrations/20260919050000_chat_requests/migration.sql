-- Private chat requests (viewer -> creator; accepted opens a DM thread).
CREATE TABLE "chat_requests" (
    "id" TEXT NOT NULL,
    "creatorId" TEXT NOT NULL,
    "viewerId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'requested',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chat_requests_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "chat_requests_creatorId_viewerId_key" ON "chat_requests"("creatorId", "viewerId");
CREATE INDEX "chat_requests_creatorId_status_idx" ON "chat_requests"("creatorId", "status");

ALTER TABLE "chat_requests" ADD CONSTRAINT "chat_requests_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "chat_requests" ADD CONSTRAINT "chat_requests_viewerId_fkey" FOREIGN KEY ("viewerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
