const { PrismaClient } = require("@prisma/client");
const ExcelJS = require("exceljs");
const jwt = require("jsonwebtoken");
const { createHash } = require("node:crypto");
const prisma = new PrismaClient();

const normalizeMasterText = value => String(value ?? "").replace(/\s+/gu, " ").trim();
const masterKey = value => normalizeMasterText(value).toLowerCase();
const normalizeDieName = value => normalizeMasterText(value).replace(/\s+/gu, "");
const dieKey = value => normalizeDieName(value).toLowerCase();

function masterCell(cell) {
  let value = cell.value;
  if (value && typeof value === "object") {
    if (Object.prototype.hasOwnProperty.call(value, "result")) value = value.result;
    else if (Array.isArray(value.richText)) value = value.richText.map(part => part.text).join("");
    else value = cell.text;
  }
  return normalizeMasterText(value);
}

function parseMasterWorkbook(workbook) {
  const mater = workbook.getWorksheet("Mater");
  const machineSheet = workbook.getWorksheet("Machine");
  const hasHeaders = (sheet, row, labels) => sheet && labels.every((label, index) =>
    masterCell(sheet.getRow(row).getCell(index + 1)).toUpperCase() === label);
  if (!hasHeaders(mater, 1, ["GROUP", "MODEL DIE", "MC", "SPM"]) ||
      !machineSheet || masterCell(machineSheet.getRow(3).getCell(2)).toUpperCase() !== "GROUP" ||
      masterCell(machineSheet.getRow(3).getCell(3)).toUpperCase() !== "MC NO.") {
    return { error: "invalid_master_template" };
  }

  const issues = [];
  const mappings = new Map();
  const machines = new Map();
  const dies = new Map();
  const groups = new Map();
  const conflicts = [];
  let materRows = 0;
  let machineRows = 0;
  const issue = (sheet, row, reason) => {
    if (issues.length < 20) issues.push(`${sheet} แถว ${row}: ${reason}`);
  };

  for (let rowNumber = 2; rowNumber <= mater.rowCount; rowNumber++) {
    const row = mater.getRow(rowNumber);
    const group = masterCell(row.getCell(1));
    const die = normalizeDieName(masterCell(row.getCell(2)));
    const machine = masterCell(row.getCell(3));
    const spm = masterCell(row.getCell(4));
    if (![group, die, machine, spm].some(Boolean)) continue;
    materRows++;
    if (!group || !die || !machine || !spm) {
      issue("Mater", rowNumber, "ต้องมี Group, MODEL DIE, MC และ SPM ครบ");
      continue;
    }
    if (!/^\d+$/.test(spm) || Number(spm) > 2147483647) {
      issue("Mater", rowNumber, "SPM ต้องเป็นจำนวนเต็มตั้งแต่ 0 ถึง 2147483647");
      continue;
    }
    groups.set(masterKey(group), group);
    dies.set(dieKey(die), die);
    machines.set(masterKey(machine), machine);
    const key = [masterKey(group), dieKey(die), masterKey(machine)].join("\u0000");
    const previous = mappings.get(key);
    const target = Number(spm);
    if (previous && previous.target !== target) {
      conflicts.push({ group, die, machine, firstRow: previous.row, lastRow: rowNumber,
        previousTarget: previous.target, target });
    }
    // The last row is authoritative for duplicate Group/Die/Machine combinations.
    mappings.set(key, { group, die, machine, target, row: rowNumber });
  }

  for (let rowNumber = 4; rowNumber <= machineSheet.rowCount; rowNumber++) {
    const row = machineSheet.getRow(rowNumber);
    const group = masterCell(row.getCell(2));
    const machine = masterCell(row.getCell(3));
    if (!group && !machine) continue;
    machineRows++;
    if (!group || !machine) {
      issue("Machine", rowNumber, "ต้องมี Group และ MC No. ครบ");
      continue;
    }
    groups.set(masterKey(group), group);
    machines.set(masterKey(machine), machine);
  }
  if (!materRows || !machineRows) issue("Workbook", 0, "ไม่พบข้อมูลในชีต Mater หรือ Machine");
  if (issues.length) return { error: "invalid_master_rows", issues };
  return { mappings: [...mappings.values()], machines: [...machines.values()],
    dies: [...dies.values()], groups: [...groups.values()], conflicts, rows: { mater: materRows, machine: machineRows } };
}

function indexedNames(rows, label, keyOf = masterKey) {
  const index = new Map();
  for (const row of rows) {
    const key = keyOf(row.name);
    if (index.has(key)) {
      const error = new Error(`มี ${label} ชื่อซ้ำหลังตัดช่องว่าง: ${normalizeMasterText(row.name)}`);
      error.code = "ambiguous_existing_name";
      throw error;
    }
    index.set(key, row);
  }
  return index;
}

async function processMasterImport(db, master, preview) {
  const wantedGroups = new Set(master.groups.map(masterKey));
  const wantedMachines = new Set(master.machines.map(masterKey));
  const wantedDies = new Set(master.dies.map(dieKey));
  const [groupRows, machineRows, dieRows, mappingRows] = await Promise.all([
    db.group.findMany({ where: { status: "use" }, select: { id: true, name: true } }),
    db.machine.findMany({ where: { status: "use" }, select: { id: true, name: true } }),
    db.die.findMany({ where: { status: "use" }, select: { id: true, name: true } }),
    db.mapDieMachineGroup.findMany({ where: { status: "use" },
      select: { id: true, groupId: true, machineId: true, dieId: true, target: true } }),
  ]);
  const groups = indexedNames(groupRows.filter(row => wantedGroups.has(masterKey(row.name))), "Group");
  const machines = indexedNames(machineRows.filter(row => wantedMachines.has(masterKey(row.name))), "Machine");
  const dies = indexedNames(dieRows.filter(row => wantedDies.has(dieKey(row.name))), "Die", dieKey);
  const missingGroups = master.groups.filter(name => !groups.has(masterKey(name)));
  if (missingGroups.length) {
    const error = new Error("ไม่พบ Group ที่เปิดใช้งาน: " + missingGroups.join(", "));
    error.code = "master_group_not_found";
    error.missingGroups = missingGroups;
    throw error;
  }

  const existingMappings = new Map();
  for (const row of mappingRows) {
    const key = [row.groupId, row.dieId, row.machineId].join("\u0000");
    if (existingMappings.has(key)) {
      // Only ambiguity affecting this import matters; unrelated legacy rows are left alone.
      const group = groupRows.find(item => item.id === row.groupId);
      const die = dieRows.find(item => item.id === row.dieId);
      const machine = machineRows.find(item => item.id === row.machineId);
      const importedKey = group && die && machine &&
        [masterKey(group.name), dieKey(die.name), masterKey(machine.name)].join("\u0000");
      if (importedKey && master.mappings.some(item =>
        [masterKey(item.group), dieKey(item.die), masterKey(item.machine)].join("\u0000") === importedKey)) {
        const error = new Error(`มีการจับคู่ซ้ำในระบบ: ${die.name} / ${machine.name} / ${group.name}`);
        error.code = "ambiguous_existing_mapping";
        throw error;
      }
    }
    existingMappings.set(key, row);
  }

  const summary = {
    machines: { created: 0, normalized: 0, unchanged: 0 },
    dies: { created: 0, normalized: 0, unchanged: 0 },
    mappings: { created: 0, updated: 0, unchanged: 0 },
  };
  for (const name of master.machines) {
    const key = masterKey(name);
    let row = machines.get(key);
    if (!row) {
      row = preview ? { id: `new-machine:${key}`, name } :
        await db.machine.create({ data: { name }, select: { id: true, name: true } });
      machines.set(key, row);
      summary.machines.created++;
    } else if (row.name !== name && normalizeMasterText(row.name) !== row.name) {
      if (!preview) await db.machine.update({ where: { id: row.id }, data: { name } });
      row.name = name;
      summary.machines.normalized++;
    } else summary.machines.unchanged++;
  }
  for (const name of master.dies) {
    const key = dieKey(name);
    let row = dies.get(key);
    if (!row) {
      row = preview ? { id: `new-die:${key}`, name } :
        await db.die.create({ data: { name, state: "false" }, select: { id: true, name: true } });
      dies.set(key, row);
      summary.dies.created++;
    } else if (row.name !== name && normalizeDieName(row.name) !== row.name) {
      if (!preview) await db.die.update({ where: { id: row.id }, data: { name } });
      row.name = name;
      summary.dies.normalized++;
    } else summary.dies.unchanged++;
  }
  for (const item of master.mappings) {
    const groupId = groups.get(masterKey(item.group)).id;
    const dieId = dies.get(dieKey(item.die)).id;
    const machineId = machines.get(masterKey(item.machine)).id;
    const key = [groupId, dieId, machineId].join("\u0000");
    const existing = existingMappings.get(key);
    if (!existing) {
      if (!preview) {
        const created = await db.mapDieMachineGroup.create({
          data: { groupId, dieId, machineId, target: item.target }, select: { id: true },
        });
        existingMappings.set(key, { id: created.id, target: item.target });
      }
      summary.mappings.created++;
    } else if (existing.target !== item.target) {
      if (!preview) await db.mapDieMachineGroup.update({ where: { id: existing.id }, data: { target: item.target } });
      summary.mappings.updated++;
    } else summary.mappings.unchanged++;
  }
  return summary;
}

async function clearMasterState(db) {
  const [machineRows, dieRows, mappingRows] = await Promise.all([
    db.machine.findMany({ select: { id: true }, orderBy: { id: "asc" } }),
    db.die.findMany({ select: { id: true }, orderBy: { id: "asc" } }),
    db.mapDieMachineGroup.findMany({ select: { id: true }, orderBy: { id: "asc" } }),
  ]);
  const machineIds = machineRows.map(row => row.id);
  const dieIds = dieRows.map(row => row.id);
  const snapshotToken = createHash("sha256").update(JSON.stringify({
    machineIds, dieIds, mappingIds: mappingRows.map(row => row.id),
  })).digest("hex");
  const counts = { machines: machineIds.length, dies: dieIds.length, mappings: mappingRows.length };
  const blockers = [];
  const machineOrDie = {
    OR: [
      ...(machineIds.length ? [{ machineId: { in: machineIds } }] : []),
      ...(dieIds.length ? [{ dieId: { in: dieIds } }] : []),
    ],
  };
  const dieOnly = { dieId: { in: dieIds } };
  const dependentModels = [
    ["transactionMachine", "TransactionMachine", machineOrDie],
    ["locTransactionMachine", "LocTransactionMachine", machineOrDie],
    ["dieConfirm", "DieConfirm", dieOnly],
    ["dieStandBy", "DieStandBy", dieOnly],
    ["engRequestTryDie", "EngRequestTryDie", machineOrDie],
    ["locEngRequestTryDie", "LocEngRequestTryDie", machineOrDie],
    ["newDieWaitIpp", "NewDieWaitIpp", dieOnly],
    ["locNewDieWaitIpp", "LocNewDieWaitIpp", dieOnly],
    ["dieCompleteShot", "DieCompleteShot", machineOrDie],
    ["locDieCompleteShot", "LocDieCompleteShot", machineOrDie],
  ];
  for (const [model, name, where] of dependentModels) {
    if (!machineIds.length && !dieIds.length) break;
    if (!dieIds.length && where === dieOnly) continue;
    try {
      const count = await db[model].count({ where });
      if (count) blockers.push({ model: name, count });
    } catch (error) {
      // Some older deployments have not created the optional tables below `not migrate`.
      if (error.code !== "P2021") throw error;
    }
  }
  return { counts, blockers, snapshotToken };
}

module.exports = {

  authorizeMasterChange: async (req, res, next) => {
    const token = /^Bearer\s+(\S+)$/i.exec(req.get("Authorization") || "")?.[1];
    if (!process.env.SECRET_KEY) return res.status(500).send({ message: "missing_SECRET_KEY" });
    if (!token) return res.status(401).send({ message: "unauthorized" });
    try {
      const payload = jwt.verify(token, process.env.SECRET_KEY, { algorithms: ["HS256"] });
      if (!Number.isInteger(payload.id)) return res.status(401).send({ message: "unauthorized" });
      const user = await prisma.user.findFirst({ where: { id: payload.id, status: "use" },
        select: { role: true } });
      if (user?.role?.toLowerCase() !== "admin") return res.status(403).send({ message: "admin_required" });
      next();
    } catch (error) {
      if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError" || error.name === "NotBeforeError")
        return res.status(401).send({ message: "unauthorized" });
      return res.status(500).send({ message: "master_auth_failed" });
    }
  },

  importMaster: async (req, res) => {
    if (!req.is("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
      return res.status(415).send({ message: "unsupported_master_type" });
    if (!Buffer.isBuffer(req.body) || req.body.length < 4 || req.body.subarray(0, 2).toString() !== "PK")
      return res.status(400).send({ message: "invalid_master_file" });
    let master;
    try {
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(req.body);
      master = parseMasterWorkbook(workbook);
    } catch {
      return res.status(400).send({ message: "invalid_master_file" });
    }
    if (master.error) return res.status(422).send({ message: master.error, issues: master.issues });
    const preview = req.query.preview === "true";
    try {
      const summary = preview ? await processMasterImport(prisma, master, true) :
        await prisma.$transaction(tx => processMasterImport(tx, master, false),
          { isolationLevel: "Serializable", timeout: 60000 });
      return res.send({ message: preview ? "preview_master_success" : "import_master_success",
        summary, rows: master.rows, conflictCount: master.conflicts.length,
        conflicts: master.conflicts.slice(0, 20) });
    } catch (error) {
      if (error.code === "master_group_not_found" || error.code === "ambiguous_existing_name" ||
          error.code === "ambiguous_existing_mapping") {
        return res.status(422).send({ message: error.code, detail: error.message,
          missingGroups: error.missingGroups });
      }
      return res.status(500).send({ message: "import_master_failed" });
    }
  },

  handleMasterImportError: (error, req, res, next) => {
    if (error?.type === "entity.too.large") return res.status(413).send({ message: "master_file_too_large" });
    next(error);
  },

  previewClearMaster: async (req, res) => {
    try {
      return res.send({ message: "preview_clear_master_success", ...await clearMasterState(prisma) });
    } catch {
      return res.status(500).send({ message: "preview_clear_master_failed" });
    }
  },

  clearMaster: async (req, res) => {
    if (req.get("X-Confirm-Clear") !== "CLEAR_MACHINE_DIE_MAP" ||
        typeof req.body?.snapshotToken !== "string" || !/^[a-f0-9]{64}$/.test(req.body.snapshotToken)) {
      return res.status(400).send({ message: "clear_confirmation_required" });
    }
    try {
      const counts = await prisma.$transaction(async tx => {
        const state = await clearMasterState(tx);
        if (state.snapshotToken !== req.body.snapshotToken) {
          const error = new Error("Master data changed after preview");
          error.code = "master_changed";
          throw error;
        }
        if (state.blockers.length) {
          const error = new Error("Related data exists");
          error.code = "master_has_references";
          error.blockers = state.blockers;
          throw error;
        }
        await tx.mapDieMachineGroup.deleteMany({});
        await tx.machine.deleteMany({});
        await tx.die.deleteMany({});
        return state.counts;
      }, { isolationLevel: "Serializable", timeout: 60000 });
      return res.send({ message: "clear_master_success", counts });
    } catch (error) {
      if (error.code === "master_changed") return res.status(409).send({ message: error.code });
      if (error.code === "master_has_references")
        return res.status(409).send({ message: error.code, blockers: error.blockers });
      if (error.code === "P2003") return res.status(409).send({ message: "master_has_references" });
      return res.status(500).send({ message: "clear_master_failed" });
    }
  },

  create: async (req, res) =>{
    try{

        const { name } = req.body;

        if (!name) {
          return res.status(400).send({ message: "missing_required_fields" });
        }

        const checkDie = await prisma.die.findFirst({
          where: {
            name: name,
            status: "use",
          },
        });
  
        if (checkDie) {
          return res.status(400).send({ message: "Die_name_already" });
        }

        const die = await prisma.die.create({
          data: {
            name: name,
            state: "false"
          },
          select: {
            id: true,
            name: true,
            state: true,
            status: true,
          },
        });

        return res.send({
          message: 'add_die_success',
          data: die,
      });
  
    }catch(e){
      return res.status(500).send({ error: e.message });
    }
  },



  mapDieMachineGroup: async (req, res) => {
    try {
      const { dieId, groupId, machineId, target } = req.body;

      if (dieId == null || groupId == null || machineId == null || target == null ) {
        return res.status(400).send({ message: "missing_required_fields" });
      }

      const checkMap = await prisma.mapDieMachineGroup.findFirst({
        where: {
          machineId: parseInt(machineId) ,
          dieId: parseInt(dieId),
          groupId: parseInt(groupId),
          status: "use",
        },
      });

      if (checkMap) {
        return res.status(400).send({ message: "map_dieMachineGroup_already" });
      }

      
      const createMap = await prisma.mapDieMachineGroup.create({
        data: {
          machineId: parseInt(machineId) ,
          dieId: parseInt(dieId),
          groupId: parseInt(groupId),
          target: parseInt(target),
        },
      });


      return res.send({
        message: "create_mapDieMachineGroup_success",
        data: createMap,
      });
    } catch (e) {
      return res.status(500).send({ error: e.message });
    }
  },

  listDie: async(req,res) =>{
    try{
        const rows = await prisma.die.findMany({
            where: {
              status: 'use'
            }
        })
        return res.send({ results: rows })
        
    }catch(e){
        return res.status(500).send({ error: e.message });
    }
  },

  listMapDieMachineGroup: async (req, res) => {
    try {
      const rows = await prisma.mapDieMachineGroup.findMany({
        where: {
          status: "use",
          Die: { is: { status: "use" } },
        },
        orderBy: { id: "asc" },
        select: {
          id: true,
          dieId: true,
          groupId: true,
          machineId: true,
          target: true,
          Die: { select: { id: true, name: true } },
          Group: { select: { id: true, name: true } },
          Machine: { select: { id: true, name: true } },
        },
      });
      return res.send({ results: rows });
    } catch (e) {
      return res.status(500).send({ error: e.message });
    }
  },

  update: async (req, res) => {
    try {
      const { dieId, name } = req.body ?? {};

      if (dieId == null || !name) {
        return res.status(400).send({ message: "missing_required_fields" });
      }

      const id = parseInt(dieId, 10);
      const dieName = typeof name === "string" ? name.trim() : "";
      if (!Number.isInteger(id) || id <= 0 || !dieName) {
        return res.status(400).send({ message: "invalid_die_update_fields" });
      }

      const currentDie = await prisma.die.findFirst({
        where: { id, status: "use" },
      });
      if (!currentDie) {
        return res.status(404).send({ message: "die_not_found" });
      }

      const duplicate = await prisma.die.findFirst({
        where: { id: { not: id }, name: dieName, status: "use" },
      });
      if (duplicate) {
        return res.status(400).send({ message: "Die_name_already" });
      }

      const die = await prisma.die.update({
        where: { id },
        data: { name: dieName },
      });

      return res.send({ message: "update_die_success", data: die });
    } catch (e) {
      return res.status(500).send({ error: e.message });
    }
  },

  updateMapDieMachineGroup: async (req, res) => {
    try {
      const { mappingId, groupId, machineId, target } = req.body ?? {};

      if (mappingId == null || groupId == null || machineId == null || target == null) {
        return res.status(400).send({ message: "missing_required_fields" });
      }

      const id = parseInt(mappingId, 10);
      const group = parseInt(groupId, 10);
      const machine = parseInt(machineId, 10);
      const shotTarget = parseInt(target, 10);
      if (!Number.isInteger(id) || id <= 0 ||
          !Number.isInteger(group) || group <= 0 ||
          !Number.isInteger(machine) || machine <= 0 ||
          !Number.isInteger(shotTarget) || shotTarget < 0) {
        return res.status(400).send({ message: "invalid_die_update_fields" });
      }

      const mapping = await prisma.mapDieMachineGroup.findFirst({
        where: { id, status: "use" },
      });
      if (!mapping) {
        return res.status(404).send({ message: "die_mapping_not_found" });
      }

      const checkGroup = await prisma.group.findFirst({
        where: { id: group, status: "use" },
      });
      if (!checkGroup) {
        return res.status(404).send({ message: "group_not_found" });
      }

      const checkMachine = await prisma.machine.findFirst({
        where: { id: machine, status: "use" },
      });
      if (!checkMachine) {
        return res.status(404).send({ message: "machine_not_found" });
      }

      const duplicate = await prisma.mapDieMachineGroup.findFirst({
        where: {
          id: { not: id },
          dieId: mapping.dieId,
          groupId: group,
          machineId: machine,
          status: "use",
        },
      });
      if (duplicate) {
        return res.status(400).send({ message: "map_dieMachineGroup_already" });
      }

      const updatedMapping = await prisma.mapDieMachineGroup.update({
        where: { id },
        data: { groupId: group, machineId: machine, target: shotTarget },
      });

      return res.send({
        message: "update_mapDieMachineGroup_success",
        data: updatedMapping,
      });
    } catch (e) {
      return res.status(500).send({ error: e.message });
    }
  },


//  part Confirm Die

listDieConfirm: async (req, res) => {
  try {
    const chunkSize = 500;
    const results = [];
    let lastDieId = 0;

    while (true) {
      const dies = await prisma.die.findMany({
        where: { status: "use", id: { gt: lastDieId } },
        orderBy: { id: "asc" },
        take: chunkSize,
        select: { id: true, name: true, state: true },
      });
      if (!dies.length) break;
      lastDieId = dies[dies.length - 1].id;
      const dieIds = dies.map(die => die.id);

      const activeTransaction = {
        status: "use",
        OR: [{ closedState: null }, { closedState: { not: "closed" } }],
      };
      const usageByDieId = new Map();
      for (const [field, piority] of [
        ["dieId", "stamping"],
        ["standByTwoDieId", "standby"],
        ["standByThreeDieId", "standby"],
        ["standByFourDieId", "standby"],
        ["standByFiveDieId", "standby"],
      ]) {
        let lastTransactionId = 0;
        while (true) {
          const remainingIds = dieIds.filter(id => !usageByDieId.has(id));
          if (!remainingIds.length) break;
          const rows = await prisma.transactionMachine.findMany({
            where: { ...activeTransaction, id: { gt: lastTransactionId }, [field]: { in: remainingIds } },
            orderBy: { id: "asc" },
            take: chunkSize,
            select: { id: true, [field]: true, groupId: true, machineId: true },
          });
          if (!rows.length) break;
          lastTransactionId = rows[rows.length - 1].id;
          for (const row of rows) {
            const dieId = row[field];
            if (dieId != null && !usageByDieId.has(dieId)) {
              usageByDieId.set(dieId, { groupId: row.groupId, machineId: row.machineId, piority });
            }
          }
          if (rows.length < chunkSize) break;
        }
      }

      const machineIds = [...new Set([...usageByDieId.values()].map(usage => usage.machineId))];
      const machines = machineIds.length ? await prisma.machine.findMany({
        where: { id: { in: machineIds } },
        select: { id: true, name: true },
      }) : [];
      const machineNames = new Map(machines.map(machine => [machine.id, machine.name]));

      const mappingByDieId = new Map();
      let lastMappingId = 0;
      while (true) {
        const mappings = await prisma.mapDieMachineGroup.findMany({
          where: { status: "use", dieId: { in: dieIds }, id: { gt: lastMappingId } },
          orderBy: { id: "asc" },
          take: chunkSize,
          select: { id: true, dieId: true, groupId: true },
        });
        if (!mappings.length) break;
        lastMappingId = mappings[mappings.length - 1].id;
        for (const mapping of mappings) {
          const current = mappingByDieId.get(mapping.dieId);
          const activeGroupId = usageByDieId.get(mapping.dieId)?.groupId;
          if (!current || (mapping.groupId === activeGroupId && current.groupId !== activeGroupId)) {
            mappingByDieId.set(mapping.dieId, mapping);
          }
        }
        if (mappings.length < chunkSize) break;
      }
      const groupIds = [...new Set([...mappingByDieId.values()].map(mapping => mapping.groupId))];
      const groups = groupIds.length ? await prisma.group.findMany({
        where: { id: { in: groupIds } },
        select: { id: true, name: true },
      }) : [];
      const groupNames = new Map(groups.map(group => [group.id, group.name]));

      for (const die of dies) {
        const usage = usageByDieId.get(die.id);
        const mapping = mappingByDieId.get(die.id);
        results.push({
          dieId: die.id,
          dieName: die.name,
          dieState: die.state,
          groupId: mapping?.groupId ?? null,
          groupName: groupNames.get(mapping?.groupId) ?? "",
          machine: machineNames.get(usage?.machineId) ?? "",
          piority: usage?.piority ?? "",
        });
      }
      if (dies.length < chunkSize) break;
    }
    return res.send({ results });
  } catch (e) {
    return res.status(500).send({ error: e.message });
  }
},



updateDieConfirm: async (req, res) => {
  try {
    const { dieId, dieState, userId } = req.body ?? {};
    const id = Number(dieId);
    const operatorId = Number(userId);

    if (!Number.isInteger(id) || id <= 0 ||
        !Number.isInteger(operatorId) || operatorId <= 0 ||
        typeof dieState !== "string" || !dieState.trim()) {
      return res.status(400).send({ message: "invalid_die_confirm_fields" });
    }

    const result = await prisma.$transaction(async tx => {
      const die = await tx.die.findFirst({ where: { id, status: "use" } });
      if (!die) return null;

      const confirmation = await tx.dieConfirm.create({
        data: { dieId: id, userId: operatorId, stateLoc: dieState },
      });
      const updatedDie = await tx.die.update({
        where: { id },
        data: { state: dieState },
      });
      return { confirmation, die: updatedDie };
    });

    if (!result) return res.status(404).send({ message: "die_not_found" });
    return res.send({ message: "update_die_confirm_success", data: result });
  } catch (e) {
    return res.status(500).send({ error: e.message });
  }
}













};
