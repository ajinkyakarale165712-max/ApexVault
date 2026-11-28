const { Strategy: LocalStrategy } = require("passport-local");
const { Strategy: JwtStrategy, ExtractJwt } = require("passport-jwt");
const bcrypt = require("bcryptjs");
const { UserModel } = require("../model/UserModel");

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  console.error("FATAL: JWT_SECRET must be defined in .env");
  process.exit(1);
}

module.exports = function (passport) {
  // 1. Local Strategy for email + password login
  passport.use(
    new LocalStrategy(
      { usernameField: "email" },
      async (email, password, done) => {
        try {
          if (typeof email !== "string" || typeof password !== "string") {
            return done(null, false, { message: "Invalid email or password." });
          }

          const user = await UserModel.findOne({
            email: email.trim().toLowerCase(),
          });
          if (!user) {
            return done(null, false, { message: "Invalid email or password." });
          }

          const isMatch = await bcrypt.compare(password, user.password);
          if (!isMatch) {
            return done(null, false, { message: "Invalid email or password." });
          }

          return done(null, user);
        } catch (err) {
          return done(err);
        }
      }
    )
  );

  // 2. JWT Strategy for verifying logged-in requests
  passport.use(
    new JwtStrategy(
      {
        jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
        secretOrKey: JWT_SECRET,
      },
      async (jwtPayload, done) => {
        try {
          const user = await UserModel.findById(jwtPayload.id)
            .select("-password")
            .lean();
          if (user) {
            return done(null, user);
          }
          return done(null, false);
        } catch (err) {
          return done(err, false);
        }
      }
    )
  );
};
