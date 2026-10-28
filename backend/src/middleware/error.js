export const notFound = (req, res) => {
  res.status(404).json({ success: false, message: `Route not found: ${req.originalUrl}` });
};

export const errorHandler = (err, _req, res, _next) => {
  console.error('Error:', err.message);
  let status = err.status || 500;
  let message = err.message || 'Server error';

  if (err.name === 'MulterError') {
    status = 400;
    if (err.code === 'LIMIT_FILE_SIZE') message = 'Resume file is too large. Maximum size is 5 MB.';
    else message = 'File upload error. Only PDF files are allowed.';
  } else if (err.name === 'ValidationError') {
    status = 400;
    message = Object.values(err.errors).map((e) => e.message).join(', ');
  } else if (err.name === 'CastError') {
    status = 400;
    message = 'Invalid resource identifier';
  }

  res.status(status).json({ success: false, message });
};
