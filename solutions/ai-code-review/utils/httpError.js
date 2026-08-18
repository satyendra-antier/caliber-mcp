// Shared error envelope used by middleware + routes.

function sendError(res, status, code, message, details = {}, requestId) {
  const body = {
    error: { code, message, details: details || {} },
  };
  if (requestId) body.requestId = requestId;
  return res.status(status).json(body);
}

module.exports = { sendError };
