import { registerDecorator, ValidationOptions } from 'class-validator';

/**
 * Accepts only a real JSON integer: typeof value === 'number' &&
 * Number.isInteger(value). Rejects strings ("2"), null, undefined and floats
 * (1.5) that a lenient Transform would otherwise coerce to an integer.
 */
export function IsStrictInteger(validationOptions?: ValidationOptions) {
  return function (object: unknown, propertyName: string) {
    registerDecorator({
      name: 'isStrictInteger',
      target: (object as { constructor: unknown }).constructor as Function,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown): value is number {
          return typeof value === 'number' && Number.isInteger(value);
        },
        defaultMessage() {
          return 'must be an integer';
        },
      },
    });
  };
}