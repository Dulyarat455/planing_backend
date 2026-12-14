const { randomUUID } = require("node:crypto");
const {
  mkdir,
  readFile,
  readdir,
  rename,
  rmdir,
  stat,
  unlink,
  writeFile,
} = require("node:fs/promises");
const path = require("node:path");
const jwt = require("jsonwebtoken");
const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();
const boardDateFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Bangkok",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function boardDatePrefix(date = new Date()) {
  const parts = Object.fromEntries(
    boardDateFormatter
      .formatToParts(date)
      .map((part) => [part.type, part.value])
  );
  const month = Number(parts.month);
  const monthCode = month <= 9 ? String(month) : "XYZ"[month - 10];
  return `${parts.year.slice(-2)}${monthCode}${parts.day}`;
}

const imageDirectory = path.join(__dirname, "..", "uploads", "board");
const legacyImagePath = path.join(imageDirectory, "fullscreen-image");
const imageIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const imageTypes = ["image/jpeg", "image/png", "image/webp"];
const pngSignature = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

function getImageType(image) {
  if (image.subarray(0, pngSignature.length).equals(pngSignature))
    return "image/png";
  if (image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff)
    return "image/jpeg";
  if (
    image.toString("ascii", 0, 4) === "RIFF" &&
    image.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

async function readImageList() {
  const entries = await readdir(imageDirectory, { withFileTypes: true }).catch(
    (error) => {
      if (error.code === "ENOENT") return [];
      throw error;
    }
  );
  const images = await Promise.all(
    entries.map(async (entry) => {
      try {
        if (entry.isDirectory() && imageIdPattern.test(entry.name)) {
          const metadata = await readFile(
            path.join(imageDirectory, entry.name, "metadata.json"),
            "utf8"
          );
          const { name, uploadedAt } = JSON.parse(metadata);
          return { id: entry.name, name, uploadedAt };
        }
        if (entry.isFile() && entry.name === "fullscreen-image") {
          const file = await stat(legacyImagePath);
          return {
            id: "legacy",
            name: "รูปแนบเดิม",
            uploadedAt: file.mtime.toISOString(),
          };
        }
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
      return null;
    })
  );
  return images
    .filter(Boolean)
    .sort(
      (first, second) =>
        second.uploadedAt.localeCompare(first.uploadedAt) ||
        first.id.localeCompare(second.id)
    );
}

async function removeImageDirectory(directory) {
  for (const file of ["image", "metadata.json"]) {
    await unlink(path.join(directory, file)).catch((error) => {
      if (error.code !== "ENOENT") throw error;
    });
  }
  await rmdir(directory).catch((error) => {
    if (error.code !== "ENOENT") throw error;
  });
}

module.exports = {
  imageTypes,

  authorizeBoardChange(req, res, next) {
    const token = /^Bearer\s+(\S+)$/i.exec(req.get("Authorization") || "")?.[1];
    const secret = process.env.SECRET_KEY;
    if (!secret) return res.status(500).json({ message: "missing_SECRET_KEY" });
    if (!token) return res.status(401).json({ message: "unauthorized" });
    try {
      const payload = jwt.verify(token, secret, { algorithms: ["HS256"] });
      if (!Number.isInteger(payload.id))
        return res.status(401).json({ message: "unauthorized" });
      req.authUserId = payload.id;
      next();
    } catch {
      return res.status(401).json({ message: "unauthorized" });
    }
  },

  authorizeImageChange(req, res, next) {
    const token = /^Bearer\s+(\S+)$/i.exec(req.get("Authorization") || "")?.[1];
    const secret = process.env.SECRET_KEY;
    if (!secret) return res.status(500).json({ message: "missing_SECRET_KEY" });
    if (!token) return res.status(401).json({ message: "unauthorized" });

    try {
      jwt.verify(token, secret, { algorithms: ["HS256"] });
    } catch {
      return res.status(401).json({ message: "unauthorized" });
    }

    next();
  },

  async uploadImage(req, res) {
    if (!req.is(imageTypes))
      return res.status(415).json({ message: "unsupported_image_type" });
    const image = req.body;
    if (!Buffer.isBuffer(image) || image.length === 0) {
      return res.status(400).json({ message: "missing_image" });
    }
    const type = getImageType(image);
    if (!type || !req.is(type))
      return res.status(415).json({ message: "unsupported_image_type" });

    let name;
    try {
      const originalName = decodeURIComponent(req.get("X-Image-Name") || "");
      name =
        originalName.split(/[\\/]/).pop().trim().slice(0, 255) ||
        `image.${type.split("/")[1]}`;
    } catch {
      return res.status(400).json({ message: "invalid_image_name" });
    }

    const id = randomUUID();
    const temporaryPath = path.join(imageDirectory, `.upload-${id}`);
    try {
      await mkdir(imageDirectory, { recursive: true });
      await mkdir(temporaryPath);
      await writeFile(path.join(temporaryPath, "image"), image);
      await writeFile(
        path.join(temporaryPath, "metadata.json"),
        JSON.stringify({
          name,
          uploadedAt: new Date().toISOString(),
        })
      );
      await rename(temporaryPath, path.join(imageDirectory, id));
    } catch (error) {
      await removeImageDirectory(temporaryPath).catch((cleanupError) => {
        console.error("Board image upload cleanup failed:", cleanupError.code);
      });
      console.error("Board image upload failed:", error.code);
      return res.status(500).json({ message: "image_upload_failed" });
    }
    return res.status(204).end();
  },

  async listImages(req, res) {
    res.set("Cache-Control", "no-store");
    try {
      return res.json({ images: await readImageList() });
    } catch (error) {
      console.error("Board image list failed:", error.code);
      return res.status(500).json({ message: "image_list_failed" });
    }
  },

  async getImage(req, res) {
    res.set("Cache-Control", "no-store");
    try {
      const id = req.params.id ?? (await readImageList())[0]?.id;
      if (id !== "legacy" && !imageIdPattern.test(id ?? "")) {
        return res.status(404).json({ message: "image_not_found" });
      }
      const imagePath =
        id === "legacy"
          ? legacyImagePath
          : path.join(imageDirectory, id, "image");
      const image = await readFile(imagePath);
      const type = getImageType(image);
      if (!type) return res.status(500).json({ message: "image_read_failed" });

      res.set("X-Content-Type-Options", "nosniff");
      return res.type(type).send(image);
    } catch (error) {
      if (error.code === "ENOENT")
        return res.status(404).json({ message: "image_not_found" });
      console.error("Board image read failed:", error.code);
      return res.status(500).json({ message: "image_read_failed" });
    }
  },

  async deleteImage(req, res) {
    const id = req.params.id;
    if (id !== "legacy" && !imageIdPattern.test(id)) {
      return res.status(404).json({ message: "image_not_found" });
    }

    try {
      if (id === "legacy") {
        await unlink(legacyImagePath);
      } else {
        const removedPath = path.join(
          imageDirectory,
          `.deleted-${randomUUID()}`
        );
        await rename(path.join(imageDirectory, id), removedPath);
        await removeImageDirectory(removedPath).catch((error) => {
          console.error("Board image delete cleanup failed:", error.code);
        });
      }
    } catch (error) {
      if (error.code !== "ENOENT") {
        console.error("Board image delete failed:", error.code);
        return res.status(500).json({ message: "image_delete_failed" });
      }
    }
    return res.status(204).end();
  },

  handleImageUploadError(error, req, res, next) {
    if (res.headersSent) return next(error);
    if (error.status === 413)
      return res.status(413).json({ message: "image_too_large" });
    if (error.status === 415)
      return res.status(415).json({ message: "unsupported_image_type" });
    return next(error);
  },

  create: async (req, res) => {
    try {
      const {
        userId: rawUserId,
        machineId: rawMachineId,
        groupId: rawGroupId,
        urgent: rawUrgent,
        dieComp: rawDieComp,
      } = req.body ?? {};
      if (rawUserId == null || rawMachineId == null || rawGroupId == null)
        return res.status(400).send({ message: "missing_required_fields" });

      const userId = parseInt(rawUserId);
      const machineId = parseInt(rawMachineId);
      const groupId = parseInt(rawGroupId);
      if (
        ![userId, machineId, groupId].every(
          (id) => Number.isInteger(id) && id > 0 && id <= 2147483647
        )
      )
        return res.status(400).send({ message: "invalid_board_create_fields" });
      if (userId !== req.authUserId)
        return res.status(403).send({ message: "user_id_mismatch" });

      let urgent = null;
      if (rawUrgent != null && rawUrgent !== "") {
        if (!/^\d+$/.test(String(rawUrgent).trim()))
          return res.status(400).send({ message: "invalid_board_create_fields" });
        const rank = parseInt(rawUrgent);
        if (!Number.isInteger(rank) || rank <= 0 || rank > 2147483647)
          return res.status(400).send({ message: "invalid_board_create_fields" });
        urgent = String(rank);
      }
      let dieComp = null;
      if (rawDieComp != null && rawDieComp !== "") {
        if (typeof rawDieComp !== "string" || !["Over", "Alarm"].includes(rawDieComp.trim()))
          return res.status(400).send({ message: "invalid_board_create_fields" });
        dieComp = rawDieComp.trim();
      }

      const user = await prisma.user.findFirst({
        where: { id: userId, status: "use" },
        select: { id: true },
      });
      if (!user) return res.status(404).send({ message: "user_not_found" });
      const machine = await prisma.machine.findFirst({
        where: { id: machineId, status: "use" },
        select: { id: true },
      });
      if (!machine)
        return res.status(404).send({ message: "machine_not_found" });
      const group = await prisma.group.findFirst({
        where: { id: groupId, status: "use" },
        select: { id: true },
      });
      if (!group) return res.status(404).send({ message: "group_not_found" });

      const prefix = boardDatePrefix();
      const data = await prisma.$transaction(
        async (tx) => {
          const existing = await tx.transactionMachine.findMany({
            where: { boardNo: { startsWith: prefix } },
            select: { boardNo: true },
          });
          const boardNoPattern = new RegExp(`^${prefix}(\\d{3})$`);
          let lastNumber = 0;
          for (const row of existing) {
            const match = boardNoPattern.exec(row.boardNo);
            if (match) lastNumber = Math.max(lastNumber, Number(match[1]));
          }
          if (lastNumber >= 999) return null;
          const boardNo = `${prefix}${String(lastNumber + 1).padStart(3, "0")}`;

          const transaction = await tx.transactionMachine.create({
            data: { boardNo, machineId, groupId, urgent, dieComp },
            select: {
              id: true,
              boardNo: true,
              machineId: true,
              groupId: true,
              urgent: true,
              dieComp: true,
              timeStmp: true,
            },
          });
          const location = await tx.locTransactionMachine.create({
            data: {
              boardNo,
              transactionMachineId: transaction.id,
              machineId,
              groupId,
              urgent,
              dieComp,
              userId,
            },
            select: {
              id: true,
              boardNo: true,
              transactionMachineId: true,
              machineId: true,
              groupId: true,
              urgent: true,
              dieComp: true,
              userId: true,
              timeStmp: true,
            },
          });
          return {
            transactionMachine: transaction,
            locTransactionMachine: location,
          };
        },
        { isolationLevel: "Serializable", timeout: 45000 }
      );
      if (!data)
        return res.status(409).send({ message: "board_no_limit_reached" });
      return res.status(201).send({ message: "create_board_success", data });
    } catch (e) {
      if (e.code === "P2034")
        return res.status(503).send({ message: "board_create_retry" });
      return res.status(500).send({ error: e.message });
    }
  },

  update: async (req, res) => {
    try {
      const body = req.body ?? {};
      const {
        transactionMachineId: rawTransactionMachineId,
        userId: rawUserId,
      } = body;
      if (rawTransactionMachineId == null || rawUserId == null)
        return res.status(400).send({ message: "missing_required_fields" });

      const transactionMachineId = parseInt(rawTransactionMachineId);
      const userId = parseInt(rawUserId);
      if (
        ![transactionMachineId, userId].every(
          (id) => Number.isInteger(id) && id > 0 && id <= 2147483647
        )
      )
        return res.status(400).send({ message: "invalid_board_update_fields" });
      if (userId !== req.authUserId)
        return res.status(403).send({ message: "user_id_mismatch" });

      const optionalDieFields = [
        "dieId",
        "standByOneDieId",
        "standByTwoDieId",
        "standByThreeDieId",
        "standByFourDieId",
        "standByFiveDieId",
      ];
      const idFields = ["machineId", "groupId", ...optionalDieFields];
      const floatFields = ["speedTarget", "speedActual", "bal"];
      const textFields = [
        "qcStatus",
        "sortOneStatus",
        "sortTwoStatus",
        "state",
      ];
      const editableFields = [...idFields, ...floatFields, ...textFields, "urgent", "dieComp"];
      const requestedFields = Object.keys(body).filter(
        (field) => field !== "transactionMachineId" && field !== "userId"
      );
      if (!requestedFields.length)
        return res.status(400).send({ message: "missing_board_update_fields" });
      if (requestedFields.some((field) => !editableFields.includes(field)))
        return res
          .status(400)
          .send({ message: "unsupported_board_update_field" });

      const values = {};
      for (const field of requestedFields) {
        const value = body[field];
        if (idFields.includes(field)) {
          if (value == null || value === "") {
            if (!optionalDieFields.includes(field))
              return res
                .status(400)
                .send({ message: "invalid_board_update_fields" });
            values[field] = null;
          } else {
            const id = parseInt(value);
            if (!Number.isInteger(id) || id <= 0 || id > 2147483647)
              return res
                .status(400)
                .send({ message: "invalid_board_update_fields" });
            values[field] = id;
          }
        } else if (floatFields.includes(field)) {
          if (value == null || value === "") values[field] = null;
          else {
            if (
              typeof value !== "number" &&
              (typeof value !== "string" || !value.trim())
            )
              return res
                .status(400)
                .send({ message: "invalid_board_update_fields" });
            const number = Number(value);
            if (!Number.isFinite(number))
              return res
                .status(400)
                .send({ message: "invalid_board_update_fields" });
            values[field] = number;
          }
        } else if (field === "urgent") {
          if (value == null || value === "") values.urgent = null;
          else {
            if (!/^\d+$/.test(String(value).trim()))
              return res.status(400).send({ message: "invalid_board_update_fields" });
            const rank = parseInt(value);
            if (!Number.isInteger(rank) || rank <= 0 || rank > 2147483647)
              return res.status(400).send({ message: "invalid_board_update_fields" });
            values.urgent = String(rank);
          }
        } else if (field === "dieComp") {
          if (value == null || value === "") values.dieComp = null;
          else {
            if (typeof value !== "string" || !["Over", "Alarm"].includes(value.trim()))
              return res.status(400).send({ message: "invalid_board_update_fields" });
            values.dieComp = value.trim();
          }
        } else {
          if (value !== null && typeof value !== "string")
            return res
              .status(400)
              .send({ message: "invalid_board_update_fields" });
          values[field] =
            typeof value === "string" ? value.trim() || null : null;
        }
      }

      const result = await prisma.$transaction(
        async (tx) => {
          const current = await tx.transactionMachine.findFirst({
            where: { id: transactionMachineId, status: "use" },
          });
          if (!current) return { error: "board_not_found", status: 404 };

          const user = await tx.user.findFirst({
            where: { id: userId, status: "use" },
            select: { id: true },
          });
          if (!user) return { error: "user_not_found", status: 404 };

          if (values.dieId != null) {
            const existingBoard = await tx.transactionMachine.findFirst({
              where: {
                id: { not: transactionMachineId },
                dieId: values.dieId,
                OR: [
                  { closedState: null },
                  { closedState: { not: "closed" } },
                ],
              },
              orderBy: { id: "asc" },
              select: { id: true },
            });
            if (existingBoard)
              return {
                error: "die_already_in_use",
                status: 409,
                conflictingTransactionMachineId: existingBoard.id,
              };
          }

          const changedFields = requestedFields.filter(
            (field) => current[field] !== values[field]
          );
          if (!changedFields.length)
            return { unchanged: true, transactionMachine: current };

          if (changedFields.includes("machineId")) {
            const machine = await tx.machine.findFirst({
              where: { id: values.machineId, status: "use" },
              select: { id: true },
            });
            if (!machine) return { error: "machine_not_found", status: 404 };
          }
          if (changedFields.includes("groupId")) {
            const group = await tx.group.findFirst({
              where: { id: values.groupId, status: "use" },
              select: { id: true },
            });
            if (!group) return { error: "group_not_found", status: 404 };
          }
          const dieIds = [
            ...new Set(
              changedFields
                .filter(
                  (field) =>
                    optionalDieFields.includes(field) && values[field] !== null
                )
                .map((field) => values[field])
            ),
          ];
          if (dieIds.length) {
            const dies = await tx.die.findMany({
              where: { id: { in: dieIds }, status: "use" },
              select: { id: true },
            });
            if (dies.length !== dieIds.length)
              return { error: "die_not_found", status: 404 };
          }

          const updated = await tx.transactionMachine.update({
            where: { id: transactionMachineId },
            data: Object.fromEntries(
              changedFields.map((field) => [field, values[field]])
            ),
          });
          const location = await tx.locTransactionMachine.create({
            data: {
              boardNo: updated.boardNo,
              transactionMachineId: updated.id,
              machineId: updated.machineId,
              dieId: updated.dieId,
              groupId: updated.groupId,
              speedTarget: updated.speedTarget,
              speedActual: updated.speedActual,
              qcStatus: updated.qcStatus,
              standByOneDieId: updated.standByOneDieId,
              sortOneStatus: updated.sortOneStatus,
              standByTwoDieId: updated.standByTwoDieId,
              standByThreeDieId: updated.standByThreeDieId,
              standByFourDieId: updated.standByFourDieId,
              standByFiveDieId: updated.standByFiveDieId,
              sortTwoStatus: updated.sortTwoStatus,
              bal: updated.bal,
              state: updated.state,
              urgent: updated.urgent,
              dieComp: updated.dieComp,
              userId,
            },
          });
          return {
            transactionMachine: updated,
            locTransactionMachine: location,
            changedFields,
          };
        },
        { isolationLevel: "Serializable", timeout: 45000 }
      );

      if (result.error)
        return res.status(result.status).send({
          message: result.error,
          ...(result.conflictingTransactionMachineId != null && {
            conflictingTransactionMachineId: result.conflictingTransactionMachineId,
          }),
        });
      if (result.unchanged)
        return res.send({
          message: "board_unchanged",
          data: result.transactionMachine,
        });
      return res.send({ message: "update_board_success", data: result });
    } catch (e) {
      if (e.code === "P2034")
        return res.status(503).send({ message: "board_update_retry" });
      return res.status(500).send({ error: e.message });
    }
  },

  list: async (req, res) => {
    try {
      const { groupId: rawGroupId } = req.body ?? {};
      if (rawGroupId == null)
        return res.status(400).send({ message: "missing_required_fields" });

      const groupId = parseInt(rawGroupId);
      if (!Number.isInteger(groupId) || groupId <= 0 || groupId > 2147483647)
        return res.status(400).send({ message: "invalid_group_id" });

      const rows = await prisma.transactionMachine.findMany({
        where: {
          groupId,
          status: "use",
          OR: [
            { closedState: null },
            { closedState: { not: "closed" } },
          ],
        },
        orderBy: { id: "asc" },
        include: {
          Machine: { select: { id: true, name: true } },
          Group: { select: { id: true, name: true } },
        },
      });

      const dieFields = [
        "dieId", "standByOneDieId", "standByTwoDieId", "standByThreeDieId",
        "standByFourDieId", "standByFiveDieId",
      ];
      const dieIds = [...new Set(rows.flatMap((row) => dieFields.map((field) => row[field]))
        .filter((id) => id != null))];
      const dies = dieIds.length ? await prisma.die.findMany({
        where: { id: { in: dieIds } }, select: { id: true, name: true },
      }) : [];
      const dieNames = new Map(dies.map((die) => [die.id, die.name]));

      const results = rows.map(({ Machine, Group, ...row }) => ({
        ...row,
        urgent: row.urgent != null && Number.isInteger(Number(row.urgent)) && Number(row.urgent) > 0
          ? Number(row.urgent) : null,
        dieComp: row.dieComp === "Over" || row.dieComp === "Alarm" ? row.dieComp : "",
        machineName: Machine.name,
        groupName: Group.name,
        dieName: dieNames.get(row.dieId) ?? null,
        standByOneDieName: dieNames.get(row.standByOneDieId) ?? null,
        standByTwoDieName: dieNames.get(row.standByTwoDieId) ?? null,
        standByThreeDieName: dieNames.get(row.standByThreeDieId) ?? null,
        standByFourDieName: dieNames.get(row.standByFourDieId) ?? null,
        standByFiveDieName: dieNames.get(row.standByFiveDieId) ?? null,
      }));
      return res.send({ results });
    } catch (e) {
      return res.status(500).send({ error: e.message });
    }
  },

  delete: async (req, res) => {
    try {
      const { transactionMachineId: rawTransactionMachineId, userId: rawUserId } =
        req.body ?? {};
      if (rawTransactionMachineId == null || rawUserId == null)
        return res.status(400).send({ message: "missing_required_fields" });

      const transactionMachineId = Number(rawTransactionMachineId);
      const userId = Number(rawUserId);
      if (
        ![transactionMachineId, userId].every(
          (id) => Number.isInteger(id) && id > 0 && id <= 2147483647
        )
      )
        return res.status(400).send({ message: "invalid_board_delete_fields" });
      if (userId !== req.authUserId)
        return res.status(403).send({ message: "user_id_mismatch" });

      const result = await prisma.$transaction(
        async (tx) => {
          const user = await tx.user.findFirst({
            where: { id: userId, status: "use" },
            select: { id: true },
          });
          if (!user) return { error: "user_not_found", status: 404 };

          const current = await tx.transactionMachine.findUnique({
            where: { id: transactionMachineId },
            select: { id: true, closedState: true },
          });
          if (!current) return { error: "board_not_found", status: 404 };
          if (current.closedState === "closed")
            return { error: "board_already_closed", status: 409 };

          const transactionMachine = await tx.transactionMachine.update({
            where: { id: transactionMachineId },
            data: { closedState: "closed" },
          });
          const deleteTransactionMachine = await tx.deleteTransactionMachine.create({
            data: { transactionMachineId, userId },
          });
          return { transactionMachine, deleteTransactionMachine };
        },
        { isolationLevel: "Serializable", timeout: 45000 }
      );

      if (result.error)
        return res.status(result.status).send({ message: result.error });
      return res.send({ message: "delete_board_success", data: result });
    } catch (e) {
      if (e.code === "P2034")
        return res.status(503).send({ message: "board_delete_retry" });
      return res.status(500).send({ error: e.message });
    }
  },
};
