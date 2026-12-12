const jwt = require('jsonwebtoken');
const { Types } = require('mongoose');
const { User } = require('../models');
const HttpError = require('../utils/http-error');

const issuer = 'personal-budget-tracker-lg4';
const audience = 'personal-budget-tracker-api';

function issueToken(userId, { jwtSecret, jwtTtl }) {
  return jwt.sign({}, jwtSecret, {
    algorithm: 'HS256', subject: String(userId), issuer, audience, expiresIn: jwtTtl,
  });
}

function authenticate({ jwtSecret }) {
  return async (req, res, next) => {
    const header = req.get('authorization') ?? '';
    const match = header.match(/^Bearer ([^\s]+)$/i);
    if (!match) throw new HttpError(401, 'AUTH_REQUIRED', 'A Bearer token is required.');

    let payload;
    try {
      payload = jwt.verify(match[1], jwtSecret, { algorithms: ['HS256'], issuer, audience });
    } catch (error) {
      if (error.name === 'TokenExpiredError') {
        throw new HttpError(401, 'TOKEN_EXPIRED', 'Your session expired. Sign in again.');
      }
      throw new HttpError(401, 'INVALID_TOKEN', 'The Bearer token is invalid.');
    }

    if (typeof payload.sub !== 'string' || !/^[a-f\d]{24}$/i.test(payload.sub)) {
      throw new HttpError(401, 'INVALID_TOKEN', 'The Bearer token is invalid.');
    }
    const user = await User.findById(payload.sub);
    if (!user) throw new HttpError(401, 'AUTH_REQUIRED', 'This account is unavailable.');
    req.user = user;
    req.userId = new Types.ObjectId(payload.sub);
    next();
  };
}

module.exports = { authenticate, issueToken };
