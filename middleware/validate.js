function validate(schemas) {
  return (req, res, next) => {
    req.input = {};
    for (const [part, schema] of Object.entries(schemas)) {
      const result = schema.safeParse(req[part]);
      if (!result.success) {
        const details = result.error.issues.map(({ path, message }) => ({
          field: [part, ...path].join('.'),
          message,
        }));
        return res.status(400).json({
          error: { code: 'VALIDATION_ERROR', message: 'Check the submitted fields.', details },
        });
      }
      req.input[part] = result.data;
    }
    next();
  };
}

module.exports = validate;
