import { Resolver, Subscription, Args } from '@nestjs/graphql';
import { PubSub } from 'graphql-subscriptions';
import { UseGuards } from '@nestjs/common';
import { AuthGuard } from '@thallesp/nestjs-better-auth';
import { DocumentUpdatedEvent } from './entities/document-updated.entity.js';

export const pubSub = new PubSub();

@Resolver()
export class DocumentEventsResolver {
  @UseGuards(AuthGuard)
  @Subscription(() => DocumentUpdatedEvent, {
    filter: (payload, variables) => {
      // payload corresponds to { documentUpdated: { documentId: '...', updatedBy: '...' } }
      return payload.documentUpdated.documentId === variables.documentId;
    },
  })
  documentUpdated(@Args('documentId') documentId: string) {
    return pubSub.asyncIterableIterator('documentUpdated');
  }
}
