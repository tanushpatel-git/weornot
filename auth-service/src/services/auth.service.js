// Check existing account: queries PostgreSQL for the email.
// Hash password: Argon2id converts the password into a secure hash. We never store the original password.
// Create user: Prisma inserts the user into the users table.
// Return safe data: the response excludes passwordHash.

const argon2 = require("argon2");
const prisma = require("../config/database");
const {
  generateAccessToken,generateRefreshToken,verifyRefreshToken,} = require("../utils/jwt");
const crypto = require("crypto");
const registerUser = async ({
  fullName,
  email,
  password,
  contactNumber,
  address,
}) => {
  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (existingUser) {
    const error = new Error("An account with this email already exists");
    error.statusCode = 409;
    throw error;
  }

  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  try {
    return await prisma.user.create({
      data: {
        fullName,
        email,
        passwordHash,
        contactNumber,
        address,
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        contactNumber: true,
        address: true,
        createdAt: true,
      },
    });
  } catch (error) {
    if (error.code === "P2002") {
      const conflictError = new Error("An account with this email already exists");
      conflictError.statusCode = 409;
      throw conflictError;
    }

    throw error;
  }
};

const loginUser = async ({ email, password }) => {
  const user = await prisma.user.findUnique({
    where: { email },
  });

  if (!user) {
    const error = new Error("Invalid email or password");
    error.statusCode = 401;
    throw error;
  }

  const passwordMatches = await argon2.verify(
    user.passwordHash,
    password
  );

  if (!passwordMatches) {
    const error = new Error("Invalid email or password");
    error.statusCode = 401;
    throw error;
  }

  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user);

  const tokenHash = crypto
    .createHash("sha256")
    .update(refreshToken)
    .digest("hex");

  const decodedRefreshToken = require("jsonwebtoken").decode(refreshToken);

  await prisma.refreshToken.create({
    data: {
      tokenHash,
      userId: user.id,
      expiresAt: new Date(decodedRefreshToken.exp * 1000),
    },
  });

  return {
    user: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      contactNumber: user.contactNumber,
      address: user.address,
    },
    accessToken,
    refreshToken,
  };
};

const refreshUser = async (token) => {
  let payload;

  try {
    payload = verifyRefreshToken(token);
  } catch (error) {
    const authError = new Error("Invalid or expired refresh token");
    authError.statusCode = 401;
    throw authError;
  }

  if (!payload.sub || payload.type !== "refresh") {
    const error = new Error("Invalid or expired refresh token");
    error.statusCode = 401;
    throw error;
  }

  const tokenHash = crypto
    .createHash("sha256")
    .update(token)
    .digest("hex");

  return prisma.$transaction(async (tx) => {
    const storedToken = await tx.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    const now = new Date();

    if (
      !storedToken ||
      storedToken.userId !== payload.sub ||
      storedToken.revokedAt ||
      storedToken.expiresAt <= now
    ) {
      const error = new Error("Invalid or expired refresh token");
      error.statusCode = 401;
      throw error;
    }

    const revokeResult = await tx.refreshToken.updateMany({
      where: {
        id: storedToken.id,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: {
        revokedAt: now,
      },
    });

    if (revokeResult.count !== 1) {
      const error = new Error("Invalid or expired refresh token");
      error.statusCode = 401;
      throw error;
    }

    const user = storedToken.user;

    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);

    const decodedToken = require("jsonwebtoken").decode(refreshToken);

    const newStoredToken = await tx.refreshToken.create({
      data: {
        tokenHash: crypto
          .createHash("sha256")
          .update(refreshToken)
          .digest("hex"),
        userId: user.id,
        expiresAt: new Date(decodedToken.exp * 1000),
      },
    });

    await tx.refreshToken.update({
      where: { id: storedToken.id },
      data: {
        replacedBy: newStoredToken.id,
      },
    });

    return {
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        contactNumber: user.contactNumber,
        address: user.address,
      },
      accessToken,
      refreshToken,
    };
  });
};

const logoutUser = async (token) => {
  const tokenHash = crypto
    .createHash("sha256")
    .update(token)
    .digest("hex");

  await prisma.refreshToken.updateMany({
    where: {
      tokenHash,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
    },
  });
};


module.exports = {
  registerUser,
  loginUser,
refreshUser,
logoutUser,
};
