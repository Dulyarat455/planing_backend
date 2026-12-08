const { PrismaClient } = require("@prisma/client");
const { create } = require("domain");
const prisma = new PrismaClient();

function parseId(value) {
  const id =
    typeof value === "string" && /^\d+$/.test(value.trim())
      ? Number(value)
      : value;
  return Number.isInteger(id) && id > 0 && id <= 2147483647 ? id : null;
}

function parseTarget(value) {
  const target =
    typeof value === "string" && /^\d+$/.test(value.trim())
      ? Number(value)
      : value;
  return Number.isInteger(target) && target >= 0 && target <= 2147483647
    ? target
    : null;
}

module.exports = {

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
          state: "false"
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

  list: async (req, res) => {
    try {
      const rows = await prisma.die.findMany({
        where: {
          status: "use",
        },
        include: {
          MapDieMachineGroup: {
            orderBy: { id: "asc" },
            select: {
              id: true,
              target: true,
              Group: { select: { id: true, name: true } },
              Machine: { select: { id: true, name: true } },
            },
          },
        },
      });
      return res.send({ results: rows });
    } catch (e) {
      return res.status(500).send({ error: e.message });
    }
  },

  update: async (req, res) => {
    try {
      const { dieId, mappingId, name, groupId, machineId, target } = req.body ?? {};
      const dieName = typeof name === "string" ? name.trim() : "";
      if (
        !dieName ||
        dieId == null ||
        groupId == null ||
        machineId == null ||
        target == null
      ) {
        return res.status(400).send({ message: "missing_required_fields" });
      }

      const parsedDieId = parseId(dieId);
      const parsedGroupId = parseId(groupId);
      const parsedMachineId = parseId(machineId);
      const parsedMappingId = mappingId == null ? null : parseId(mappingId);
      const parsedTarget = parseTarget(target);
      if (
        parsedDieId === null ||
        parsedGroupId === null ||
        parsedMachineId === null ||
        parsedTarget === null ||
        (mappingId != null && parsedMappingId === null) ||
        dieName.length > 1000
      ) {
        return res.status(400).send({ message: "invalid_die_update_fields" });
      }

      const result = await prisma.$transaction(
        async (tx) => {
          const currentDie = await tx.die.findFirst({
            where: { id: parsedDieId, status: "use" },
            select: { id: true, MapDieMachineGroup: { select: { id: true } } },
          });
          if (!currentDie) return { status: 404, message: "die_not_found" };

          const mappings = currentDie.MapDieMachineGroup;
          if (parsedMappingId === null && mappings.length > 1) {
            return { status: 409, message: "die_mapping_id_required" };
          }
          const mapping =
            parsedMappingId === null
              ? mappings[0]
              : mappings.find((row) => row.id === parsedMappingId);
          if (parsedMappingId !== null && !mapping) {
            return { status: 404, message: "die_mapping_not_found" };
          }

          const duplicate = await tx.die.findFirst({
            where: { id: { not: parsedDieId }, name: dieName, status: "use" },
            select: { id: true },
          });
          if (duplicate) return { status: 400, message: "Die_name_already" };

          const group = await tx.group.findFirst({
            where: { id: parsedGroupId, status: "use" },
            select: { id: true },
          });
          if (!group) return { status: 404, message: "group_not_found" };

          const machine = await tx.machine.findFirst({
            where: { id: parsedMachineId, status: "use" },
            select: { id: true },
          });
          if (!machine) return { status: 404, message: "machine_not_found" };

          const die = await tx.die.update({
            where: { id: parsedDieId },
            data: { name: dieName },
            select: { id: true, name: true, status: true },
          });
          const mapDieMachineGroup = mapping
            ? await tx.mapDieMachineGroup.update({
                where: { id: mapping.id },
                data: {
                  groupId: parsedGroupId,
                  machineId: parsedMachineId,
                  target: parsedTarget,
                },
              })
            : await tx.mapDieMachineGroup.create({
                data: {
                  dieId: parsedDieId,
                  groupId: parsedGroupId,
                  machineId: parsedMachineId,
                  target: parsedTarget,
                },
              });

          return {
            status: 200,
            message: "update_die_success",
            data: { die, mapDieMachineGroup },
          };
        },
        { isolationLevel: "Serializable" }
      );

      const { status, ...response } = result;
      return res.status(status).send(response);
    } catch (e) {
      if (e.code === "P2034") {
        return res.status(409).send({ message: "die_update_conflict" });
      }
      return res.status(500).send({ error: e.message });
    }
  },


//  part Confirm Die

listDieConfirm: async (req, res) => {
  try{
    


  }catch(e){
    return res.status(500).send({ error: e.message });
  }

},



updateDieConfirm: async (req,res) => {
  try{

  }catch(e){
    return res.status(500).send({ error: e.message });
  }
}













};
