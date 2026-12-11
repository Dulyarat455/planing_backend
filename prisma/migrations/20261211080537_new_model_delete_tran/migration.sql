BEGIN TRY

BEGIN TRAN;

-- CreateTable
CREATE TABLE [dbo].[DeleteTransactionMachine] (
    [id] INT NOT NULL IDENTITY(1,1),
    [transactionMachineId] INT NOT NULL,
    [userId] INT NOT NULL,
    [timeStmp] DATETIME2 NOT NULL CONSTRAINT [DeleteTransactionMachine_timeStmp_df] DEFAULT CURRENT_TIMESTAMP,
    [status] NVARCHAR(1000) NOT NULL CONSTRAINT [DeleteTransactionMachine_status_df] DEFAULT 'use',
    CONSTRAINT [DeleteTransactionMachine_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- AddForeignKey
ALTER TABLE [dbo].[DeleteTransactionMachine] ADD CONSTRAINT [DeleteTransactionMachine_userId_fkey] FOREIGN KEY ([userId]) REFERENCES [dbo].[User]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[DeleteTransactionMachine] ADD CONSTRAINT [DeleteTransactionMachine_transactionMachineId_fkey] FOREIGN KEY ([transactionMachineId]) REFERENCES [dbo].[TransactionMachine]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH
