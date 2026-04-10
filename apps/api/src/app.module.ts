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
import { WsAuthService } from './auth/ws-auth.service.js';
import { ThoughtsBoardModule } from './thoughts-board/thoughts-board.module.js';
import { FokeraModule } from './fokera/fokera.module.js';
import { ThoughtBubbleModule } from './thought-bubble/thought-bubble.module.js';
import { KanbanModule } from './kanban/kanban.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 20,
      },
    ]),
    GraphQLModule.forRootAsync<ApolloDriverConfig>({
      driver: ApolloDriver,
      imports: [CustomAuthModule],
      inject: [WsAuthService],
      useFactory: (wsAuthService: WsAuthService) => ({
        autoSchemaFile: join(process.cwd(), 'src/schema.gql'),
        sortSchema: true,
        resolvers: {
          JSON: GraphQLJSON,
        },
        playground: false,
        plugins: [ApolloServerPluginLandingPageLocalDefault()],
        context: ({ req, res, extra, connectionParams }) => {
          if (extra) {
            return { req: extra.request, res, connectionParams };
          }
          return { req, res };
        },
        subscriptions: {
          'graphql-ws': {
            onConnect: (context: any) => {
              console.log('WS Attempt:', context.connectionParams);
              const token = context.connectionParams?.token;
              if (!token || typeof token !== 'string') {
                console.log('WS Rejected: No valid token');
                return false;
              }

              const session = wsAuthService.acknowledgeToken(token);
              if (!session) {
                console.log('WS Rejected: Invalid or expired token');
                return false;
              }
              console.log('WS Connected:', session.user.email);

              // Map the session tightly into the HTTP upgrade request mock
              // This empowers standard AuthGuard and @Session() decorator seamlessly
              context.extra.request.session = session;
              context.extra.request.user = session.user;
              return true;
            },
          },
        },
      }),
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
    ThoughtsBoardModule,
    FokeraModule,
    ThoughtBubbleModule,
    KanbanModule,
    NotificationsModule,
  ],
  providers: [AppService, AppResolver],
})
export class AppModule {}
