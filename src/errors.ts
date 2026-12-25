/** An error that the HTTP layer turns into a status code. Everything else becomes a 500. */
export class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const unauthorized = (message = 'Unknown person.') => new HttpError(401, message);
export const forbidden = (message = 'You may not do this.') => new HttpError(403, message);
export const notFound = (message = 'Not found.') => new HttpError(404, message);
export const conflict = (message: string) => new HttpError(409, message);
export const invalid = (message: string) => new HttpError(422, message);
export const modelFailed = (message: string) => new HttpError(502, message);
