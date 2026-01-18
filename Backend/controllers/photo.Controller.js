import db from "../utils/db.js";

import crypto from 'crypto'
import ENV from '../config/environment.js'

import { S3Client, PutObjectCommand, GetObjectCommand,DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import fs from 'node:fs'


const s3 = new S3Client({ region: ENV.AWS_REGION });

const ALLOWED_TYPES = new Set((ENV.S3_ALLOWED_IMAGE_TYPES || '').split(',').map(s => s.trim()).filter(Boolean));
const PHASES = new Set(['before','after']);

export async function uploadInterventionReportPhoto(req,res) {
    const {interventionId} =req.params
    const {phase,fileName,contentType}=req.body
    
    if (!PHASES.has(phase) || !fileName || !contentType) {
        return res.status(400).json({ error: 'phase, fileName, and contentType are required' });
    }
    
    if (!ALLOWED_TYPES.has(contentType)) {
        return res.status(400).json({ error: 'Unsupported image type' });
    }

    try {
        const intervention=await db.Connection.intervention.findUnique({
            where:{intervention_id:interventionId},
            select:{status:true}
        })
        if(!intervention){
            return res.status(404).json({error:'Intervention not found!'})
    
        }
    
        if(intervention.status !=='APPROVED'){
            return res.status(400).json({error:'upload photo Only for APPROVED Intervention status!'})
        }       
       
        //const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
        const safeName = String(file.originalname || 'photo').replace(/[^\w.\-]/g, '_')
        const key = `${ENV.S3_PHOTOS_PREFIX}${interventionId}/${phase}/${Date.now()}_${crypto.randomUUID()}_${safeName}`;
        
        const cmd = new PutObjectCommand({
            Bucket: ENV.S3_BUCKET_NAME,
            Key: key,
            ContentType: contentType,
           
        });
      const expiresIn =  Number(ENV.S3_PRESIGN_PUT_TTL || 300); // 5 minutes to upload
      const url = await getSignedUrl(s3, cmd, { expiresIn });
    
      return res.json({ url, key, expiresIn });
    } catch (error) {
        console.error('presignInterventionPhoto error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }


}

export async function getInterventionReportPhotos(req, res) {
    const { reportId } = req.params;
    const rpt = await db.Connection.interventionReport.findUnique({
      where: { report_id: reportId },
      select: { photo_before: true, photo_after: true },
    });
    if (!rpt) return res.status(404).json({ error: 'Report not found' });
  
    const makeSigned = async (key) => {
      if (!key) return null;
      const cmd = new GetObjectCommand({ Bucket: ENV.S3_BUCKET_NAME, Key: key });
      return getSignedUrl(s3, cmd, { expiresIn: Number(ENV.S3_PRESIGN_GET_TTL || 180) }); // 3 minutes view
    };
  
    const beforeUrl = await makeSigned(rpt.photo_before);
    const afterUrl  = await makeSigned(rpt.photo_after);
  
    return res.json({ beforeUrl, afterUrl, expiresIn: Number(ENV.S3_PRESIGN_GET_TTL || 180) });
    
}

// UPDATE (replace one photo)
export async function updateInterventionReportPhoto(req, res) {
    const { reportId } = req.params;
    const { phase, newKey, deleteOld } = req.body || {};
  
    if (!['before', 'after'].includes(phase)) {
      return res.status(400).json({ error: "phase must be 'before' or 'after'" });
    }
  
    try {
      // Load  report 
      const rpt = await db.Connection.interventionReport.findUnique({
        where: { report_id: reportId },
        select: {
          photo_before: true,
          photo_after: true,
          intervention: { select: { intervention_id: true, status: true } },
        },
      });
      if (!rpt) return res.status(404).json({ error: 'Report not found' });
  
      // Only allow changes while APPROVED 
      if (rpt.intervention.status !== 'APPROVED') {
        return res.status(400).json({ error: 'Photo changes allowed only for APPROVED interventions' });
      }
  
      const currentKey = phase === 'before' ? rpt.photo_before : rpt.photo_after;
  
      if (!newKey) {
        return res.status(400).json({ error: 'newKey is required to replace a photo' });
      }
  
      // Ensure the key lives under the expected prefix and phase
      const expectedPrefix = `${ENV.S3_PHOTOS_PREFIX}${rpt.intervention.intervention_id}/${phase}/`;
      if (!newKey.startsWith(expectedPrefix)) {
        return res.status(400).json({ error: `newKey must start with ${expectedPrefix}` });
      }
  
      // No-op short circuit
      if (currentKey === newKey) {
        return res.json({
          message: 'No change',
          photo_before: phase === 'before' ? newKey : rpt.photo_before,
          photo_after:  phase === 'after'  ? newKey : rpt.photo_after,
        });
      }
  
      // replace fields in DB 
      const data = phase === 'before' ? { photo_before: newKey } : { photo_after: newKey };
      const updated = await db.Connection.interventionReport.update({
        where: { report_id: reportId },
        data,
        select: { photo_before: true, photo_after: true },
      });
  
      //delete the previous S3 object after successful swap
      if (deleteOld && currentKey) {
        const del = new DeleteObjectCommand({
          Bucket: ENV.S3_BUCKET_NAME,
          Key: currentKey,
        });
        await s3.send(del);
      }
  
      return res.json({ message: 'Photo updated', ...updated });
    } catch (error) {
      console.error('updateInterventionReportPhoto error:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }
  
  // DELETE (remove one photo)
  export async function deleteInterventionReportPhotos(req, res) {
    const { reportId } = req.params;
    const { phase } = req.body || {};
  
    if (!['before', 'after'].includes(phase)) {
      return res.status(400).json({ error: "phase must be 'before' or 'after'" });
    }
  
    try {
      // Load report 
      const rpt = await db.Connection.interventionReport.findUnique({
        where: { report_id: reportId },
        select: {
          photo_before: true,
          photo_after: true,
          intervention: { select: { intervention_id: true, status: true } },
        },
      });
      if (!rpt) return res.status(404).json({ error: 'Report not found' });
  
      if (rpt.intervention.status !== 'APPROVED') {
        return res.status(400).json({ error: 'Photo changes allowed only for APPROVED interventions' });
      }
  
      const currentKey = phase === 'before' ? rpt.photo_before : rpt.photo_after;
  
      // Delete S3 object if present
      if (currentKey) {
        const del = new DeleteObjectCommand({
          Bucket: ENV.S3_BUCKET_NAME,
          Key: currentKey,
        });
        await s3.send(del);
      }
  
      // Null the DB field
      const data = phase === 'before' ? { photo_before: null } : { photo_after: null };
      const updated = await db.Connection.interventionReport.update({
        where: { report_id: reportId },
        data,
        select: { photo_before: true, photo_after: true },
      });
  
      return res.json({ message: 'Photo deleted', ...updated });
    } catch (error) {
      console.error('deleteInterventionReportPhotos error:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }


   // --- Direct upload (using Multer) ---
 export async function uploadReportPhotoDirect(req, res) {
  try {
    const { reportId } = req.params;
    const phase = (req.body?.phase || '').toLowerCase();
    if (!reportId || (phase !== 'before' && phase !== 'after')) {
      return res.status(400).json({ error: 'reportId and valid phase (before|after) are required' });
    }

    // file provided by multer middleware
    const file = req.file;
    if (!file) {
      return res.status(400).json({ error: 'file is required (multipart/form-data, field name "file")' });
    }

    // Content-type allow list from env
    const allowed = (ENV.S3_ALLOWED_IMAGE_TYPES || 'image/jpeg,image/png,image/webp')
      .split(',')
      .map(s => s.trim());
    if (!allowed.includes(file.mimetype)) {
      return res.status(400).json({ error: `Unsupported image type. Allowed: ${allowed.join(', ')}` });
    }

    //   allow up to ~100MB
    if (file.size && file.size > 100 * 1024 * 1024) {
      return res.status(413).json({ error: 'File too large (max 100MB)' });
    }

    // Fetch report   intervention for path
    const report = await db.Connection.interventionReport.findUnique({
      where: { report_id: reportId },
      select: { report_id: true, intervention_id: true, photo_before: true, photo_after: true }
    });
    if (!report) return res.status(404).json({ error: 'Report not found' });

    // Build S3 key: report_photo/<interventionId>/<phase>/ts_uuid_sanitizedName
    const safeName = String(file.originalname || 'photo').replace(/[^\w.\-]/g, '_');
    const stamp = Date.now();
    const random = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2);
    const key = `${ENV.S3_PHOTOS_PREFIX}${report.intervention_id}/${phase}/${stamp}_${random}_${safeName}`;

    // Upload to S3 (supports memoryStorage or diskStorage)
    const body = file.buffer ?? fs.createReadStream(file.path);
    const putCmd = new PutObjectCommand({
      Bucket: ENV.S3_BUCKET_NAME,
      Key: key,
      Body: body,
      ContentType: file.mimetype
    });
    await s3.send(putCmd);

    // Update DB and delete old photo if present
    const oldKey = phase === 'before' ? report.photo_before : report.photo_after;
    const updated = await db.Connection.interventionReport.update({
      where: { report_id: reportId },
      data: phase === 'before' ? { photo_before: key } : { photo_after: key },
      select: { report_id: true, photo_before: true, photo_after: true }
    });

    if (oldKey && oldKey !== key) {
      try {
        await s3.send(new DeleteObjectCommand({ Bucket: ENV.S3_BUCKET_NAME, Key: oldKey }));
      } catch (e) {
        console.error('S3 delete (old photo) failed', e?.message);
      }
    }

    // Optionally return a presigned GET so FE can display immediately
    const getCmd = new GetObjectCommand({ Bucket: ENV.S3_BUCKET_NAME, Key: key });
    const viewUrl = await getSignedUrl(s3, getCmd, { expiresIn: Number(ENV.S3_PRESIGN_GET_TTL || 180) });

    return res.json({ message: 'Photo uploaded', key, viewUrl, ...updated });
  } catch (err) {
    console.error('uploadReportPhotoDirect error', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
