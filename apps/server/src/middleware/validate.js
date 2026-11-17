/** Validates `req.body` against a Joi schema and replaces it with sanitized output. */
export function validateBody(schema) {
  return (req, _res, next) => {
    const { error, value } = schema.validate(req.body, {
      abortEarly: false,
      stripUnknown: true,
    });

    if (error) {
      next(error);
      return;
    }

    req.body = value;
    next();
  };
}
