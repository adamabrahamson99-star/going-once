DROP INDEX "LobbyMember_lobbyId_sessionId_key";
DROP INDEX "LobbyMember_lobbyId_seat_key";
CREATE UNIQUE INDEX "LobbyMember_live_session" ON "LobbyMember"("lobbyId","sessionId") WHERE status <> 'archived';
CREATE UNIQUE INDEX "LobbyMember_live_seat" ON "LobbyMember"("lobbyId","seat") WHERE status <> 'archived';
