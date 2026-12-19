// The only file that talks to Cloudinary. Tests replace this module with a mock.
const crypto = require('crypto');
const cloudinary = require('cloudinary').v2;
const env = require('../config/env');

const { cloudName, apiKey, apiSecret, folder } = env.cloudinary;
const configured = Boolean(cloudName && apiKey && apiSecret);

if (configured) {
  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret, secure: true });
}

const isConfigured = () => configured;

// Uploads a file held in memory and resolves with Cloudinary's result
// (secure_url, public_id, resource_type, bytes, ...).
// Images use Cloudinary's "image" type. PDFs are stored as "raw" files, because
// many Cloudinary accounts block delivery of PDFs uploaded as images.
function uploadFile(buffer, { kind, taskId }) {
  const resourceType = kind === 'pdf' ? 'raw' : 'image';
  const options = {
    folder: `${folder}/${taskId}`,
    resource_type: resourceType,
    // Raw files keep the extension only if it is part of the public id.
    ...(kind === 'pdf' && { public_id: `${crypto.randomUUID()}.pdf` }),
  };

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(options, (error, result) =>
      error ? reject(error) : resolve(result)
    );
    stream.end(buffer);
  });
}

function deleteFile(publicId, resourceType) {
  return cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
}

module.exports = { isConfigured, uploadFile, deleteFile };
