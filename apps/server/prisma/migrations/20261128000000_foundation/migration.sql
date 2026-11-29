-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "ThemePack" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "entitlementKey" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ThemePack_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Category" (
    "id" UUID NOT NULL,
    "packId" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Item" (
    "id" UUID NOT NULL,
    "categoryId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "normalizedName" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "contentVersion" TEXT NOT NULL,

    CONSTRAINT "Item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GuestSession" (
    "id" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "GuestSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Lobby" (
    "id" UUID NOT NULL,
    "code" VARCHAR(6) NOT NULL,
    "hostMemberId" UUID,
    "status" TEXT NOT NULL,
    "settings" JSONB NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "snapshot" JSONB NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Lobby_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LobbyMember" (
    "id" UUID NOT NULL,
    "lobbyId" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "displayName" VARCHAR(20) NOT NULL,
    "avatarId" TEXT NOT NULL,
    "seat" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "disconnectedAt" TIMESTAMPTZ(3),

    CONSTRAINT "LobbyMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Game" (
    "id" UUID NOT NULL,
    "lobbyId" UUID NOT NULL,
    "settingsSnapshot" JSONB NOT NULL,
    "status" TEXT NOT NULL,
    "startedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Game_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GamePlayer" (
    "id" UUID NOT NULL,
    "gameId" UUID NOT NULL,
    "memberId" UUID NOT NULL,
    "seat" INTEGER NOT NULL,
    "forfeitedAt" TIMESTAMPTZ(3),

    CONSTRAINT "GamePlayer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Round" (
    "id" UUID NOT NULL,
    "gameId" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "categoryId" UUID NOT NULL,
    "categoryNameSnapshot" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "privateQueue" JSONB NOT NULL,
    "deadline" TIMESTAMPTZ(3),

    CONSTRAINT "Round_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoundPlayer" (
    "id" UUID NOT NULL,
    "roundId" UUID NOT NULL,
    "gamePlayerId" UUID NOT NULL,
    "balance" INTEGER NOT NULL,

    CONSTRAINT "RoundPlayer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Auction" (
    "id" UUID NOT NULL,
    "roundId" UUID NOT NULL,
    "sequence" INTEGER NOT NULL,
    "itemId" UUID NOT NULL,
    "itemNameSnapshot" TEXT NOT NULL,
    "ratingSnapshot" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "winnerId" UUID,
    "price" INTEGER,
    "reason" TEXT,

    CONSTRAINT "Auction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Bid" (
    "id" UUID NOT NULL,
    "auctionId" UUID NOT NULL,
    "playerId" UUID NOT NULL,
    "amount" INTEGER NOT NULL,
    "actionId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Bid_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CollectionEntry" (
    "id" UUID NOT NULL,
    "roundPlayerId" UUID NOT NULL,
    "auctionId" UUID NOT NULL,
    "slotIndex" INTEGER NOT NULL,
    "price" INTEGER NOT NULL,
    "itemId" UUID NOT NULL,
    "ratingSnapshot" INTEGER NOT NULL,

    CONSTRAINT "CollectionEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Vote" (
    "id" UUID NOT NULL,
    "roundId" UUID NOT NULL,
    "voterId" UUID NOT NULL,
    "recipientId" UUID NOT NULL,
    "status" TEXT NOT NULL,

    CONSTRAINT "Vote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoundResult" (
    "roundId" UUID NOT NULL,
    "gamePlayerId" UUID NOT NULL,
    "baseScore" INTEGER NOT NULL,
    "voteCount" INTEGER NOT NULL,
    "bonusScore" INTEGER NOT NULL,
    "totalScore" INTEGER NOT NULL,
    "placement" INTEGER,

    CONSTRAINT "RoundResult_pkey" PRIMARY KEY ("roundId","gamePlayerId")
);

-- CreateTable
CREATE TABLE "GameResult" (
    "gameId" UUID NOT NULL,
    "gamePlayerId" UUID NOT NULL,
    "totalScore" INTEGER NOT NULL,
    "placement" INTEGER,
    "winner" BOOLEAN NOT NULL,
    "forfeited" BOOLEAN NOT NULL,

    CONSTRAINT "GameResult_pkey" PRIMARY KEY ("gameId","gamePlayerId")
);

-- CreateTable
CREATE TABLE "ActionReceipt" (
    "sessionId" UUID NOT NULL,
    "actionId" UUID NOT NULL,
    "response" JSONB NOT NULL,
    "revision" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActionReceipt_pkey" PRIMARY KEY ("sessionId","actionId")
);

-- CreateTable
CREATE TABLE "Entitlement" (
    "id" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "platform" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "storeTransactionRef" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "verifiedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Entitlement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ThemePack_slug_key" ON "ThemePack"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Category_packId_slug_key" ON "Category"("packId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "Item_categoryId_normalizedName_key" ON "Item"("categoryId", "normalizedName");

-- CreateIndex
CREATE UNIQUE INDEX "GuestSession_tokenHash_key" ON "GuestSession"("tokenHash");

-- CreateIndex
CREATE INDEX "GuestSession_expiresAt_idx" ON "GuestSession"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Lobby_code_key" ON "Lobby"("code");

-- CreateIndex
CREATE INDEX "Lobby_status_updatedAt_idx" ON "Lobby"("status", "updatedAt");

-- CreateIndex
CREATE INDEX "LobbyMember_sessionId_idx" ON "LobbyMember"("sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "LobbyMember_lobbyId_id_key" ON "LobbyMember"("lobbyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "LobbyMember_lobbyId_sessionId_key" ON "LobbyMember"("lobbyId", "sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "LobbyMember_lobbyId_seat_key" ON "LobbyMember"("lobbyId", "seat");

-- CreateIndex
CREATE INDEX "Game_lobbyId_idx" ON "Game"("lobbyId");

-- CreateIndex
CREATE INDEX "GamePlayer_memberId_idx" ON "GamePlayer"("memberId");

-- CreateIndex
CREATE UNIQUE INDEX "GamePlayer_gameId_memberId_key" ON "GamePlayer"("gameId", "memberId");

-- CreateIndex
CREATE UNIQUE INDEX "GamePlayer_gameId_seat_key" ON "GamePlayer"("gameId", "seat");

-- CreateIndex
CREATE INDEX "Round_categoryId_idx" ON "Round"("categoryId");

-- CreateIndex
CREATE INDEX "Round_deadline_idx" ON "Round"("deadline");

-- CreateIndex
CREATE UNIQUE INDEX "Round_gameId_number_key" ON "Round"("gameId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "Round_gameId_categoryId_key" ON "Round"("gameId", "categoryId");

-- CreateIndex
CREATE INDEX "RoundPlayer_gamePlayerId_idx" ON "RoundPlayer"("gamePlayerId");

-- CreateIndex
CREATE UNIQUE INDEX "RoundPlayer_roundId_gamePlayerId_key" ON "RoundPlayer"("roundId", "gamePlayerId");

-- CreateIndex
CREATE UNIQUE INDEX "RoundPlayer_roundId_id_key" ON "RoundPlayer"("roundId", "id");

-- CreateIndex
CREATE INDEX "Auction_itemId_idx" ON "Auction"("itemId");

-- CreateIndex
CREATE INDEX "Auction_winnerId_idx" ON "Auction"("winnerId");

-- CreateIndex
CREATE UNIQUE INDEX "Auction_roundId_sequence_key" ON "Auction"("roundId", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "Auction_roundId_itemId_key" ON "Auction"("roundId", "itemId");

-- CreateIndex
CREATE INDEX "Bid_playerId_idx" ON "Bid"("playerId");

-- CreateIndex
CREATE UNIQUE INDEX "Bid_auctionId_playerId_actionId_key" ON "Bid"("auctionId", "playerId", "actionId");

-- CreateIndex
CREATE UNIQUE INDEX "CollectionEntry_auctionId_key" ON "CollectionEntry"("auctionId");

-- CreateIndex
CREATE INDEX "CollectionEntry_itemId_idx" ON "CollectionEntry"("itemId");

-- CreateIndex
CREATE UNIQUE INDEX "CollectionEntry_roundPlayerId_slotIndex_key" ON "CollectionEntry"("roundPlayerId", "slotIndex");

-- CreateIndex
CREATE INDEX "Vote_roundId_recipientId_idx" ON "Vote"("roundId", "recipientId");

-- CreateIndex
CREATE UNIQUE INDEX "Vote_roundId_voterId_key" ON "Vote"("roundId", "voterId");

-- CreateIndex
CREATE INDEX "RoundResult_gamePlayerId_idx" ON "RoundResult"("gamePlayerId");

-- CreateIndex
CREATE INDEX "GameResult_gamePlayerId_idx" ON "GameResult"("gamePlayerId");

-- CreateIndex
CREATE UNIQUE INDEX "Entitlement_storeTransactionRef_key" ON "Entitlement"("storeTransactionRef");

-- CreateIndex
CREATE INDEX "Entitlement_sessionId_idx" ON "Entitlement"("sessionId");

-- AddForeignKey
ALTER TABLE "Category" ADD CONSTRAINT "Category_packId_fkey" FOREIGN KEY ("packId") REFERENCES "ThemePack"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Item" ADD CONSTRAINT "Item_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lobby" ADD CONSTRAINT "Lobby_id_hostMemberId_fkey" FOREIGN KEY ("id", "hostMemberId") REFERENCES "LobbyMember"("lobbyId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "LobbyMember" ADD CONSTRAINT "LobbyMember_lobbyId_fkey" FOREIGN KEY ("lobbyId") REFERENCES "Lobby"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LobbyMember" ADD CONSTRAINT "LobbyMember_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "GuestSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Game" ADD CONSTRAINT "Game_lobbyId_fkey" FOREIGN KEY ("lobbyId") REFERENCES "Lobby"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GamePlayer" ADD CONSTRAINT "GamePlayer_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GamePlayer" ADD CONSTRAINT "GamePlayer_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "LobbyMember"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Round" ADD CONSTRAINT "Round_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Round" ADD CONSTRAINT "Round_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoundPlayer" ADD CONSTRAINT "RoundPlayer_roundId_fkey" FOREIGN KEY ("roundId") REFERENCES "Round"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoundPlayer" ADD CONSTRAINT "RoundPlayer_gamePlayerId_fkey" FOREIGN KEY ("gamePlayerId") REFERENCES "GamePlayer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Auction" ADD CONSTRAINT "Auction_roundId_fkey" FOREIGN KEY ("roundId") REFERENCES "Round"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Auction" ADD CONSTRAINT "Auction_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Auction" ADD CONSTRAINT "Auction_roundId_winnerId_fkey" FOREIGN KEY ("roundId", "winnerId") REFERENCES "RoundPlayer"("roundId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Bid" ADD CONSTRAINT "Bid_auctionId_fkey" FOREIGN KEY ("auctionId") REFERENCES "Auction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bid" ADD CONSTRAINT "Bid_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "RoundPlayer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CollectionEntry" ADD CONSTRAINT "CollectionEntry_roundPlayerId_fkey" FOREIGN KEY ("roundPlayerId") REFERENCES "RoundPlayer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CollectionEntry" ADD CONSTRAINT "CollectionEntry_auctionId_fkey" FOREIGN KEY ("auctionId") REFERENCES "Auction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CollectionEntry" ADD CONSTRAINT "CollectionEntry_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vote" ADD CONSTRAINT "Vote_roundId_fkey" FOREIGN KEY ("roundId") REFERENCES "Round"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vote" ADD CONSTRAINT "Vote_roundId_voterId_fkey" FOREIGN KEY ("roundId", "voterId") REFERENCES "RoundPlayer"("roundId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Vote" ADD CONSTRAINT "Vote_roundId_recipientId_fkey" FOREIGN KEY ("roundId", "recipientId") REFERENCES "RoundPlayer"("roundId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "RoundResult" ADD CONSTRAINT "RoundResult_roundId_fkey" FOREIGN KEY ("roundId") REFERENCES "Round"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoundResult" ADD CONSTRAINT "RoundResult_gamePlayerId_fkey" FOREIGN KEY ("gamePlayerId") REFERENCES "GamePlayer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameResult" ADD CONSTRAINT "GameResult_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameResult" ADD CONSTRAINT "GameResult_gamePlayerId_fkey" FOREIGN KEY ("gamePlayerId") REFERENCES "GamePlayer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActionReceipt" ADD CONSTRAINT "ActionReceipt_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "GuestSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Entitlement" ADD CONSTRAINT "Entitlement_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "GuestSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Constraints not expressed in the Prisma model.
ALTER TABLE "Lobby" ADD CONSTRAINT "Lobby_code_format" CHECK ("code" ~ '^[A-Z0-9]{6}$');
ALTER TABLE "Item" ADD CONSTRAINT "Item_rating_range" CHECK ("rating" BETWEEN 0 AND 100);
ALTER TABLE "RoundPlayer" ADD CONSTRAINT "RoundPlayer_balance_nonnegative" CHECK ("balance" >= 0);
ALTER TABLE "Auction" ADD CONSTRAINT "Auction_rating_range" CHECK ("ratingSnapshot" BETWEEN 0 AND 100);
ALTER TABLE "Auction" ADD CONSTRAINT "Auction_price_nonnegative" CHECK ("price" >= 0);
ALTER TABLE "Bid" ADD CONSTRAINT "Bid_amount_positive" CHECK ("amount" > 0);
ALTER TABLE "CollectionEntry" ADD CONSTRAINT "CollectionEntry_price_nonnegative" CHECK ("price" >= 0);
ALTER TABLE "CollectionEntry" ADD CONSTRAINT "CollectionEntry_rating_range" CHECK ("ratingSnapshot" BETWEEN 0 AND 100);
ALTER TABLE "Vote" ADD CONSTRAINT "Vote_different_players" CHECK ("voterId" <> "recipientId");
