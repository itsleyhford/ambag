// backend/src/middleware/upload.js
// Reads ONE uploaded file ("file" field) into memory, with a size limit.
// Nothing is written to disk here: the receipt service saves the file only
// after it has checked the user's permission and the file's type.
// Requests that are not multipart (plain JSON links and notes) pass through.
import multer from "multer";
import { config } from "../config/env.js";
import { HttpError } from "../utils/httpError.js";

const parser = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 1, fields: 5 },
}).single("file");

export function receiptUpload(req, res, next) {
  parser(req, res, (error) => {
    if (!error) return next();
    if (error.code === "LIMIT_FILE_SIZE") {
      const message = `Files can be up to ${config.maxUploadMb} MB.`;
      return next(new HttpError(413, message, { file: message }));
    }
    if (error instanceof multer.MulterError) {
      return next(new HttpError(400, "Attach one file in the \"file\" field.", { file: "Attach one file." }));
    }
    return next(error);
  });
}
