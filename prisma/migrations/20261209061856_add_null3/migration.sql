BEGIN TRY

BEGIN TRAN;

-- DropForeignKey
ALTER TABLE [dbo].[LocTransactionMachine] DROP CONSTRAINT [LocTransactionMachine_dieId_fkey];

-- DropForeignKey
ALTER TABLE [dbo].[TransactionMachine] DROP CONSTRAINT [TransactionMachine_dieId_fkey];

-- AlterTable
ALTER TABLE [dbo].[LocTransactionMachine] ALTER COLUMN [dieId] INT NULL;
ALTER TABLE [dbo].[LocTransactionMachine] ALTER COLUMN [speedTarget] FLOAT(53) NULL;
ALTER TABLE [dbo].[LocTransactionMachine] ALTER COLUMN [speedActual] FLOAT(53) NULL;
ALTER TABLE [dbo].[LocTransactionMachine] ALTER COLUMN [qcStatus] NVARCHAR(1000) NULL;
ALTER TABLE [dbo].[LocTransactionMachine] ALTER COLUMN [standByOneDieId] INT NULL;
ALTER TABLE [dbo].[LocTransactionMachine] ALTER COLUMN [sortOneStatus] NVARCHAR(1000) NULL;
ALTER TABLE [dbo].[LocTransactionMachine] ALTER COLUMN [standByTwoDieId] INT NULL;
ALTER TABLE [dbo].[LocTransactionMachine] ALTER COLUMN [sortTwoStatus] NVARCHAR(1000) NULL;
ALTER TABLE [dbo].[LocTransactionMachine] ALTER COLUMN [bal] FLOAT(53) NULL;
ALTER TABLE [dbo].[LocTransactionMachine] ALTER COLUMN [state] NVARCHAR(1000) NULL;

-- AlterTable
ALTER TABLE [dbo].[TransactionMachine] ALTER COLUMN [dieId] INT NULL;
ALTER TABLE [dbo].[TransactionMachine] ALTER COLUMN [speedTarget] FLOAT(53) NULL;
ALTER TABLE [dbo].[TransactionMachine] ALTER COLUMN [speedActual] FLOAT(53) NULL;
ALTER TABLE [dbo].[TransactionMachine] ALTER COLUMN [qcStatus] NVARCHAR(1000) NULL;
ALTER TABLE [dbo].[TransactionMachine] ALTER COLUMN [sortOneStatus] NVARCHAR(1000) NULL;
ALTER TABLE [dbo].[TransactionMachine] ALTER COLUMN [sortTwoStatus] NVARCHAR(1000) NULL;
ALTER TABLE [dbo].[TransactionMachine] ALTER COLUMN [bal] FLOAT(53) NULL;
ALTER TABLE [dbo].[TransactionMachine] ALTER COLUMN [state] NVARCHAR(1000) NULL;

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH
