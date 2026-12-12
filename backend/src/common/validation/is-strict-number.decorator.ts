import { registerDecorator, ValidationOptions } from 'class-validator';

/**
 * Accepts only a real finite number: typeof value === 'number' &&
 * Number.isFinite(value). Rejects null, undefined, "" and non-numeric strings
 * that a lenient Transform would otherwise coerce to 0 or NaN.
 *
 * The global ValidationPipe already transforms (implicit conversion included),
 * so by the time validators run a JSON string like "1500" may already be a
 * number; this decorator guards the cases transformation cannot or must not
 * rescue (null, "", "abc").
 */
export function IsStrictNumber(validationOptions?: ValidationOptions) {
  return function (object: unknown, propertyName: string) {
    registerDecorator({
      name: 'isStrictNumber',
      target: (object as { constructor: unknown }).constructor as Function,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown): value is number {
          return typeof value === 'number' && Number.isFinite(value);
        },
        defaultMessage() {
          return 'must be a number';
        },
      },
    });
  };
}