const express = require("express");
const app = express();

const cors = require("cors");
const bodyParser = require("body-parser");
const dotenv  = require("dotenv");

dotenv.config();



const  userController = require('./controllers/UserController')
const  sectionController = require('./controllers/SectionController')
const  groupController = require('./controllers/GroupController')
const  dieController = require('./controllers/DieController')
const  machineController = require('./controllers/MachineController')
const  boardController = require('./controllers/BoardController')
const  historyController = require('./controllers/HistoryController')




app.use(cors());
// Parse export requests before the default 100 KB JSON parser.
app.use('/api/history/exportExcel', bodyParser.json({ limit: '5mb' }));

app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: false }));




//Board planning rows
app.post('/api/board/create', boardController.authorizeBoardChange, boardController.create);
app.post('/api/board/update', boardController.authorizeBoardChange, boardController.update);
app.post('/api/board/delete', boardController.authorizeBoardChange, boardController.delete);
app.post('/api/board/list', boardController.list);

//Board fullscreen images
app.get('/api/board/fullscreen-images', boardController.listImages);
app.get('/api/board/fullscreen-image', boardController.getImage);
app.get('/api/board/fullscreen-image/:id', boardController.getImage);
app.post(
    '/api/board/fullscreen-image',
    boardController.authorizeImageChange,
    express.raw({ type: boardController.imageTypes, limit: '10mb', inflate: false }),
    boardController.uploadImage,
    boardController.handleImageUploadError,
);
app.delete('/api/board/fullscreen-image/:id', boardController.authorizeImageChange, boardController.deleteImage);




//User
app.post('/api/user/create', (req, res) => userController.create(req,res))
app.post('/api/user/list', (req, res) => userController.list(req,res))
app.post('/api/user/signIn', (req, res) => userController.signIn(req,res))
app.post('/api/user/signInRfId', (req, res) => userController.signInRfId(req,res))


//Section
app.post('/api/section/create', (req, res) => sectionController.create(req,res))
app.get('/api/section/list', (req, res) => sectionController.list(req,res))


//Group
app.post('/api/group/create', (req, res) => groupController.create(req,res))
app.get('/api/group/list', (req, res) => groupController.list(req,res))


//die
app.post('/api/die/create', (req, res) => dieController.create(req,res))
app.post('/api/die/mapDieMachineGroup', (req, res) => dieController.mapDieMachineGroup(req,res))
app.get('/api/die/list', (req, res) => dieController.listDie(req,res))
app.get('/api/die/listMapDieMachineGroup', (req, res) => dieController.listMapDieMachineGroup(req,res))
app.post('/api/die/update', (req, res) => dieController.update(req,res))
app.post('/api/die/updateMapDieMachineGroup', (req, res) => dieController.updateMapDieMachineGroup(req,res))
app.post('/api/die/importMaster',
    dieController.authorizeMasterChange,
    express.raw({ type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', limit: '5mb', inflate: false }),
    dieController.importMaster,
    dieController.handleMasterImportError)
app.get('/api/die/clearMasterPreview', dieController.authorizeMasterChange, dieController.previewClearMaster)
app.delete('/api/die/clearMaster', dieController.authorizeMasterChange, dieController.clearMaster)
app.get('/api/die/listDieConfirm', (req, res) => dieController.listDieConfirm(req,res))
app.post('/api/die/updateDieConfirm', (req, res) => dieController.updateDieConfirm(req,res))






//machine
app.post('/api/machine/create', (req, res) => machineController.create(req,res))
app.get('/api/machine/list', (req, res) => machineController.list(req,res))


//history 
app.get('/api/history/list', (req, res) => historyController.list(req,res))
app.post('/api/history/exportExcel', (req, res) => historyController.exportExcel(req,res))





app.listen(3001, () =>{
    console.log("API Server Runing...");
})
