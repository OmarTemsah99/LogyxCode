import { Module, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { SentryModule } from '@sentry/nestjs/setup';
import { AuthModule } from '@thallesp/nestjs-better-auth';
import { auth } from './lib/auth.js';

import { AppService } from './app.service.js';
import { GraphQLModule } from '@nestjs/graphql';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { ApolloServerPluginLandingPageLocalDefault } from '@apollo/server/plugin/landingPage/default';
import { join } from 'path';
import { AppResolver } from './app.resolver.js';
import { UsersModule } from './users/users.module.js';
import { Prisma8Module } from './prisma8.module.js';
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
import { BoardElementsModule } from './board-elements/board-elements.module.js';
import { FokeraModule } from './fokera/fokera.module.js';
import { ThoughtBubbleModule } from './thought-bubble/thought-bubble.module.js';
import { KanbanModule } from './kanban/kanban.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { HealthCheckController } from './health-check.controller.js';
import { MailModule } from './mail/mail.module.js';
import { ApiKeysModule } from './api-keys/api-keys.module.js';
import { ApiKeyMiddleware } from './common/middleware/api-key.middleware.js';
import { CustomAuthGuard } from './auth/guards/custom-auth.guard.js';
import { GqlThrottlerGuard } from './common/guards/gql-throttler.guard.js';
import { SearchModule } from './search/search.module.js';
import { SyncModule } from './sync/sync.module.js';
import { DateTimeScalar } from './common/scalars/date-time.scalar.js';
import { TenantCryptoModule } from './common/crypto/tenant-crypto.module.js';
import { CoreModule } from './core/core.module.js';

@Module({
  imports: [
    SentryModule.forRoot(),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 100,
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
        introspection:
          process.env.GRAPHQL_INTROSPECTION === 'true' ||
          (process.env.NODE_ENV !== 'production' &&
            process.env.IS_PUBLIC_DEPLOYMENT !== 'true' &&
            !process.env.VERCEL &&
            !process.env.RENDER),
        playground: false,
        plugins:
          process.env.NODE_ENV === 'production'
            ? []
            : [ApolloServerPluginLandingPageLocalDefault()],
        formatError: (error: any) => {
          if (process.env.NODE_ENV === 'production') {
            if (error.extensions) {
              delete error.extensions.stackTrace;
              delete error.extensions.exception;
            }

            const originalError =
              error.extensions?.originalError || error.originalError;
            const errorMessage = error.message || '';
            const originalMessage = originalError?.message || '';
            const errorName = originalError?.name || '';

            const isPrismaOrDb =
              errorMessage.toLowerCase().includes('prisma') ||
              errorMessage.toLowerCase().includes('sql') ||
              errorMessage.toLowerCase().includes('database') ||
              originalMessage.toLowerCase().includes('prisma') ||
              originalMessage.toLowerCase().includes('sql') ||
              originalMessage.toLowerCase().includes('database') ||
              errorName.toLowerCase().includes('prisma');

            if (isPrismaOrDb) {
              console.error('[DATABASE ERROR]:', originalError || error);
              return {
                ...error,
                message: 'Internal Server Error',
                extensions: {
                  ...error.extensions,
                  code: 'INTERNAL_SERVER_ERROR',
                },
              };
            }
          }
          return error;
        },
        context: ({ req, res, extra, connectionParams }) => {
          if (extra) {
            return { req: extra.request, res, connectionParams };
          }
          return { req, res };
        },
        subscriptions: {
          'graphql-ws': {
            onConnect: (context: any) => {
              const token = context.connectionParams?.token;
              if (!token || typeof token !== 'string') {
                return false;
              }

              const session = wsAuthService.acknowledgeToken(token);
              if (!session) {
                return false;
              }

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
    Prisma8Module,
    TenantCryptoModule,
    CoreModule,
    AuthModule.forRoot({
      auth,
      disableGlobalAuthGuard: true,
      bodyParser: {
        json: { limit: '25mb' },
        urlencoded: { limit: '25mb', extended: true },
      },
    }),
    CustomAuthModule,
    DocumentsModule,
    ProjectsModule,
    FoldersModule,
    BookmarksModule,
    UploadsModule,
    OrganizationsModule,
    ThoughtsBoardModule,
    BoardElementsModule,
    FokeraModule,
    ThoughtBubbleModule,
    KanbanModule,
    NotificationsModule,
    MailModule,
    ApiKeysModule,
    SearchModule,
    SyncModule,
  ],
  controllers: [HealthCheckController],
  providers: [
    AppService,
    AppResolver,
    DateTimeScalar,
    {
      provide: APP_GUARD,
      useClass: CustomAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: GqlThrottlerGuard,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(ApiKeyMiddleware).forRoutes('*');
  }
}
