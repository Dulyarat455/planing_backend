BEGIN TRY

BEGIN TRAN;

-- AlterTable
ALTER TABLE [dbo].[LocTransactionMachine] ADD [dieComp] NVARCHAR(1000),
[urgent] NVARCHAR(1000);

-- AlterTable
ALTER TABLE [dbo].[TransactionMachine] ADD [dieComp] NVARCHAR(1000),
[urgent] NVARCHAR(1000);

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH
