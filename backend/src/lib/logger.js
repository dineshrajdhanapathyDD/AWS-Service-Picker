'use strict';

/**
 * Minimal structured logger for CloudWatch.
 *
 * Logs are JSON so they are queryable in CloudWatch Logs Insights. We never log
 * full user problem text or credentials; only lengths and non-sensitive fields,
 * to avoid leaking sensitive information into logs.
 */

function base(level, message, fields = {}) {
  const entry = {
    level,
    message,
    time: new Date().toISOString(),
    ...fields,
  };
  // eslint-disable-next-line no-console
  console.log(JSON.stringify(entry));
}

module.exports = {
  info: (message, fields) => base('INFO', message, fields),
  warn: (message, fields) => base('WARN', message, fields),
  error: (message, fields) => base('ERROR', message, fields),
};
