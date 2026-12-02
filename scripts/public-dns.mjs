import { lookup, Resolver } from 'node:dns/promises';
import { isIPv4 } from 'node:net';

const domain = 'docs.kolobovdjp.org';

// Process-local fallback for fresh DNS entries. Chrome still checks the real hostname and TLS certificate.
export async function chromeDnsArgs(origin) {
  let ip = process.env.PAPERTRAIL_EDGE_IPV4;
  if (origin !== `https://${domain}`) {
    if (ip) throw new Error('The DNS override is for the public HTTPS demo only.');
    return [];
  }
  if (!ip) {
    try { await lookup(domain, { family: 4 }); return []; }
    catch (error) { if (error.code !== 'ENOTFOUND' && error.code !== 'EAI_AGAIN') throw error; }
    const resolver = new Resolver({ timeout: 2500, tries: 2 });
    resolver.setServers(['1.1.1.1', '1.0.0.1']);
    [ip] = await resolver.resolve4(domain);
  }
  if (!isIPv4(ip)) throw new Error('Expected an IPv4 DNS answer for the public demo.');
  console.log(`Public DNS fallback for ${domain}: ${ip}`);
  return [`--host-resolver-rules=MAP ${domain} ${ip}`];
}
