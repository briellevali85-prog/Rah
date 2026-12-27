
const errorHandler = (err, req, res, next) => {
  const statusCode =
    res.statusCode >= 400 ? res.statusCode : 500;

  if (process.env.NODE_ENV !== "production") {
    console.error(err);
  }

  res.status(statusCode).json({
    success: false,
    message: err.message || "Internal server error",
    ...(process.env.NODE_ENV !== "production" && {
      stack: err.stack
    })
  });
};

export default errorHandler;
