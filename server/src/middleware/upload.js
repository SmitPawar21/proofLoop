const multer = require('multer');
const httpError = require('../utils/httpError');
const { MAX_UPLOAD_BYTES } = require('../validators/submissionValidators');

// Files are kept in memory only long enough to validate them and send them to
// Cloudinary. Nothing is written to the server's disk.
const parser = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 10 },
}).single('file');

const MESSAGES = {
  LIMIT_FILE_SIZE: [413, `File is too large. The maximum is ${MAX_UPLOAD_BYTES / 1024 / 1024} MB`],
  LIMIT_FILE_COUNT: [400, 'Upload one file at a time'],
  LIMIT_UNEXPECTED_FILE: [400, 'Send the file in a field named "file"'],
};

// Parses an optional single file into req.file. Multer's errors become
// normal JSON errors for the central error handler.
function uploadEvidence(req, res, next) {
  parser(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      const [status, message] = MESSAGES[err.code] || [400, 'Invalid upload'];
      return next(httpError(status, message, status === 413 ? { file: message } : undefined));
    }
    next(err);
  });
}

module.exports = { uploadEvidence };
