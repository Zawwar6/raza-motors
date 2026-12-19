import multer from 'multer';
import { ApiError } from '../utils/ApiError.js';

export const uploadExcel = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (/\.(xlsx|xls)$/i.test(file.originalname)) return cb(null, true);
    return cb(ApiError.badRequest('Only .xlsx or .xls files are accepted'));
  },
}).single('file');
