BEGIN TRY

BEGIN TRAN;

-- CreateTable
CREATE TABLE [dbo].[EngRequestTryDie] (
    [id] INT NOT NULL IDENTITY(1,1),
    [machineId] INT NOT NULL,
    [dieId] INT NOT NULL,
    [groupId] INT NOT NULL,
    [matL] NVARCHAR(1000) NOT NULL,
    [timeStmp] DATETIME2 NOT NULL CONSTRAINT [EngRequestTryDie_timeStmp_df] DEFAULT CURRENT_TIMESTAMP,
    [status] NVARCHAR(1000) NOT NULL CONSTRAINT [EngRequestTryDie_status_df] DEFAULT 'use',
    CONSTRAINT [EngRequestTryDie_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[LocEngRequestTryDie] (
    [id] INT NOT NULL IDENTITY(1,1),
    [machineId] INT NOT NULL,
    [dieId] INT NOT NULL,
    [groupId] INT NOT NULL,
    [matL] NVARCHAR(1000) NOT NULL,
    [timeStmp] DATETIME2 NOT NULL CONSTRAINT [LocEngRequestTryDie_timeStmp_df] DEFAULT CURRENT_TIMESTAMP,
    [status] NVARCHAR(1000) NOT NULL CONSTRAINT [LocEngRequestTryDie_status_df] DEFAULT 'use',
    CONSTRAINT [LocEngRequestTryDie_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[NewDieWaitIpp] (
    [id] INT NOT NULL IDENTITY(1,1),
    [dieId] INT NOT NULL,
    [approve] NVARCHAR(1000) NOT NULL,
    [waitSale] NVARCHAR(1000) NOT NULL,
    [groupId] INT NOT NULL,
    [timeStmp] DATETIME2 NOT NULL CONSTRAINT [NewDieWaitIpp_timeStmp_df] DEFAULT CURRENT_TIMESTAMP,
    [status] NVARCHAR(1000) NOT NULL CONSTRAINT [NewDieWaitIpp_status_df] DEFAULT 'use',
    CONSTRAINT [NewDieWaitIpp_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[LocNewDieWaitIpp] (
    [id] INT NOT NULL IDENTITY(1,1),
    [dieId] INT NOT NULL,
    [approve] NVARCHAR(1000) NOT NULL,
    [waitSale] NVARCHAR(1000) NOT NULL,
    [groupId] INT NOT NULL,
    [timeStmp] DATETIME2 NOT NULL CONSTRAINT [LocNewDieWaitIpp_timeStmp_df] DEFAULT CURRENT_TIMESTAMP,
    [status] NVARCHAR(1000) NOT NULL CONSTRAINT [LocNewDieWaitIpp_status_df] DEFAULT 'use',
    CONSTRAINT [LocNewDieWaitIpp_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[DetailTryScrap] (
    [id] INT NOT NULL IDENTITY(1,1),
    [partNo] NVARCHAR(1000) NOT NULL,
    [trialSpare] NVARCHAR(1000) NOT NULL,
    [shotQty] NVARCHAR(1000) NOT NULL,
    [timeStmp] DATETIME2 NOT NULL CONSTRAINT [DetailTryScrap_timeStmp_df] DEFAULT CURRENT_TIMESTAMP,
    [status] NVARCHAR(1000) NOT NULL CONSTRAINT [DetailTryScrap_status_df] DEFAULT 'use',
    CONSTRAINT [DetailTryScrap_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[LocDetailTryScrap] (
    [id] INT NOT NULL IDENTITY(1,1),
    [partNo] NVARCHAR(1000) NOT NULL,
    [trialSpare] NVARCHAR(1000) NOT NULL,
    [shotQty] NVARCHAR(1000) NOT NULL,
    [timeStmp] DATETIME2 NOT NULL CONSTRAINT [LocDetailTryScrap_timeStmp_df] DEFAULT CURRENT_TIMESTAMP,
    [status] NVARCHAR(1000) NOT NULL CONSTRAINT [LocDetailTryScrap_status_df] DEFAULT 'use',
    CONSTRAINT [LocDetailTryScrap_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[DieCompleteShot] (
    [id] INT NOT NULL IDENTITY(1,1),
    [dieId] INT NOT NULL,
    [shotQty] NVARCHAR(1000) NOT NULL,
    [machineId] INT NOT NULL,
    [timeStmp] DATETIME2 NOT NULL CONSTRAINT [DieCompleteShot_timeStmp_df] DEFAULT CURRENT_TIMESTAMP,
    [status] NVARCHAR(1000) NOT NULL CONSTRAINT [DieCompleteShot_status_df] DEFAULT 'use',
    CONSTRAINT [DieCompleteShot_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[LocDieCompleteShot] (
    [id] INT NOT NULL IDENTITY(1,1),
    [dieId] INT NOT NULL,
    [shotQty] NVARCHAR(1000) NOT NULL,
    [machineId] INT NOT NULL,
    [timeStmp] DATETIME2 NOT NULL CONSTRAINT [LocDieCompleteShot_timeStmp_df] DEFAULT CURRENT_TIMESTAMP,
    [status] NVARCHAR(1000) NOT NULL CONSTRAINT [LocDieCompleteShot_status_df] DEFAULT 'use',
    CONSTRAINT [LocDieCompleteShot_pkey] PRIMARY KEY CLUSTERED ([id])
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
