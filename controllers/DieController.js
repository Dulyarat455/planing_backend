const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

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
