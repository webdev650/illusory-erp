import mongoose from 'mongoose';

export const connectDB = async () => {
  const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (!uri) {
    console.error('❌ MONGO_URI is missing in .env file!');
    process.exit(1);
  }

  if (process.env.NODE_ENV === 'production') {
    const lowerUri = uri.toLowerCase();
    if (/localhost|127\.0\.0\.1|\/(dev|test|local|illusory_dev|illusory-dev)(\?|$)/i.test(lowerUri)) {
      console.error('❌ Production startup blocked: MONGODB_URI points to a dev/local/test database.');
      process.exit(1);
    }
    const userMatch = uri.match(/^mongodb(?:\+srv)?:\/\/([^:]+):/i);
    const dbUser = userMatch ? decodeURIComponent(userMatch[1]).toLowerCase() : '';
    if (['admin', 'root', 'atlasadmin', 'dbadmin'].includes(dbUser)) {
      console.error(`❌ Production startup blocked: database user "${dbUser}" has admin privileges. Use a least-privilege production user.`);
      process.exit(1);
    }
  }

  try {
    const conn = await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
    });
    if (process.env.NODE_ENV === 'production') {
      try {
        const status = await conn.connection.db.command({ connectionStatus: 1 });
        const roles = status?.authInfo?.authenticatedUserRoles || [];
        const hasAdminRole = roles.some((r) =>
          ['root', 'atlasAdmin', 'dbAdminAnyDatabase', 'userAdminAnyDatabase'].includes(r.role)
        );
        if (hasAdminRole) {
          console.error('❌ Production startup blocked: connected MongoDB user has cluster-admin roles.');
          await mongoose.disconnect();
          process.exit(1);
        }
      } catch {
        // Ignore if connectionStatus is restricted
      }
    }
    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error(`❌ MongoDB Connection Error: ${error.message}`);
    process.exit(1);
  }
};
