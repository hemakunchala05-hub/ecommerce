export function getErrorMessage(error, fallback = "Something went wrong. Please try again.") {
  const status = error?.status || error?.response?.status;
  const apiMessage = error?.response?.data?.message || error?.message;

  if (!error) return fallback;
  if (error.code === "ECONNABORTED" || status === 504) {
    return "The request timed out. Please try again.";
  }
  if (status === 503 || error.code === "ERR_NETWORK") {
    return "The store is temporarily unreachable. Please check that the API Gateway is running.";
  }
  if (status === 401) return apiMessage || "Please sign in to continue.";
  if (status === 403) return apiMessage || "You do not have permission to do that.";
  if (status === 404) return apiMessage || "We could not find that resource.";
  if (status === 409) return apiMessage || "This action conflicts with the current state.";
  if (status === 422) return apiMessage || "Please review the submitted details.";
  if (status === 400) return apiMessage || "Please check the details you entered.";
  if (status >= 500) return "A server error occurred. Please try again shortly.";
  return apiMessage || fallback;
}

export class ApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}
