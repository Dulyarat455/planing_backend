/*
  Warnings:

  - You are about to drop the column `state` on the `DieConfirm` table. All the data in the column will be lost.
  - Added the required column `userId` to the `DetailTryScrap` table without a default value. This is not possible if the table is not empty.
  - Added the required column `userId` to the `DieCompleteShot` table without a default value. This is not possible if the table is not empty.
  - Added the required column `stateLoc` to the `DieConfirm` table without a default value. This is not possible if the table is not empty.
  - Added the required column `userId` to the `EngRequestTryDie` table without a default value. This is not possible if the table is not empty.
  - Added the required column `userId` to the `LocDetailTryScrap` table without a default value. This is not possible if the table is not empty.
  - Added the required column `userId` to the `LocDieCompleteShot` table without a default value. This is not possible if the table is not empty.
  - Added the required column `userId` to the `LocEngRequestTryDie` table without a default value. This is not possible if the table is not empty.
  - Added the required column `userId` to the `LocNewDieWaitIpp` table without a default value. This is not possible if the table is not empty.
  - Added the required column `userId` to the `NewDieWaitIpp` table without a default value. This is not possible if the table is not empty.

*/
BEGIN TRY

BEGIN TRAN;

-- AlterTable
ALTER TABLE [dbo].[DetailTryScrap] ADD [userId] INT NOT NULL;

-- AlterTable
ALTER TABLE [dbo].[Die] ADD [state] NVARCHAR(1000);

-- AlterTable
ALTER TABLE [dbo].[DieCompleteShot] ADD [userId] INT NOT NULL;

-- AlterTable
ALTER TABLE [dbo].[DieConfirm] DROP COLUMN [state];
ALTER TABLE [dbo].[DieConfirm] ADD [stateLoc] NVARCHAR(1000) NOT NULL;

-- AlterTable
ALTER TABLE [dbo].[EngRequestTryDie] ADD [userId] INT NOT NULL;

-- AlterTable
ALTER TABLE [dbo].[LocDetailTryScrap] ADD [userId] INT NOT NULL;

-- AlterTable
ALTER TABLE [dbo].[LocDieCompleteShot] ADD [userId] INT NOT NULL;

-- AlterTable
ALTER TABLE [dbo].[LocEngRequestTryDie] ADD [userId] INT NOT NULL;

-- AlterTable
ALTER TABLE [dbo].[LocNewDieWaitIpp] ADD [userId] INT NOT NULL;

-- AlterTable
ALTER TABLE [dbo].[NewDieWaitIpp] ADD [userId] INT NOT NULL;

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH
