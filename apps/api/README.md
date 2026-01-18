# With-NestJs | API

## Getting Started

### Database Setup (Supabase)

This project is configured to use Supabase as the database provider. To set up your database:

1. **Create a Supabase project** at [supabase.com](https://supabase.com)

2. **Get your connection string** from:
   - Supabase Dashboard > Project Settings > Database > Connection string (URI)
   - Format: `postgresql://postgres:[YOUR-PASSWORD]@db.[YOUR-PROJECT-REF].supabase.co:5432/postgres`

3. **Set up environment variables** (create a `.env` file in the `apps/api` directory):
   ```env
   # Database Configuration
   DATABASE_URL=postgresql://postgres:[YOUR-PASSWORD]@db.[YOUR-PROJECT-REF].supabase.co:5432/postgres
   
   # SSL Configuration (required for Supabase)
   DATABASE_SSL=true
   DATABASE_SSL_REJECT_UNAUTHORIZED=false
   
   # Connection Pool Settings
   DATABASE_POOL_MAX=20
   
   # Better Auth Configuration
   BETTER_AUTH_SECRET=your-secret-key-here-change-in-production
   BETTER_AUTH_URL=http://localhost:3000
   FRONTEND_URL=http://localhost:3001
   
   # JWT Configuration
   JWT_ACCESS_SECRET=your-jwt-access-secret
   JWT_REFRESH_SECRET=your-jwt-refresh-secret
   
   # Environment
   NODE_ENV=development
   ```

4. **Run database migrations**:
   ```bash
   cd apps/api
   npx prisma migrate deploy
   # or for development
   npx prisma migrate dev
   ```

### Running the Development Server

First, run the development server:

```bash
pnpm run dev
# Also works with NPM, YARN, BUN, ...
```

By default, your server will run at [localhost:3000](http://localhost:3000). You can use your favorite API platform like [Insomnia](https://insomnia.rest/) or [Postman](https://www.postman.com/) to test your APIs

You can start editing the demo **APIs** by modifying [linksService](./src/links/links.service.ts) provider.

### Important Note 🚧

If you plan to `build` or `test` the app. Please make sure to build the `packages/*` first.

## Learn More

Learn more about `NestJs` with following resources:

- [Official Documentation](https://docs.nestjs.com) - A progressive Node.js framework for building efficient, reliable and scalable server-side applications.
- [Official NestJS Courses](https://courses.nestjs.com) - Learn everything you need to master NestJS and tackle modern backend applications at any scale.
- [GitHub Repo](https://github.com/nestjs/nest)
