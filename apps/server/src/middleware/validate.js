/** Validates a request property against a Joi schema and stores sanitized output. */
function createValidator(sourceKey, schema, assignKey = sourceKey) {
  return (req, _res, next) => {
    const { error, value } = schema.validate(req[sourceKey], {
      abortEarly: false,
      stripUnknown: true,
    });

    if (error) {
      error.validationTarget = sourceKey;
      next(error);
      return;
    }

    req[assignKey] = value;
    next();
  };
}

/** Validates `req.body` against a Joi schema and replaces it with sanitized output. */
export function validateBody(schema) {
  return createValidator('body', schema, 'body');
}

/** Validates `req.params` against a Joi schema and replaces it with sanitized output. */
export function validateParams(schema) {
  return createValidator('params', schema, 'params');
}

/** Validates `req.query` against a Joi schema and stores sanitized output on `req.validatedQuery`. */
export function validateQuery(schema) {
  return createValidator('query', schema, 'validatedQuery');
}
