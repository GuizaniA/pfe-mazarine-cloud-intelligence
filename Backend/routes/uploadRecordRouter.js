// routes/uploadRecordRouter.js
import { Router } from 'express';
import { verifyAuth } from '../middlewares/verifyAuth.js';
import { requirePermission } from '../middlewares/requirePermission.js';
import {uploadFile,uploadFiles,listUploads, getUpload,deleteUpload} from '../controllers/uploadRecord.Controller.js';
import makeUploader from '../middlewares/multerConfig.js'; 

const router = Router();
router.use(verifyAuth);

// configure limits & field names
const MAX_BYTES = 100 * 1024 * 1024; // 100 MB 


const uploadSingle = makeUploader('file',  MAX_BYTES, 1);   // -> one file
const uploadArray  = makeUploader('files', MAX_BYTES, 10);  // -> files

// Single CSV/XLSX
router.post( '/single',requirePermission('uploadRecord.create'),uploadSingle,uploadFile);

// Multiple CSV/XLSX
router.post('/batch', requirePermission('uploadRecord.create'),uploadArray,uploadFiles);

// Browse uploads
router.get('/', requirePermission('uploadRecord.read'), listUploads);

// Upload detail + parsed measurements
router.get('/:uploadId', requirePermission('uploadRecord.read'), getUpload);

// Delete upload (cascades measurements)
router.delete('/:uploadId', requirePermission('uploadRecord.delete'), deleteUpload);

export default router;
