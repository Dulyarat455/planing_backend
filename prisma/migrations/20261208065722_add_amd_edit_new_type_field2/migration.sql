/*
  Warnings:

  - Added the required column `boardNo` to the `LocTransactionMachine` table without a default value. This is not possible if the table is not empty.
  - Added the required column `boardNo` to the `TransactionMachine` table without a default value. This is not possible if the table is not empty.

*/
BEGIN TRY

BEGIN TRAN;

-- AlterTable
ALTER TABLE [dbo].[LocTransactionMachine] ADD [boardNo] NVARCHAR(1000) NOT NULL,
[standByFiveDieId] INT,
[standByFourDieId] INT,
[standByThreeDieId] INT;

-- AlterTable
ALTER TABLE [dbo].[TransactionMachine] ALTER COLUMN [standByOneDieId] INT NULL;
ALTER TABLE [dbo].[TransactionMachine] ALTER COLUMN [standByTwoDieId] INT NULL;
ALTER TABLE [dbo].[TransactionMachine] ADD [boardNo] NVARCHAR(1000) NOT NULL,
[standByFiveDieId] INT,
[standByFourDieId] INT,
[standByThreeDieId] INT;

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH
