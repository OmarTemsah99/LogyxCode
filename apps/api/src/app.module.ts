import { Module } from '@nestjs/common';
import { AuthModule } from '@thallesp/nestjs-better-auth';
import { auth } from './lib/auth.js';

import { AppService } from './app.service.js';
import { GraphQLModule } from '@nestjs/graphql';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { ApolloServerPluginLandingPageLocalDefault } from '@apollo/server/plugin/landingPage/default';
import { join } from 'path';
import { AppResolver } from './app.resolver.js';
import { UsersModule } from './users/users.module.js';
import { PrismaModule } from './prisma.module.js';
import { CustomAuthModule } from './auth/auth.module.js';
import { DocumentsModule } from './documents/documents.module.js';
import { ProjectsModule } from './projects/projects.module.js';
import { FoldersModule } from './folders/folders.module.js';
import GraphQLJSON from 'graphql-type-json';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { BookmarksModule } from './bookmarks/bookmarks.module.js';
import { UploadsModule } from './uploads/uploads.module.js';
import { OrganizationsModule } from './organizations/organizations.module.js';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 20,
      },
    ]),
    GraphQLModule.forRoot<ApolloDriverConfig>({
      driver: ApolloDriver,
      autoSchemaFile: join(process.cwd(), 'src/schema.gql'),
      sortSchema: true,
      resolvers: {
        JSON: GraphQLJSON,
      },
      playground: false,
      plugins: [ApolloServerPluginLandingPageLocalDefault()],
      context: ({ req, res, extra }) => {
        if (extra) {
          return { req: extra.request, res };
        }
        return { req, res };
      },
      subscriptions: {
        'graphql-ws': true,
      },
    }),
    UsersModule,
    PrismaModule,
    AuthModule.forRoot({ auth }),
    CustomAuthModule,
    DocumentsModule,
    ProjectsModule,
    FoldersModule,
    BookmarksModule,
    UploadsModule,
    OrganizationsModule,
  ],
  providers: [AppService, AppResolver],
})
export class AppModule {}
