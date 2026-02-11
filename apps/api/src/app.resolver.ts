import { Args, Query, Resolver } from '@nestjs/graphql';
import { AppService } from './app.service.js';

import { AllowAnonymous } from '@thallesp/nestjs-better-auth';

@AllowAnonymous()
@Resolver()
export class AppResolver {
  constructor(private readonly appService: AppService) {}

  @Query(() => String)
  hello(): string {
    return this.appService.getHello();
  }

  @Query(() => String)
  helloUser(@Args('name') name: string): string {
    return this.appService.getHelloUser(name);
  }
}
