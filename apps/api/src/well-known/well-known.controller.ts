import { Controller, Get, Req, Res } from '@nestjs/common';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import {
  oauthProviderAuthServerMetadata,
  oauthProviderOpenIdConfigMetadata,
} from '@better-auth/oauth-provider';
import { auth } from '../lib/auth.js';
import type { Request, Response } from 'express';

/**
 * Serves OAuth 2.1 / OIDC discovery metadata.
 *
 * These endpoints are publicly accessible (no auth guard) and are
 * required for MCP clients (Claude Desktop, Cursor, etc.) to discover
 * the authorization server and initiate OAuth flows.
 *
 * Endpoint layout follows the Better Auth basePath convention:
 *   - OAuth AS metadata: /.well-known/oauth-authorization-server/api/auth
 *   - OpenID config:     /.well-known/openid-configuration
 */
@AllowAnonymous()
@Controller('.well-known')
export class WellKnownController {
  private readonly authServerHandler = oauthProviderAuthServerMetadata(
    auth as any,
  );
  private readonly openIdConfigHandler = oauthProviderOpenIdConfigMetadata(
    auth as any,
  );

  /**
   * RFC 8414 — OAuth Authorization Server Metadata.
   *
   * Path uses "path insertion" per OAuth 2.1: the issuer path (/api/auth)
   * is appended after /.well-known/oauth-authorization-server.
   */
  @Get('oauth-authorization-server/api/auth')
  async authServerMetadata(@Req() req: Request, @Res() res: Response) {
    return this.handleWellKnown(this.authServerHandler, req, res);
  }

  /**
   * OpenID Connect Discovery 1.0.
   *
   * Standard path at root — some MCP clients hard-code this path
   * ignoring the issuer, so we serve it at both locations.
   */
  @Get('openid-configuration')
  async openIdConfig(@Req() req: Request, @Res() res: Response) {
    return this.handleWellKnown(this.openIdConfigHandler, req, res);
  }

  /**
   * Bridge between Better Auth's Web API Response and Express Response.
   */
  private async handleWellKnown(
    handler: (req: globalThis.Request) => Promise<globalThis.Response>,
    req: Request,
    res: Response,
  ) {
    // Convert Express Request → Web API Request
    const protocol = req.protocol;
    const host = req.get('host') ?? 'localhost:5000';
    const url = `${protocol}://${host}${req.originalUrl}`;
    const webRequest = new globalThis.Request(url, {
      method: req.method,
      headers: req.headers as unknown as HeadersInit,
    });

    const webResponse = await handler(webRequest);
    const body = await webResponse.json();

    // Set CORS headers for MCP client discovery
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Methods', 'GET');
    res.set('Cache-Control', 'public, max-age=3600');
    res.status(webResponse.status).json(body);
  }
}
