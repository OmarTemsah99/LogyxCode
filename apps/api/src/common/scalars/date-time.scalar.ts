import { CustomScalar, Scalar } from '@nestjs/graphql';
import { Kind, ValueNode } from 'graphql';

@Scalar('DateTime', () => Date)
export class DateTimeScalar implements CustomScalar<
  string | number | Date,
  Date
> {
  description =
    'DateTime custom scalar type supporting Date objects and ISO timestamp strings';

  parseValue(value: unknown): Date {
    if (value instanceof Date) {
      return value;
    }
    if (typeof value === 'string' || typeof value === 'number') {
      const d = new Date(value);
      if (!isNaN(d.getTime())) {
        return d;
      }
    }
    throw new Error(`Invalid DateTime value: ${value}`);
  }

  serialize(value: unknown): string | null {
    if (!value) return null;
    if (value instanceof Date) {
      return value.toISOString();
    }
    if (typeof value === 'string' || typeof value === 'number') {
      const d = new Date(value);
      if (!isNaN(d.getTime())) {
        return d.toISOString();
      }
    }
    return null;
  }

  parseLiteral(ast: ValueNode): Date | null {
    if (ast.kind === Kind.INT || ast.kind === Kind.STRING) {
      const d = new Date(ast.value);
      if (!isNaN(d.getTime())) {
        return d;
      }
    }
    return null;
  }
}
