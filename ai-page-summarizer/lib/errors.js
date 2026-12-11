/** An error that is safe to show to the user, with the HTTP status to send. */
export class AppError extends Error {
  constructor(message, status = 500) {
    super(message);
    this.name = "AppError";
    this.status = status;
  }
}
