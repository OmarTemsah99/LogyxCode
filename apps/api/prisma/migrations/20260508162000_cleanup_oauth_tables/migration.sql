-- DropForeignKey
ALTER TABLE "OauthApplication" DROP CONSTRAINT "OauthApplication_userId_fkey";

-- DropForeignKey
ALTER TABLE "OauthAccessToken" DROP CONSTRAINT "OauthAccessToken_clientId_fkey";

-- DropForeignKey
ALTER TABLE "OauthAccessToken" DROP CONSTRAINT "OauthAccessToken_userId_fkey";

-- DropForeignKey
ALTER TABLE "OauthAccessToken" DROP CONSTRAINT "OauthAccessToken_sessionId_fkey";

-- DropForeignKey
ALTER TABLE "OauthAccessToken" DROP CONSTRAINT "OauthAccessToken_refreshId_fkey";

-- DropForeignKey
ALTER TABLE "OauthAccessToken" DROP CONSTRAINT "OauthAccessToken_oauthApplicationId_fkey";

-- DropForeignKey
ALTER TABLE "OauthConsent" DROP CONSTRAINT "OauthConsent_clientId_fkey";

-- DropForeignKey
ALTER TABLE "OauthConsent" DROP CONSTRAINT "OauthConsent_userId_fkey";

-- DropForeignKey
ALTER TABLE "OauthConsent" DROP CONSTRAINT "OauthConsent_oauthApplicationId_fkey";

-- DropForeignKey
ALTER TABLE "oauthClient" DROP CONSTRAINT "oauthClient_userId_fkey";

-- DropForeignKey
ALTER TABLE "oauthRefreshToken" DROP CONSTRAINT "oauthRefreshToken_clientId_fkey";

-- DropForeignKey
ALTER TABLE "oauthRefreshToken" DROP CONSTRAINT "oauthRefreshToken_sessionId_fkey";

-- DropForeignKey
ALTER TABLE "oauthRefreshToken" DROP CONSTRAINT "oauthRefreshToken_userId_fkey";

-- DropForeignKey
ALTER TABLE "oauthCode" DROP CONSTRAINT "oauthCode_clientId_fkey";

-- DropForeignKey
ALTER TABLE "oauthCode" DROP CONSTRAINT "oauthCode_userId_fkey";

-- DropTable
DROP TABLE "OauthApplication";

-- DropTable
DROP TABLE "OauthAccessToken";

-- DropTable
DROP TABLE "OauthConsent";

-- DropTable
DROP TABLE "jwks";

-- DropTable
DROP TABLE "oauthClient";

-- DropTable
DROP TABLE "oauthRefreshToken";

-- DropTable
DROP TABLE "oauthCode";
