import { Args, Context, Mutation, Resolver } from '@nestjs/graphql';
import { AuthService } from './auth.service';
import { AuthDto } from './dto/auth.dto';
import { Tokens } from './types/tokens.type';
import { Response, Request } from 'express';
import { UseGuards } from '@nestjs/common';
import { GqlAuthGuard } from './guards/gql-auth.guard';
import { GqlRefreshTokenGuard } from './guards/gql-refresh-token.guard';

@Resolver()
export class AuthResolver {
  constructor(private readonly authService: AuthService) {}

  @Mutation(() => Tokens)
  async signup(
    @Args('dto') dto: AuthDto,
    @Context() context: { res: Response },
  ) {
    const tokens = await this.authService.signup(dto);
    this.setCookies(context.res, tokens);
    return tokens;
  }

  @Mutation(() => Tokens)
  async signin(
    @Args('dto') dto: AuthDto,
    @Context() context: { res: Response },
  ) {
    const tokens = await this.authService.signin(dto);
    this.setCookies(context.res, tokens);
    return tokens;
  }

  @UseGuards(GqlAuthGuard)
  @Mutation(() => Boolean)
  async logout(@Context() context: { req: any; res: Response }) {
    await this.authService.logout(Number(context.req.user.userId));
    this.clearCookies(context.res);
    return true;
  }

  @UseGuards(GqlRefreshTokenGuard)
  @Mutation(() => Tokens)
  async refreshTokens(@Context() context: { req: any; res: Response }) {
    const userId = Number(context.req.user['sub']);
    const refreshToken = String(context.req.user['refreshToken']);
    const tokens = await this.authService.refreshTokens(userId, refreshToken);
    this.setCookies(context.res, tokens);
    return tokens;
  }

  private setCookies(res: Response, tokens: Tokens) {
    res.cookie('access_token', tokens.access_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 15 * 60 * 1000, // 15m
    });
    res.cookie('refresh_token', tokens.refresh_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7d
    });
  }

  private clearCookies(res: Response) {
    res.clearCookie('access_token');
    res.clearCookie('refresh_token');
  }
}
