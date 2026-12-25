import { GraphQLError, GraphQLScalarType, Kind, type ValueNode } from 'graphql';

function parseIsoDate(raw: string): Date {
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    throw new GraphQLError(`Invalid DateTime value: ${raw}`, {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  return parsed;
}

function serializeDateTime(value: unknown): string {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw new GraphQLError('Cannot serialize invalid Date instance', {
        extensions: { code: 'INTERNAL_SERVER_ERROR' },
      });
    }
    return value.toISOString();
  }
  if (typeof value === 'string') {
    return parseIsoDate(value).toISOString();
  }
  if (typeof value === 'number') {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      throw new GraphQLError(`Invalid DateTime timestamp: ${value}`, {
        extensions: { code: 'INTERNAL_SERVER_ERROR' },
      });
    }
    return parsed.toISOString();
  }
  throw new GraphQLError('DateTime cannot serialize non-date value', {
    extensions: { code: 'INTERNAL_SERVER_ERROR' },
  });
}

function parseDateTimeValue(value: unknown): Date {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw new GraphQLError('Invalid DateTime input', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
    return value;
  }
  if (typeof value === 'string') {
    return parseIsoDate(value);
  }
  if (typeof value === 'number') {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      throw new GraphQLError(`Invalid DateTime timestamp: ${value}`, {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
    return parsed;
  }
  throw new GraphQLError('DateTime must be a Date, ISO string, or timestamp', {
    extensions: { code: 'BAD_USER_INPUT' },
  });
}

function parseJsonLiteral(
  ast: ValueNode,
  variables?: Readonly<Record<string, unknown>> | null,
): unknown {
  switch (ast.kind) {
    case Kind.STRING:
    case Kind.BOOLEAN:
      return ast.value;
    case Kind.INT:
    case Kind.FLOAT:
      return Number(ast.value);
    case Kind.NULL:
      return null;
    case Kind.OBJECT: {
      const obj: Record<string, unknown> = {};
      for (const field of ast.fields) {
        obj[field.name.value] = parseJsonLiteral(field.value, variables);
      }
      return obj;
    }
    case Kind.LIST:
      return ast.values.map((item) => parseJsonLiteral(item, variables));
    case Kind.VARIABLE:
      return variables ? variables[ast.name.value] : undefined;
    default:
      return undefined;
  }
}

export const DateTimeScalar = new GraphQLScalarType({
  name: 'DateTime',
  description:
    'DateTime custom scalar type supporting Date objects and ISO timestamp strings',
  serialize: serializeDateTime,
  parseValue: parseDateTimeValue,
  parseLiteral(ast): Date | null {
    if (ast.kind === Kind.STRING) {
      return parseIsoDate(ast.value);
    }
    if (ast.kind === Kind.INT) {
      return parseDateTimeValue(Number(ast.value));
    }
    if (ast.kind === Kind.NULL) {
      return null;
    }
    throw new GraphQLError('DateTime literal must be a string or integer', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  },
});

export const JSONScalar = new GraphQLScalarType({
  name: 'JSON',
  description:
    'The `JSON` scalar type represents JSON values as specified by ECMA-404.',
  serialize(value: unknown): unknown {
    return value === undefined ? null : value;
  },
  parseValue(value: unknown): unknown {
    return value;
  },
  parseLiteral: parseJsonLiteral,
});

export const SCALAR_CONFIGS: Readonly<Record<string, GraphQLScalarType>> = {
  DateTime: DateTimeScalar,
  JSON: JSONScalar,
};
