class ApiError extends Error {
  // errorCode is an optional machine-readable string (e.g. "EMAIL_NOT_VERIFIED") the frontend can react to.
  // details is optional extra data for the frontend (e.g. which appointments would be affected).
  constructor(status, message, errorCode, details) {
    super(message);
    this.status = status;
    if (errorCode) this.errorCode = errorCode;
    if (details) this.details = details;
  }
}
module.exports = ApiError;
