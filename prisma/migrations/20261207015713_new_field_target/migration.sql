BEGIN TRY

BEGIN TRAN;

-- AlterTable
ALTER TABLE [dbo].[MapDieMachineGroup] ADD [target] INT;

-- CreateTable
CREATE TABLE [dbo].[DieConfirm] (
    [id] INT NOT NULL IDENTITY(1,1),
    [userId] INT NOT NULL,
    [dieId] INT NOT NULL,
    [state] NVARCHAR(1000) NOT NULL,
    [timeStmp] DATETIME2 NOT NULL CONSTRAINT [DieConfirm_timeStmp_df] DEFAULT CURRENT_TIMESTAMP,
    [status] NVARCHAR(1000) NOT NULL CONSTRAINT [DieConfirm_status_df] DEFAULT 'use',
    CONSTRAINT [DieConfirm_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[DieStandBy] (
    [id] INT NOT NULL IDENTITY(1,1),
    [transactionMachineId] INT NOT NULL,
    [dieId] INT NOT NULL,
    [timeStmp] DATETIME2 NOT NULL CONSTRAINT [DieStandBy_timeStmp_df] DEFAULT CURRENT_TIMESTAMP,
    [status] NVARCHAR(1000) NOT NULL CONSTRAINT [DieStandBy_status_df] DEFAULT 'use',
    CONSTRAINT [DieStandBy_pkey] PRIMARY KEY CLUSTERED ([id])
);

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH
