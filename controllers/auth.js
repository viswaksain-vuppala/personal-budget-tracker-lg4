const bcrypt = require('bcryptjs');
const { User } = require('../models');
const { issueToken } = require('../middleware/authenticate');
const HttpError = require('../utils/http-error');

const hashRounds = 12;
const dummyHash = bcrypt.hashSync('timing-placeholder', hashRounds);

async function register(req, res) {
  const { name, email, password } = req.input.body;
  if (await User.exists({ email })) throw new HttpError(409, 'DUPLICATE_EMAIL', 'This email is already registered.');
  const passwordHash = await bcrypt.hash(password, hashRounds);
  const user = await User.create({ name, email, passwordHash });
  res.status(201).json({ data: user });
}

function login(settings) {
  return async (req, res) => {
    const { email, password } = req.input.body;
    const user = await User.findOne({ email }).select('+passwordHash');
    const valid = await bcrypt.compare(password, user?.passwordHash ?? dummyHash);
    if (!user || !valid) throw new HttpError(401, 'INVALID_CREDENTIALS', 'The email or password is incorrect.');

    res.json({
      data: { user, token: issueToken(user._id, settings), expiresIn: settings.jwtTtl },
    });
  };
}

function getProfile(req, res) {
  res.json({ data: req.user });
}

async function updateProfile(req, res) {
  const user = await User.findByIdAndUpdate(req.userId, req.input.body, {
    returnDocument: 'after', runValidators: true,
  });
  res.json({ data: user });
}

module.exports = { register, login, getProfile, updateProfile };
