import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';

/**
 * Consistent JSON error response for the whole API:
 *
 *   { "statusCode": <int>, "message": "<clear message>", "error": "<code>" }
 *
 * Codes: ValidationFailed, Unauthorized, Forbidden, NotFound, Conflict,
 *        InternalServerError.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      let message: string;
      let error: string;

      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
        error = HttpStatus[status] ?? 'Error';
      } else if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const anyResponse = exceptionResponse as Record<string, unknown>;
        // NestJS ValidationPipe failures expose an array under "message".
        if (Array.isArray(anyResponse.message)) {
          message = anyResponse.message.join(', ');
        } else {
          message = String(anyResponse.message ?? HttpStatus[status]);
        }
        error = String(anyResponse.error ?? HttpStatus[status]);
      } else {
        message = String(exceptionResponse ?? HttpStatus[status]);
        error = HttpStatus[status] ?? 'Error';
      }

      response.status(status).json({
        statusCode: status,
        message,
        error,
      });
      return;
    }

    // Unknown / unexpected error: never leak internals to the client.
    this.logger.error(exception);
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Internal server error',
      error: 'InternalServerError',
    });
  }
}