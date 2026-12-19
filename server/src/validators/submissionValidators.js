const MB = 1024 * 1024;

const FILE_RULES = {
  image: { mimeTypes: ['image/jpeg', 'image/png', 'image/webp'], maxBytes: 5 * MB, label: 'a JPEG, PNG or WebP image' },
  pdf: { mimeTypes: ['application/pdf'], maxBytes: 10 * MB, label: 'a PDF' },
};

// The largest file Multer accepts at all. The per-type limit is checked below.
const MAX_UPLOAD_BYTES = 10 * MB;

// Works out the real file type from the first bytes of the file. The
// Content-Type and file name come from the client and can't be trusted.
function detectMimeType(buffer) {
  const starts = (bytes, offset = 0) => bytes.every((byte, i) => buffer[offset + i] === byte);
  if (starts([0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8)) return 'image/webp';
  if (starts([0x25, 0x50, 0x44, 0x46, 0x2d])) return 'application/pdf'; // "%PDF-"
  return null;
}

function checkUrl(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) return { error: 'Enter a link to your evidence' };
  if (text.length > 2048) return { error: 'Link must be at most 2048 characters' };

  let parsed;
  try {
    parsed = new URL(text);
  } catch {
    return { error: 'Enter a valid URL starting with http:// or https://' };
  }
  // Blocks javascript:, data:, file: and similar links.
  if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname.includes('.')) {
    return { error: 'Enter a valid URL starting with http:// or https://' };
  }
  return { value: parsed.href };
}

const formatMB = (bytes) => `${bytes / MB} MB`;

// `file` is Multer's req.file (or undefined).
function validateSubmission(body = {}, file) {
  const errors = {};
  const data = {};

  const type = typeof body.type === 'string' ? body.type : '';
  if (!['image', 'pdf', 'url'].includes(type)) {
    errors.type = 'Choose an evidence type: image, pdf or url';
    return { data, errors };
  }
  data.type = type;

  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (description.length > 1000) errors.description = 'Description must be at most 1000 characters';
  else data.description = description;

  if (type === 'url') {
    if (file) errors.file = 'Do not attach a file when submitting a link';
    const result = checkUrl(body.url);
    if (result.error) errors.url = result.error;
    else data.url = result.value;
    return { data, errors };
  }

  const rule = FILE_RULES[type];
  const detected = file && detectMimeType(file.buffer);
  if (!file || file.size === 0) {
    errors.file = `Attach ${rule.label}`;
  } else if (!rule.mimeTypes.includes(detected)) {
    errors.file = `The file must be ${rule.label}`;
  } else if (file.size > rule.maxBytes) {
    errors.file = `The file is too large. The maximum for this type is ${formatMB(rule.maxBytes)}`;
  } else {
    data.mimeType = detected;
  }

  return { data, errors };
}

module.exports = { validateSubmission, detectMimeType, FILE_RULES, MAX_UPLOAD_BYTES };
