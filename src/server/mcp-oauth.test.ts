import { describe, expect, it } from 'vitest';
import { clientHost, isAllowedClientIdUrl, mcpResourceUrl } from './mcp-oauth';

describe('公開版の MCP の OAuth の決まり', () => {
  it('CIMD の client_id は、Claude と ChatGPT の決まった URL だけを受け付ける', () => {
    expect(isAllowedClientIdUrl('https://claude.ai/oauth/claude-code-client-metadata')).toBe(true);
    expect(isAllowedClientIdUrl('https://claude.ai/oauth/mcp-oauth-client-metadata')).toBe(true);
    expect(isAllowedClientIdUrl('https://chatgpt.com/oauth/client.json')).toBe(true);
    for (const url of [
      'http://claude.ai/oauth/x',
      'https://claude.ai.evil.example/oauth/x',
      'https://evil.example/https://claude.ai/oauth/x',
      'https://claude.ai/api/x',
      'https://user@claude.ai/oauth/x',
      'https://claude.ai:8443/oauth/x',
      'https://chatgpt.com.evil.example/oauth/client.json',
      'not a url',
    ]) {
      expect(isAllowedClientIdUrl(url), url).toBe(false);
    }
  });

  it('/mcp の URL と、画面に出すホスト名', () => {
    expect(mcpResourceUrl('https://distill.example/')).toBe('https://distill.example/mcp');
    expect(clientHost('https://chatgpt.com/oauth/client.json')).toBe('chatgpt.com');
    expect(clientHost('local-client')).toBe('local-client');
  });
});
