import multer from "multer";

const storage = multer.memoryStorage();

const MIME_TYPES = {
  "text/csv": "csv",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp"
};



export default function (fieldName, maxSizeBytes, maxCount = 1) {
  return multer({
    storage,
    limits: { fileSize: maxSizeBytes },              
    fileFilter(req, file, cb) {
      if (!MIME_TYPES[file.mimetype]) {
        return cb(new Error("Unsupported file type"), false);
      }
      cb(null, true);
    },
  })[maxCount > 1 ? "array" : "single"](fieldName, maxCount);
}

